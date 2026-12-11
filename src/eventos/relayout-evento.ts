import type { A1Certificate } from '../certificate/types.js';
import { type DpsLayout, EVENTO_VERSAO_BY_LAYOUT } from '../nfse/layout.js';
import { signPedRegEventoXml } from './sign-event.js';

const VERSAO_RAIZ = /(<pedRegEvento\b[^>]*?\sversao=")([^"]*)(")/;
const ASSINATURA = /<Signature\b[^>]*>[\s\S]*?<\/Signature>/g;

/**
 * Leva um `<pedRegEvento>` guardado ao leiaute vigente agora.
 *
 * O `RetryStore` guarda o XML já assinado com a `versao` da época. Se o leiaute vigente mudou
 * entre a falha e o reenvio (virada do `v1.01` para o `nt009-r1`), a Sefin recusa a versão antiga
 * (E1235). Quando a `versao` do pedido guardado não é a do leiaute vigente, troca a `versao`,
 * descarta a assinatura anterior e assina de novo. Todo o resto (Id, tipo, chave, autor, motivo,
 * `dhEvento`) é preservado — o pedido continua sendo o mesmo evento, então a deduplicação da
 * Sefin por (chave + tipoEvento) segue valendo. Na mesma versão devolve o XML guardado intacto.
 */
export function ajustarEventoAoLeiaute(
  xmlAssinado: string,
  layout: DpsLayout,
  certificate: A1Certificate,
): string {
  const alvo = EVENTO_VERSAO_BY_LAYOUT[layout];
  const atual = VERSAO_RAIZ.exec(xmlAssinado)?.[2];
  if (atual === undefined || atual === alvo) return xmlAssinado;
  const semAssinatura = xmlAssinado.replace(ASSINATURA, '');
  const novaVersao = semAssinatura.replace(VERSAO_RAIZ, `$1${alvo}$3`);
  return signPedRegEventoXml(novaVersao, certificate);
}
