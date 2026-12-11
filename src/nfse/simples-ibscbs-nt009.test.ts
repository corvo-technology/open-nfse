import { describe, expect, it } from 'vitest';
import { buildDpsXml } from './build-xml.js';
import type { DPS, InfDPS, RtcInfoIbsCbs } from './domain.js';
import { validateDpsXml } from './validate-xml.js';

/**
 * Simples Nacional e MEI no leiaute nt009-r1 (XSD oficial v1.02 de 08/12/2026).
 *
 * O XSD publicado só tem `opSimpNac` 1 a 3 e `regApTribSN`. Os campos da
 * release 4 da NT 009 (`opSimpNac=4`, `regApIBSCBSSN`, `cAtvSN`; `gTribSN` e
 * `vReceitaBrutaSN` só existem na NFS-e) ainda não estão em nenhum XSD nem no
 * Anexo I v1.02 de 10/12/2026 (release 4 prevista para 24/12/2026). Estes
 * testes fixam o que a lib já emite e valida hoje; os dois últimos vão falhar
 * quando o XSD novo sair, avisando que o builder precisa evoluir.
 */

const nt009 = { layout: 'nt009-r1' } as const;

const ibscbs = (): RtcInfoIbsCbs => ({
  finNFSe: '0' as never,
  cIndOp: '040101',
  indDest: '0' as never,
  valores: { trib: { gIBSCBS: { CST: '000', cClassTrib: '000001' } } },
});

function dps(opSimpNac: string, overrides: Partial<InfDPS> = {}): DPS {
  const infDPS: InfDPS = {
    Id: 'DPS211130010057475300010000001000000000000001',
    tpAmb: '2' as InfDPS['tpAmb'],
    dhEmi: new Date('2027-01-05T14:30:00Z'),
    verAplic: 'test-1.0.0',
    serie: '1',
    nDPS: '1',
    dCompet: new Date('2027-01-05T00:00:00Z'),
    tpEmit: '1' as InfDPS['tpEmit'],
    cLocEmi: '2111300',
    prest: {
      identificador: { CNPJ: '00574753000100' },
      regTrib: {
        opSimpNac: opSimpNac as never,
        ...(opSimpNac === '3' ? { regApTribSN: '1' as never } : {}),
        regEspTrib: '0' as never,
      },
    },
    serv: {
      locPrest: { cLocPrestacao: '2111300' },
      cServ: { cTribNac: '250101', cNBS: '123456789', xDescServ: 'Serviço de teste' },
    },
    valores: {
      vServPrest: { vServ: 100 },
      trib: {
        tribMun: { tribISSQN: '1' as never, tpRetISSQN: '1' as never },
        totTrib: { indTotTrib: '0' as never },
      },
    },
    IBSCBS: ibscbs(),
    ...overrides,
  };
  return { versao: '1.01', infDPS };
}

describe('Simples Nacional e MEI no nt009-r1 (XSD oficial v1.02)', () => {
  it('ME/EPP: grupo IBSCBS declaratório (CST/cClassTrib, sem valores) valida no XSD oficial', async () => {
    const xml = buildDpsXml(dps('3'), nt009);
    expect(xml).toContain('<opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN>');
    expect(xml).toContain('<trib><CST>000</CST><cClassTrib>000001</cClassTrib></trib>');
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.violations).toEqual([]);
  });

  it('MEI: grupo IBSCBS declaratório valida no XSD oficial', async () => {
    const xml = buildDpsXml(dps('2'), nt009);
    expect(xml).toContain('<opSimpNac>2</opSimpNac>');
    expect(xml).toContain('<IBSCBS>');
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.violations).toEqual([]);
  });

  it('ME/EPP sem IBSCBS segue válido (antes da obrigatoriedade)', async () => {
    const { IBSCBS: _ibscbs, ...semIbsCbs } = dps('3').infDPS;
    const xml = buildDpsXml({ versao: '1.01', infDPS: semIbsCbs }, nt009);
    expect(xml).not.toContain('<IBSCBS>');
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.violations).toEqual([]);
  });

  it('release 4 ainda não está no XSD publicado: opSimpNac=4 (Optante Pendente) é recusado', async () => {
    const xml = buildDpsXml(dps('4'), nt009);
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.valid).toBe(false);
  });

  it('release 4 ainda não está no XSD publicado: regApIBSCBSSN e cAtvSN são recusados', async () => {
    const xml = buildDpsXml(dps('3'), nt009)
      .replace(
        '<regApTribSN>1</regApTribSN>',
        '<regApTribSN>1</regApTribSN><regApIBSCBSSN>1</regApIBSCBSSN>',
      )
      .replace('<xDescServ>', '<cAtvSN>7</cAtvSN><xDescServ>');
    expect(xml).toContain('regApIBSCBSSN');
    expect(xml).toContain('cAtvSN');
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.valid).toBe(false);
  });
});
