import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import forge from 'node-forge';
import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Ambiente } from '../ambiente.js';
import { NfseClient } from '../client.js';
import { gzipBase64DecodeToText, gzipBase64Encode } from '../http/encoding.js';
import { createInMemoryRetryStore } from '../retry/store.js';
import { divergenciaDeLeiauteDaDps } from './versao-dps-guardada.js';

const CHAVE = '21113002200574753000100000000000146726037032711025';
const XML_SAMPLE = readFileSync(
  join(__dirname, '..', '..', 'specs', 'samples', `${CHAVE}.xml`),
  'utf-8',
);
const HOST = 'https://sefin.producaorestrita.nfse.gov.br';
const SENHA = 'senha';
const ID_DPS = 'DPS211130021005747530001000001000000000000001';

function gerarPfx(): Buffer {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attrs = [{ name: 'commonName', value: 'reenvio-dps-test' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const der = forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey, cert, SENHA)).getBytes();
  return Buffer.from(der, 'binary');
}

const dpsGuardada = (versao: string) =>
  `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="${versao}"><infDPS Id="${ID_DPS}"><dhEmi>2026-12-31T23:59:00-03:00</dhEmi></infDPS><Signature xmlns="http://www.w3.org/2000/09/xmldsig#"/></DPS>`;

describe('divergenciaDeLeiauteDaDps', () => {
  it('detecta DPS 1.01 num cliente nt009-r1', () => {
    expect(divergenciaDeLeiauteDaDps(dpsGuardada('1.01'), 'nt009-r1')).toEqual({
      guardada: '1.01',
      vigente: '1.02',
    });
  });
  it('detecta DPS 1.02 num cliente v1.01 (rollback do corte)', () => {
    expect(divergenciaDeLeiauteDaDps(dpsGuardada('1.02'), 'v1.01')).toEqual({
      guardada: '1.02',
      vigente: '1.01',
    });
  });
  it('não aponta divergência na mesma versão nem quando o XML não declara versao', () => {
    expect(divergenciaDeLeiauteDaDps(dpsGuardada('1.02'), 'nt009-r1')).toBeUndefined();
    expect(divergenciaDeLeiauteDaDps(dpsGuardada('1.01'), 'v1.01')).toBeUndefined();
    expect(
      divergenciaDeLeiauteDaDps('<DPS xmlns="x"><infDPS Id="a"/></DPS>', 'nt009-r1'),
    ).toBeUndefined();
  });
});

describe('reenvio de DPS guardada após a virada de leiaute', () => {
  let mockAgent: MockAgent;
  let pfx: Buffer;

  beforeEach(() => {
    pfx = gerarPfx();
    mockAgent = new MockAgent();
    mockAgent.disableNetConnect();
  });
  afterEach(async () => {
    await mockAgent.close();
  });

  const novoCliente = (
    dpsLayout: 'v1.01' | 'nt009-r1',
    retryStore: ReturnType<typeof createInMemoryRetryStore>,
  ) =>
    new NfseClient({
      ambiente: Ambiente.ProducaoRestrita,
      certificado: { pfx, password: SENHA },
      dispatcher: mockAgent,
      retryStore,
      dpsLayout,
    });

  async function storeComPendente(versao: string) {
    const store = createInMemoryRetryStore();
    await store.save({
      id: `emission:${ID_DPS}`,
      kind: 'emission',
      idDps: ID_DPS,
      emitenteCnpj: '00574753000100',
      serie: '00001',
      nDPS: '1',
      xmlAssinado: dpsGuardada(versao),
      firstAttemptAt: new Date('2026-12-31T23:59:00-03:00'),
      lastAttemptAt: new Date('2026-12-31T23:59:00-03:00'),
      notBefore: new Date(Date.now() - 1000),
      attempts: 1,
      lastError: { message: '503', errorName: 'ServerError', transient: true },
    });
    return store;
  }

  function capturarPost(capturado: { xml?: string; chamadas: number }) {
    mockAgent
      .get(HOST)
      .intercept({ path: '/SefinNacional/nfse', method: 'POST' })
      .reply((opts) => {
        capturado.chamadas += 1;
        const corpo = JSON.parse(opts.body as string) as { dpsXmlGZipB64: string };
        capturado.xml = gzipBase64DecodeToText(corpo.dpsXmlGZipB64);
        return {
          statusCode: 201,
          data: {
            tipoAmbiente: 2,
            versaoAplicativo: 'SefinNacional_1.8.0',
            dataHoraProcessamento: '2027-01-01T00:05:00-03:00',
            idDps: ID_DPS,
            chaveAcesso: CHAVE,
            nfseXmlGZipB64: gzipBase64Encode(XML_SAMPLE),
          },
        };
      });
  }

  it('DPS guardada em 1.01 com cliente nt009-r1: não reenvia, devolve layout_mismatch e mantém o pendente', async () => {
    const store = await storeComPendente('1.01');
    const post = { chamadas: 0 } as { xml?: string; chamadas: number };
    capturarPost(post);

    const cliente = novoCliente('nt009-r1', store);
    const [r] = await cliente.replayPendingEvents();
    await cliente.close();

    expect(post.chamadas).toBe(0);
    expect(r).toMatchObject({
      id: `emission:${ID_DPS}`,
      status: 'layout_mismatch',
      versaoGuardada: '1.01',
      versaoVigente: '1.02',
    });
    if (r?.status !== 'layout_mismatch') throw new Error('esperava layout_mismatch');
    expect(r.pending.idDps).toBe(ID_DPS);
    expect(await store.list()).toHaveLength(1);
  });

  it('mesmo leiaute: reenvia o XML guardado byte a byte e remove o pendente', async () => {
    const store = await storeComPendente('1.02');
    const post = { chamadas: 0 } as { xml?: string; chamadas: number };
    capturarPost(post);

    const cliente = novoCliente('nt009-r1', store);
    const [r] = await cliente.replayPendingEvents();
    await cliente.close();

    expect(r?.status).toBe('success_emission');
    expect(post.chamadas).toBe(1);
    expect(post.xml).toBe(dpsGuardada('1.02'));
    expect(await store.list()).toHaveLength(0);
  });

  it('cliente v1.01 com DPS 1.01: reenvio idêntico (sem regressão antes da virada)', async () => {
    const store = await storeComPendente('1.01');
    const post = { chamadas: 0 } as { xml?: string; chamadas: number };
    capturarPost(post);

    const cliente = novoCliente('v1.01', store);
    const [r] = await cliente.replayPendingEvents();
    await cliente.close();

    expect(r?.status).toBe('success_emission');
    expect(post.xml).toBe(dpsGuardada('1.01'));
  });
});
