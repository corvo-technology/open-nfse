/**
 * Leiaute do XML da DPS.
 *
 * - `v1.01`: leiaute em produção até 30/11/2026 (NT 004 v2.0, XSD 20260727). Default.
 * - `nt009-r1`: NT 009 release 1 (XSD 20261124, Produção Restrita; Produção em 01/12/2026):
 *   `finNFSe` e `indDest`/`dest` em `infDPS`, `CST`/`cClassTrib` direto em `IBSCBS/valores/trib`, `vDedRed` → `vAjusteBC`.
 */
export type DpsLayout = 'v1.01' | 'nt009-r1';

export const DEFAULT_DPS_LAYOUT: DpsLayout = 'v1.01';

/**
 * Atributo `versao` da DPS por leiaute. A Produção Restrita (Sefin 1.8.0, desde 07/12/2026 15:34)
 * recusa `1.01` com E1235 (TVerNFSe); o `nt009-r1` emite `1.02`. O `v1.01` (produção) segue em `1.01`.
 */
export const DPS_VERSAO_BY_LAYOUT: Readonly<Record<DpsLayout, string>> = {
  'v1.01': '1.01',
  'nt009-r1': '1.02',
};
