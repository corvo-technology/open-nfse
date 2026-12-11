import { describe, expect, it } from 'vitest';
import { buildDpsXml } from './build-xml.js';
import type { DPS, InfDPS, RtcInfoIbsCbs } from './domain.js';
import { validateDpsXml } from './validate-xml.js';

const ibscbs = (
  overrides: Partial<RtcInfoIbsCbs['valores']['trib']['gIBSCBS']> = {},
): RtcInfoIbsCbs => ({
  finNFSe: '0' as never,
  cIndOp: '040101',
  indDest: '0' as never,
  valores: { trib: { gIBSCBS: { CST: '000', cClassTrib: '000001', ...overrides } } },
});

function dps(overrides: Partial<InfDPS> = {}): DPS {
  const infDPS: InfDPS = {
    Id: 'DPS211130010057475300010000001000000000000001',
    tpAmb: '2' as InfDPS['tpAmb'],
    dhEmi: new Date('2026-12-02T14:30:00Z'),
    verAplic: 'test-1.0.0',
    serie: '1',
    nDPS: '1',
    dCompet: new Date('2026-12-02T00:00:00Z'),
    tpEmit: '1' as InfDPS['tpEmit'],
    cLocEmi: '2111300',
    prest: {
      identificador: { CNPJ: '00574753000100' },
      regTrib: { opSimpNac: '1' as never, regEspTrib: '0' as never },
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

const nt009 = { layout: 'nt009-r1' } as const;

describe('layout nt009-r1 (NT 009 release 1)', () => {
  it('emits versao="1.02" in nt009-r1 (Sefin 1.8.0 rejects 1.01 with E1235) and validates', async () => {
    const xml = buildDpsXml(dps(), nt009);
    expect(xml).toMatch(/<DPS [^>]*versao="1\.02"/);
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.violations).toEqual([]);
  });

  it('keeps versao="1.01" in the v1.01 layout (production) and validates', async () => {
    const { IBSCBS: _ibscbs, ...legacy } = dps().infDPS;
    for (const options of [undefined, { layout: 'v1.01' as const }]) {
      const xml = buildDpsXml({ versao: '1.01', infDPS: legacy }, options);
      expect(xml).toMatch(/<DPS [^>]*versao="1\.01"/);
      const result = await validateDpsXml(xml, { ...options, throwOnInvalid: false });
      expect(result.violations).toEqual([]);
    }
  });

  it('rejects versao="1.02" against the v1.01 bundle', async () => {
    const xml = buildDpsXml(dps(), nt009);
    const result = await validateDpsXml(xml, { layout: 'v1.01', throwOnInvalid: false });
    expect(result.valid).toBe(false);
  });

  it('still emits the required finNFSe when there is no IBSCBS group (MEI / Simples Nacional)', async () => {
    const { IBSCBS: _ibscbs, ...withoutIbsCbs } = dps().infDPS;
    const xml = buildDpsXml({ versao: '1.01', infDPS: withoutIbsCbs }, nt009);
    expect(xml).toMatch(/<tpEmit>1<\/tpEmit><finNFSe>0<\/finNFSe><cLocEmi>/);
    expect(xml).not.toContain('<IBSCBS>');
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.violations).toEqual([]);
  });

  it('emits the required indDest in infDPS right after toma even without IBSCBS (Sefin E1235)', async () => {
    const { IBSCBS: _ibscbs, ...withoutIbsCbs } = dps().infDPS;
    const xml = buildDpsXml(
      {
        versao: '1.01',
        infDPS: {
          ...withoutIbsCbs,
          toma: { identificador: { CPF: '52998224725' }, xNome: 'Tomador' },
        },
      },
      nt009,
    );
    expect(xml).toMatch(/<\/toma><indDest>0<\/indDest><serv>/);
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.violations).toEqual([]);
  });

  it('moves indDest and dest from IBSCBS to infDPS', async () => {
    const xml = buildDpsXml(
      dps({
        IBSCBS: {
          ...ibscbs(),
          indDest: '1' as never,
          dest: { identificador: { CNPJ: '00574753000100' }, xNome: 'Destinatário' },
        },
      }),
      nt009,
    );
    expect(xml).toMatch(/<\/prest><indDest>1<\/indDest><dest><CNPJ>00574753000100<\/CNPJ>/);
    expect(xml).not.toMatch(/<IBSCBS>[\s\S]*<indDest>/);
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.violations).toEqual([]);
  });

  it('moves finNFSe to infDPS right after tpEmit and out of IBSCBS', () => {
    const xml = buildDpsXml(dps(), nt009);
    expect(xml).toMatch(/<tpEmit>1<\/tpEmit><finNFSe>0<\/finNFSe><cLocEmi>/);
    expect(xml).not.toMatch(/<IBSCBS><finNFSe>/);
  });

  it('puts CST and cClassTrib directly under trib, without gIBSCBS when nothing else is set', () => {
    const xml = buildDpsXml(dps(), nt009);
    expect(xml).toContain('<trib><CST>000</CST><cClassTrib>000001</cClassTrib></trib>');
    expect(xml).not.toContain('<gIBSCBS>');
  });

  it('keeps cCredPres, gTribRegular and gDif inside gIBSCBS', () => {
    const xml = buildDpsXml(dps({ IBSCBS: ibscbs({ cCredPres: '01' }) }), nt009);
    expect(xml).toContain(
      '<trib><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><cCredPres>01</cCredPres></gIBSCBS></trib>',
    );
  });

  it('renames vDedRed to vAjusteBC (percentage and value)', () => {
    const base = dps().infDPS.valores;
    const withVal = dps({ valores: { ...base, vDedRed: { vDR: 10 } } });
    expect(buildDpsXml(withVal, nt009)).toContain(
      '<vAjusteBC><vAjusteBCISSQN>10</vAjusteBCISSQN></vAjusteBC>',
    );
    const withPct = dps({ valores: { ...base, vDedRed: { pDR: 5 } } });
    expect(buildDpsXml(withPct, nt009)).toContain(
      '<vAjusteBC><pAjusteBCISSQN>5</pAjusteBCISSQN></vAjusteBC>',
    );
  });

  it('refuses what the new layout cannot express yet', () => {
    const base = dps().infDPS.valores;
    const docs = dps({ valores: { ...base, vDedRed: { documentos: { docDedRed: [] } } } });
    expect(() => buildDpsXml(docs, nt009)).toThrow(/nt009-r1/);
    const ree = dps({
      IBSCBS: {
        ...ibscbs(),
        valores: { gReeRepRes: { documentos: [] }, trib: ibscbs().valores.trib },
      },
    });
    expect(() => buildDpsXml(ree, nt009)).toThrow(/nt009-r1/);
  });

  it('keeps the legacy layout by default', () => {
    const xml = buildDpsXml(dps());
    expect(xml).toMatch(/<IBSCBS><finNFSe>0<\/finNFSe>/);
    expect(xml).toContain('<trib><gIBSCBS><CST>000</CST>');
  });

  it('validates the new layout against the 20261124 XSD and rejects it against the legacy one', async () => {
    const xml = buildDpsXml(dps(), nt009);
    await expect(validateDpsXml(xml, { layout: 'nt009-r1' })).resolves.toBeUndefined();
    const legacy = await validateDpsXml(xml, { throwOnInvalid: false });
    expect(legacy.valid).toBe(false);
  });

  it('validates the legacy layout only against the legacy XSD', async () => {
    const xml = buildDpsXml(dps());
    await expect(validateDpsXml(xml)).resolves.toBeUndefined();
    const res = await validateDpsXml(xml, { layout: 'nt009-r1', throwOnInvalid: false });
    expect(res.valid).toBe(false);
  });

  describe('comExt (comércio exterior)', () => {
    const comExt = {
      mdPrestacao: '1' as never,
      vincPrest: '0' as never,
      tpMoeda: '220',
      nFatura: '2026001',
      vFatura: 1500.5,
      mecAFComexP: '01' as never,
      mecAFComexT: '01' as never,
      movTempBens: '1' as never,
      nDUIMP: '123456789012345',
      nDUE: '12345678901234',
      mdic: '0' as never,
      nContCambio: '555',
    };
    const withComExt = (c: object) =>
      dps({
        serv: {
          locPrest: { cLocPrestacao: '2111300' },
          cServ: { cTribNac: '250101', cNBS: '123456789', xDescServ: 'Serviço de teste' },
          comExt: c as never,
        },
      });

    it('emits the full comExt in XSD order and validates against the 20261124 XSD', async () => {
      const xml = buildDpsXml(withComExt(comExt), nt009);
      expect(xml).toContain(
        '<comExt><mdPrestacao>1</mdPrestacao><vincPrest>0</vincPrest><tpMoeda>220</tpMoeda><nFatura>2026001</nFatura><vFatura>1500.50</vFatura><mecAFComexP>01</mecAFComexP><mecAFComexT>01</mecAFComexT><movTempBens>1</movTempBens><nDUIMP>123456789012345</nDUIMP><nDUE>12345678901234</nDUE><mdic>0</mdic><nContCambio>555</nContCambio></comExt>',
      );
      await expect(validateDpsXml(xml, { layout: 'nt009-r1' })).resolves.toBeUndefined();
    });

    it('validates the minimal comExt (only required fields)', async () => {
      const { nFatura, vFatura, nDUIMP, nDUE, nContCambio, ...minimal } = comExt;
      const xml = buildDpsXml(withComExt(minimal), nt009);
      await expect(validateDpsXml(xml, { layout: 'nt009-r1' })).resolves.toBeUndefined();
    });

    it('rejects fields that only exist in the v1.01 layout', () => {
      const { nFatura, vFatura, nDUIMP, nDUE, nContCambio, ...base } = comExt;
      expect(() => buildDpsXml(withComExt({ ...base, vServMoeda: 10 }), nt009)).toThrow(
        /vServMoeda/,
      );
      expect(() => buildDpsXml(withComExt({ ...base, nDI: '1' }), nt009)).toThrow(/nDI/);
    });

    it('keeps v1.01 working and rejects nt009-only fields there', async () => {
      const { nFatura, vFatura, nDUIMP, nDUE, nContCambio, ...base } = comExt;
      const ok = buildDpsXml(withComExt({ ...base, tpMoeda: '220', vServMoeda: 10, nDI: 'x' }));
      expect(ok).toContain('<vServMoeda>10</vServMoeda>');
      expect(() => buildDpsXml(withComExt(comExt))).toThrow(/nFatura/);
      expect(() => buildDpsXml(withComExt(base))).toThrow(/vServMoeda/);
    });
  });
});

