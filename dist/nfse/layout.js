export const DEFAULT_DPS_LAYOUT = 'v1.01';
/**
 * Atributo `versao` da DPS por leiaute. A Produção Restrita (Sefin 1.8.0, desde 07/12/2026 15:34)
 * recusa `1.01` com E1235 (TVerNFSe); o `nt009-r1` emite `1.02`. O `v1.01` (produção) segue em `1.01`.
 */
export const DPS_VERSAO_BY_LAYOUT = {
    'v1.01': '1.01',
    'nt009-r1': '1.02',
};
/**
 * Atributo `versao` do `pedRegEvento` (cancelamento 101101, substituição 105102 etc.) por leiaute.
 * Acompanha a versão do XSD do leiaute: `TVerNFSe` do pacote oficial v1.02 só aceita `1.02`
 * (pedRegEvento, evento e DPS); o `v1.01` (produção até 01/01/2027) segue em `1.01`.
 */
export const EVENTO_VERSAO_BY_LAYOUT = {
    'v1.01': '1.01',
    'nt009-r1': '1.02',
};
//# sourceMappingURL=layout.js.map