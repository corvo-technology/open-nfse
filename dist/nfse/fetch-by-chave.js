import { TipoAmbiente } from '../ambiente.js';
import { InvalidChaveAcessoError } from '../errors/validation.js';
import { gzipBase64DecodeToText } from '../http/encoding.js';
import { isValidChaveAcesso } from './chave-acesso.js';
import { parseNfseXml } from './parse-xml.js';
export async function fetchByChave(httpClient, chaveAcesso) {
    if (!isValidChaveAcesso(chaveAcesso)) {
        throw new InvalidChaveAcessoError(chaveAcesso);
    }
    const raw = await httpClient.get(`/nfse/${chaveAcesso}`);
    const xmlNfse = gzipBase64DecodeToText(raw.nfseXmlGZipB64);
    return {
        chaveAcesso: raw.chaveAcesso,
        xmlNfse,
        nfse: parseNfseXml(xmlNfse),
        tipoAmbiente: raw.tipoAmbiente === 1 ? TipoAmbiente.Producao : TipoAmbiente.Homologacao,
        versaoAplicativo: raw.versaoAplicativo,
        dataHoraProcessamento: new Date(raw.dataHoraProcessamento),
    };
}
//# sourceMappingURL=fetch-by-chave.js.map