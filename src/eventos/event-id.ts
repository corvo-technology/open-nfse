import { ValidationError } from '../errors/validation.js';
import { isValidChaveAcesso } from '../nfse/chave-acesso.js';

/**
 * Per Anexo II do SEFIN_ADN: `PRE` + chave(50) + tipoEvento(6) = 59 chars.
 * A chave pode seguir o formato RTC v1.01 ou NT 009 v1.02 (Série DPS + código
 * aleatório alfanumérico de quatro posições).
 *
 * **Mudança breaking vs RTC v1.01 original**: o `nPedRegEvento` (3 dígitos)
 * foi removido tanto da composição do `Id` quanto do corpo de `infPedReg`.
 * Manter o formato antigo causa rejeição E1235 ("Falha no esquema XML do
 * DF-e — The Pattern constraint failed") em produção.
 */
export interface BuildEventoPedidoIdParams {
  readonly chaveAcesso: string;
  readonly tipoEvento: string;
}

export class InvalidEventoPedidoIdParamError extends ValidationError {
  constructor(
    public readonly field: keyof BuildEventoPedidoIdParams,
    public readonly value: string,
    detail: string,
  ) {
    super(`Parâmetro inválido para ID do pedido de evento (${field}="${value}"): ${detail}`);
  }
}

// Derivado do TSIdPedRegEvt: a chave embutida no Id precisa casar com este
// recorte (o Id composto é validado pelo XSD do pedRegEvento no envio).
const REGEX_TIPO_EVENTO = /^\d{6}$/;

export function buildEventoPedidoId(params: BuildEventoPedidoIdParams): string {
  const { chaveAcesso, tipoEvento } = params;
  if (!isValidChaveAcesso(chaveAcesso)) {
    throw new InvalidEventoPedidoIdParamError(
      'chaveAcesso',
      chaveAcesso,
      'deve conter 50 caracteres no formato da chave de acesso (posição 9 = tpInsc 1|2; inscrição federal alfanumérica apenas quando tpInsc=2).',
    );
  }
  if (!REGEX_TIPO_EVENTO.test(tipoEvento)) {
    throw new InvalidEventoPedidoIdParamError(
      'tipoEvento',
      tipoEvento,
      'deve conter exatamente 6 dígitos.',
    );
  }
  return `PRE${chaveAcesso}${tipoEvento}`;
}
