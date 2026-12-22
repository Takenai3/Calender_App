import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BulkDeletePartialError,
  calendarApi,
  MAX_BULK_DELETE_CHUNK_SIZE
} from '../src/api/calendarApi';

describe('calendarApi.bulkDeleteEvents chunking', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deduplicates IDs and splits 450 unique IDs into 3 sequential chunks (200 + 200 + 50)', async () => {
    const chunkSizes: number[] = [];
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { ids: string[] };
      chunkSizes.push(body.ids.length);
      return new Response(
        JSON.stringify({
          deletedCount: body.ids.length,
          requestedCount: body.ids.length
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    // 450 unique IDs + duplicates + whitespace
    const ids = [
      ...Array.from({ length: 450 }, (_, i) => `evt-${i + 1}`),
      'evt-1',
      ' evt-2 ',
      '   '
    ];

    const result = await calendarApi.bulkDeleteEvents(ids);

    expect(MAX_BULK_DELETE_CHUNK_SIZE).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(chunkSizes).toEqual([200, 200, 50]);
    expect(result).toEqual({ deletedCount: 450, requestedCount: 450 });
  });

  it('throws BulkDeletePartialError with already-deleted count when a middle chunk fails', async () => {
    let callIndex = 0;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      callIndex += 1;
      const body = JSON.parse(String(init?.body ?? '{}')) as { ids: string[] };
      if (callIndex === 1) {
        return new Response(
          JSON.stringify({
            deletedCount: body.ids.length,
            requestedCount: body.ids.length
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ error: 'Server error on chunk 2' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const ids = Array.from({ length: 450 }, (_, i) => `evt-${i + 1}`);

    let caught: unknown;
    try {
      await calendarApi.bulkDeleteEvents(ids);
    } catch (err) {
      caught = err;
    }

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(caught).toBeInstanceOf(BulkDeletePartialError);
    const partialErr = caught as BulkDeletePartialError;
    expect(partialErr.deletedCount).toBe(200);
    expect(partialErr.requestedCount).toBe(450);
    expect(partialErr.message).toContain('200/450');
    expect(partialErr.message).toContain('Server error on chunk 2');
  });

  it('returns zero counts without calling fetch when input has no valid IDs', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await calendarApi.bulkDeleteEvents(['', '   ']);
    expect(result).toEqual({ deletedCount: 0, requestedCount: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
