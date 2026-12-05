import { afterEach, describe, expect, it, vi } from 'vitest';
import { PdfBackendService } from './pdf-backend.service';

describe('PDF engine replacement errors', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the engine available when it rejects a document', async () => {
    const service = new PdfBackendService();
    service.status.set('up');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Password required' }), { status: 400 })));

    await expect(service.replace(new ArrayBuffer(1), { find: 'a', replace: 'b' })).rejects.toThrow('Password required');
    expect(service.status()).toBe('up');
  });

  it('marks the engine unavailable when the request cannot reach it', async () => {
    const service = new PdfBackendService();
    service.status.set('up');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(service.replace(new ArrayBuffer(1), { find: 'a', replace: 'b' })).rejects.toThrow('Failed to fetch');
    expect(service.status()).toBe('down');
  });
});
