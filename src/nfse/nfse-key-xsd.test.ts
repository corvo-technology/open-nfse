import { describe, expect, it } from 'vitest';
import { validateXML } from 'xmllint-wasm';
import { RTC_NT009_R1_SCHEMAS } from './_rtc-schemas.generated.js';

const LEGACY_KEY = '21113002200574753000100000000000146726037032711025';
const NT009_KEY = `${LEGACY_KEY.slice(0, 45)}A${LEGACY_KEY.slice(46)}`;

describe('NT 009 v1.02 NFS-e Id schema', () => {
  it('accepts an Id with the four-character alphanumeric code', async () => {
    const types = RTC_NT009_R1_SCHEMAS.find((file) => file.fileName === 'tiposSimples_v1.02.xsd');
    if (!types) throw new Error('NT 009 simple types schema missing');

    const schema = `<?xml version="1.0" encoding="UTF-8"?>
      <xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
        xmlns:tns="http://www.sped.fazenda.gov.br/nfse"
        targetNamespace="http://www.sped.fazenda.gov.br/nfse"
        elementFormDefault="qualified">
        <xs:include schemaLocation="tiposSimples_v1.02.xsd"/>
        <xs:element name="nfseId" type="tns:TSIdNFSe"/>
      </xs:schema>`;

    const result = await validateXML({
      xml: [
        {
          fileName: 'nfse-id.xml',
          contents: `<nfseId xmlns="http://www.sped.fazenda.gov.br/nfse">NFS${NT009_KEY}</nfseId>`,
        },
      ],
      schema: [{ fileName: 'test-schema.xsd', contents: schema }],
      preload: [{ fileName: types.fileName, contents: types.contents }],
    });

    expect(result.valid, JSON.stringify(result.errors ?? result)).toBe(true);
  });
});
