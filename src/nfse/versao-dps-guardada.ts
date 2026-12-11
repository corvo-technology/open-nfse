import { DPS_VERSAO_BY_LAYOUT, type DpsLayout } from './layout.js';

const VERSAO_RAIZ = /<DPS\b[^>]*?\sversao="([^"]*)"/;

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
export function divergenciaDeLeiauteDaDps(
  xmlAssinado: string,
  layout: DpsLayout,
): { readonly guardada: string; readonly vigente: string } | undefined {
  const guardada = VERSAO_RAIZ.exec(xmlAssinado)?.[1];
  const vigente = DPS_VERSAO_BY_LAYOUT[layout];
  if (guardada === undefined || guardada === vigente) return undefined;
  return { guardada, vigente };
}
