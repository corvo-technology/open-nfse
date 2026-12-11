import { XsdValidationError } from '../errors/validation.js';
import { RTC_NT009_R1_SCHEMAS, RTC_V1_01_SCHEMAS, } from './_rtc-schemas.generated.js';
import { DEFAULT_DPS_LAYOUT, DPS_VERSAO_BY_LAYOUT } from './layout.js';
// Os arquivos do pacote oficial v1.02 se chamam `*_v1.02.xsd`; os do v1.01, `*_v1.01.xsd`.
const schemaFile = (base, layout) => `${base}_v${DPS_VERSAO_BY_LAYOUT[layout]}.xsd`;
export async function validateDpsXml(xml, options) {
    return validateAgainst(xml, 'DPS', 'dps.xml', options);
}
export async function validatePedRegEventoXml(xml, options) {
    return validateAgainst(xml, 'pedRegEvento', 'pedRegEvento.xml', options);
}
export async function validateEventoXml(xml, options) {
    return validateAgainst(xml, 'evento', 'evento.xml', options);
}
async function validateAgainst(xml, mainSchema, xmlLabel, options) {
    const throwOnInvalid = options?.throwOnInvalid ?? true;
    const layout = options?.layout ?? DEFAULT_DPS_LAYOUT;
    const result = await runValidation(xml, schemaFile(mainSchema, layout), xmlLabel, layout);
    if (result.valid) {
        return throwOnInvalid ? undefined : result;
    }
    if (throwOnInvalid) {
        throw new XsdValidationError(result.violations);
    }
    return result;
}
async function runValidation(xml, mainSchemaFile, xmlLabel, layout) {
    const { validateXML } = await import('xmllint-wasm');
    const schemas = layout === 'nt009-r1' ? RTC_NT009_R1_SCHEMAS : RTC_V1_01_SCHEMAS;
    const main = schemas.find((s) => s.fileName === mainSchemaFile);
    if (!main) {
        throw new Error(`schema principal ${mainSchemaFile} ausente nos bundled XSDs.`);
    }
    const preload = schemas
        .filter((s) => s.fileName !== mainSchemaFile)
        .map((s) => ({
        fileName: s.fileName,
        contents: s.contents,
    }));
    const out = await validateXML({
        xml: [{ fileName: xmlLabel, contents: xml }],
        schema: [{ fileName: main.fileName, contents: main.contents }],
        preload,
    });
    const violations = (out.errors ?? []).map((e) => {
        const line = typeof e.loc?.lineNumber === 'number' ? e.loc.lineNumber : undefined;
        return line !== undefined
            ? { message: e.message ?? e.rawMessage ?? 'violação desconhecida', line }
            : { message: e.message ?? e.rawMessage ?? 'violação desconhecida' };
    });
    return { valid: out.valid, violations };
}
//# sourceMappingURL=validate-xml.js.map