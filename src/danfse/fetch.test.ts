import { describe, expect, it, vi } from 'vitest';
import type { HttpClient } from '../http/client.js';
import { consultarDanfse } from './fetch.js';

const CHAVE_LEGACY = '21113002200574753000100000000000146726037032711025';
const CHAVE_NT009 = `${CHAVE_LEGACY.slice(0, 45)}A${CHAVE_LEGACY.slice(46)}`;

describe('consultarDanfse', () => {
  it('requests a DANFSe with an NT 009 v1.02 alphanumeric random code', async () => {
    const pdf = Buffer.from('%PDF-test');
    const getPdf = vi.fn().mockResolvedValue(pdf);
    const httpClient = { getPdf } as unknown as HttpClient;

    await expect(consultarDanfse(httpClient, CHAVE_NT009)).resolves.toBe(pdf);
    expect(getPdf).toHaveBeenCalledWith(`/${CHAVE_NT009}`);
  });
});