describe('pacote XSD oficial v1.02 (08/12/2026)', () => {
  it('a DPS nt009-r1 usa os arquivos *_v1.02.xsd e o v1.01 segue nos *_v1.01.xsd', async () => {
    const { RTC_NT009_R1_SCHEMAS, RTC_V1_01_SCHEMAS } = await import('./_rtc-schemas.generated.js');
    const nomes = (l: readonly { fileName: string }[]) => l.map((f) => f.fileName);
    expect(nomes(RTC_NT009_R1_SCHEMAS)).toContain('DPS_v1.02.xsd');
    expect(nomes(RTC_NT009_R1_SCHEMAS)).not.toContain('DPS_v1.01.xsd');
    expect(nomes(RTC_V1_01_SCHEMAS)).toContain('DPS_v1.01.xsd');
    expect(nomes(RTC_V1_01_SCHEMAS)).not.toContain('DPS_v1.02.xsd');
  });

  it('o XSD oficial só aceita versao="1.02" (1.01 recusado no nt009-r1)', async () => {
    const xml = buildDpsXml(dps(), nt009).replace('versao="1.02"', 'versao="1.01"');
    const result = await validateDpsXml(xml, { ...nt009, throwOnInvalid: false });
    expect(result.valid).toBe(false);
  });
});
