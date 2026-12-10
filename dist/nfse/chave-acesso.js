/**
 * Chave Nacional NFS-e sem o literal `NFS`: 50 caracteres.
 * RTC v1.01 mantém o código aleatório numérico de 9 posições. NT 009 v1.02
 * usa Série DPS (5) + código aleatório alfanumérico (4) + DV (1).
 */
const REGEX_CHAVE_ACESSO = /^[0-9]{8}(?:1[0-9]{14}|2[0-9A-Z]{14})(?:[0-9]{27}|[0-9]{22}[0-9A-Z]{4}[0-9])$/;
export function isValidChaveAcesso(chaveAcesso) {
    return REGEX_CHAVE_ACESSO.test(chaveAcesso);
}
//# sourceMappingURL=chave-acesso.js.map