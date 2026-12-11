import forge from 'node-forge';
import { describe, expect, it } from 'vitest';
import type { A1Certificate } from '../certificate/types.js';
import { JustificativaCancelamento, JustificativaSubstituicao } from '../nfse/enums.js';
import { validatePedRegEventoXml } from '../nfse/validate-xml.js';
import { buildCancelamentoXml, buildSubstituicaoXml } from './build-event-xml.js';
import { signPedRegEventoXml } from './sign-event.js';

// Chave real gerada pela Sefin na Produção Restrita (11/12/2026, leiaute 1.02).
const CHAVE_ALFA = '3534708226146948700014000000000071652612000019EOS8';
const CHAVE_SUBSTITUTA = '3534708226146948700014000000000071652612000020AB12';
const AUTOR = { CNPJ: '14694870001400' };
const nt009 = { layout: 'nt009-r1' } as const;

function selfSignedCert(): A1Certificate {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attrs = [{ name: 'commonName', value: 'evt-test' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return {
    keyPem: forge.pki.privateKeyToPem(keys.privateKey),
    certPem: forge.pki.certificateToPem(cert),
    issuedOn: cert.validity.notBefore,
    expiresOn: cert.validity.notAfter,
    subject: 'CN=evt-test',
  };
}

const cancelamento = (options?: { layout: 'nt009-r1' | 'v1.01' }) =>
  buildCancelamentoXml(
    {
      chaveAcesso: CHAVE_ALFA,
      autor: AUTOR,
      cMotivo: JustificativaCancelamento.ErroEmissao,
      xMotivo: 'Valor incorreto',
    },
    options,
  );

const substituicao = (options?: { layout: 'nt009-r1' | 'v1.01' }) =>
  buildSubstituicaoXml(
    {
      chaveOriginal: CHAVE_ALFA,
      chaveSubstituta: CHAVE_SUBSTITUTA,
      autor: AUTOR,
      cMotivo: JustificativaSubstituicao.Outros,
      xMotivo: 'Correção de valor',
    },
    options,
  );

describe('eventos no leiaute nt009-r1 (XSD oficial v1.02)', () => {
  it('cancelamento 101101 sai com versao="1.02" e valida, assinado, com a chave alfanumérica', async () => {
    const signed = signPedRegEventoXml(cancelamento(nt009), selfSignedCert());
    expect(signed).toMatch(/<pedRegEvento [^>]*versao="1\.02"/);
    expect(signed).toContain(`<Reference URI="#PRE${CHAVE_ALFA}101101">`);
    await expect(validatePedRegEventoXml(signed, nt009)).resolves.toBeUndefined();
  });

  it('substituição 105102 sai com versao="1.02" e valida, assinada, com chaves alfanuméricas', async () => {
    const signed = signPedRegEventoXml(substituicao(nt009), selfSignedCert());
    expect(signed).toMatch(/<pedRegEvento [^>]*versao="1\.02"/);
    expect(signed).toContain(`<Reference URI="#PRE${CHAVE_ALFA}105102">`);
    await expect(validatePedRegEventoXml(signed, nt009)).resolves.toBeUndefined();
  });

  it('evento 1.02 é recusado pelo bundle v1.01 e evento 1.01 é recusado pelo bundle oficial 1.02', async () => {
    const v102 = await validatePedRegEventoXml(cancelamento(nt009), {
      layout: 'v1.01',
      throwOnInvalid: false,
    });
    expect(v102.valid).toBe(false);
    const v101 = await validatePedRegEventoXml(cancelamento({ layout: 'v1.01' }), {
      ...nt009,
      throwOnInvalid: false,
    });
    expect(v101.valid).toBe(false);
  });
});

describe('eventos no leiaute v1.01 (produção até 01/01/2027) seguem em 1.01', () => {
  it('cancelamento sem layout e com layout v1.01 saem com versao="1.01" e validam', async () => {
    const chave = '21113002200574753000100000000000146726037032711025';
    for (const options of [undefined, { layout: 'v1.01' as const }]) {
      const xml = buildCancelamentoXml(
        {
          chaveAcesso: chave,
          autor: AUTOR,
          cMotivo: JustificativaCancelamento.ErroEmissao,
          xMotivo: 'Valor incorreto',
        },
        options,
      );
      expect(xml).toMatch(/<pedRegEvento [^>]*versao="1\.01"/);
      await expect(validatePedRegEventoXml(xml, options)).resolves.toBeUndefined();
    }
  });

  it('substituição sem layout sai com versao="1.01"', () => {
    expect(substituicao()).toMatch(/<pedRegEvento [^>]*versao="1\.01"/);
  });
});
