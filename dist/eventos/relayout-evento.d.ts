import type { A1Certificate } from '../certificate/types.js';
import { type DpsLayout } from '../nfse/layout.js';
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
export declare function ajustarEventoAoLeiaute(xmlAssinado: string, layout: DpsLayout, certificate: A1Certificate): string;
//# sourceMappingURL=relayout-evento.d.ts.map