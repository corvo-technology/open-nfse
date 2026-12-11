import { Buffer } from 'node:buffer';
import forge from 'node-forge';
import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Ambiente } from '../ambiente.js';
import { NfseClient } from '../client.js';
import { gzipBase64DecodeToText, gzipBase64Encode } from '../http/encoding.js';
import { JustificativaCancelamento } from '../nfse/enums.js';
import { validatePedRegEventoXml } from '../nfse/validate-xml.js';
import { createInMemoryRetryStore } from '../retry/store.js';

const CHAVE = '21113002200574753000100000000000146726037032711025';
const HOST = 'https://sefin.producaorestrita.nfse.gov.br';
const PATH = `/SefinNacional/nfse/${CHAVE}/eventos`;
const SENHA = 'senha';

function gerarPfx(): Buffer {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attrs = [{ name: 'commonName', value: 'reenvio-test' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const der = forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey, cert, SENHA)).getBytes();
  return Buffer.from(der, 'binary');
}

function eventoRetornado(versao: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><evento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="${versao}"><infEvento Id="EVT${CHAVE}101101001"><verAplic>v</verAplic><ambGer>2</ambGer><nSeqEvento>1</nSeqEvento><dhProc>2026-12-31T23:59:00-03:00</dhProc><nDFSe>123456</nDFSe><pedRegEvento versao="${versao}"><infPedReg Id="PRE${CHAVE}101101"><tpAmb>2</tpAmb><verAplic>client</verAplic><dhEvento>2026-12-31T23:59:00-03:00</dhEvento><CNPJAutor>00574753000100</CNPJAutor><chNFSe>${CHAVE}</chNFSe><e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo><xMotivo>x</xMotivo></e101101></infPedReg></pedRegEvento></infEvento><Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo><Reference URI="#EVT${CHAVE}101101001"><DigestValue>x</DigestValue></Reference></SignedInfo><SignatureValue>sig</SignatureValue><KeyInfo><X509Data><X509Certificate>cert</X509Certificate></X509Data></KeyInfo></Signature></evento>`;
}

describe('reenvio de evento guardado após a virada de leiaute', () => {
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

  const novoCliente = (dpsLayout: 'v1.01' | 'nt009-r1', retryStore = createInMemoryRetryStore()) =>
    new NfseClient({
      ambiente: Ambiente.ProducaoRestrita,
      certificado: { pfx, password: SENHA },
      dispatcher: mockAgent,
      retryStore,
      dpsLayout,
    });

  /** Cancela no leiaute antigo com a Sefin fora do ar e devolve o store com o pendente. */
  async function cancelamentoPendenteEm101() {
    const store = createInMemoryRetryStore();
    mockAgent.get(HOST).intercept({ path: PATH, method: 'POST' }).reply(503, 'indisponivel');
    const antigo = novoCliente('v1.01', store);
    const r = await antigo.cancelar({
      chaveAcesso: CHAVE,
      autor: { CNPJ: '00574753000100' },
      cMotivo: JustificativaCancelamento.ErroEmissao,
      xMotivo: 'erro no valor informado na nota',
    });
    await antigo.close();
    expect(r.status).toBe('retry_pending');
    const [pendente] = await store.list();
    expect(pendente?.xmlAssinado).toContain('versao="1.01"');
    // a janela de espera já passou quando o reenvio acontece
    if (pendente) await store.save({ ...pendente, notBefore: new Date(Date.now() - 1000) });
    return { store, xmlGuardado: pendente?.xmlAssinado as string };
  }

  function capturarPost(capturado: { xml?: string }) {
    mockAgent
      .get(HOST)
      .intercept({ path: PATH, method: 'POST' })
      .reply((opts) => {
        const corpo = JSON.parse(opts.body as string) as { pedidoRegistroEventoXmlGZipB64: string };
        capturado.xml = gzipBase64DecodeToText(corpo.pedidoRegistroEventoXmlGZipB64);
        return {
          statusCode: 201,
          data: {
            tipoAmbiente: 2,
            versaoAplicativo: 'SefinNacional_1.8.0',
            dataHoraProcessamento: '2026-12-31T23:59:00-03:00',
            eventoXmlGZipB64: gzipBase64Encode(eventoRetornado('1.02')),
          },
        };
      });
  }

  it('reassina em 1.02 o evento guardado em 1.01 quando o cliente já está no nt009-r1', async () => {
    const { store } = await cancelamentoPendenteEm101();
    const enviado: { xml?: string } = {};
    capturarPost(enviado);

    const novo = novoCliente('nt009-r1', store);
    const [r] = await novo.replayPendingEvents();
    await novo.close();

    expect(r?.status).toBe('success');
    expect(await store.list()).toHaveLength(0);
    expect(enviado.xml).toMatch(/<pedRegEvento[^>]*\sversao="1\.02"/);
    expect(enviado.xml).not.toContain('versao="1.01"');
    expect(enviado.xml?.match(/<Signature[\s>]/g)).toHaveLength(1);
    // mesmo evento: mesma chave, mesmo Id, mesma justificativa
    expect(enviado.xml).toContain(`<chNFSe>${CHAVE}</chNFSe>`);
    expect(enviado.xml).toContain(`Id="PRE${CHAVE}101101"`);
    expect(enviado.xml).toContain('<xMotivo>erro no valor informado na nota</xMotivo>');
    // válido no XSD oficial v1.02 (lança se inválido)
    await expect(
      validatePedRegEventoXml(enviado.xml as string, { layout: 'nt009-r1' }),
    ).resolves.toBeUndefined();
  });

  it('reaproveita o XML guardado byte a byte quando o leiaute não mudou', async () => {
    const { store, xmlGuardado } = await cancelamentoPendenteEm101();
    const enviado: { xml?: string } = {};
    capturarPost(enviado);

    const mesmo = novoCliente('v1.01', store);
    const [r] = await mesmo.replayPendingEvents();
    await mesmo.close();

    expect(r?.status).toBe('success');
    expect(enviado.xml).toBe(xmlGuardado);
  });
});
