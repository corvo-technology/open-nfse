import { type DpsLayout } from './layout.js';
/**
 * Compara a `versao` da DPS guardada no `RetryStore` com a do leiaute vigente do cliente.
 *
 * Diferente do evento, a DPS não pode ser reassinada com outra `versao`: o leiaute novo muda a
 * estrutura (`finNFSe`, `indDest`/`dest`, `CST`/`cClassTrib`, `vAjusteBC`...), e o conteúdo depende
 * de dados que só quem emitiu tem. Por isso o reenvio não adivinha: quando as versões diferem,
 * devolve as duas para o chamador remontar a DPS (mesmo `Id`/`nDPS`) a partir dos dados da nota.
 *
 * Devolve `undefined` quando a versão bate, ou quando o XML guardado não declara `versao`
 * (dado legado; segue o caminho de sempre).
 */
export declare function divergenciaDeLeiauteDaDps(xmlAssinado: string, layout: DpsLayout): {
    readonly guardada: string;
    readonly vigente: string;
} | undefined;
//# sourceMappingURL=versao-dps-guardada.d.ts.map