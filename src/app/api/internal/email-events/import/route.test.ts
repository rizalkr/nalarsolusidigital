import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';

const { mockIngestBrevoEvents } = vi.hoisted(() => ({
  mockIngestBrevoEvents: vi.fn(),
}));

vi.mock('@/lib/admin/leads/repository', () => ({
  ingestBrevoEvents: (...args: unknown[]) => mockIngestBrevoEvents(...args),
}));

describe('POST /api/internal/email-events/import', () => {
  const TEPA_KEY = 'tepa_test_key_12345';
  const originalKey = process.env.TEPA_API_KEY;

  beforeEach(() => {
    process.env.TEPA_API_KEY = TEPA_KEY;
    mockIngestBrevoEvents.mockReset();
  });

  afterEach(() => {
    process.env.TEPA_API_KEY = originalKey;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/internal/email-events/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ events: [] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('parses Brevo CSV payload and forwards rows to ingestBrevoEvents', async () => {
    mockIngestBrevoEvents.mockResolvedValueOnce({
      total_received: 2,
      inserted: 1,
      skipped_duplicates: 0,
      skipped_test: 1,
      unmatched: 0,
      invalid_events: 0,
    });

    const csv = [
      'st_text,ts,sub,frm,email,tag,mid,link',
      'First opening,18-12-2026 14:17:43,Subjek A,info@nalarsolusidigital.my.id,a@example.com,nalar-b2b-batch15-2026-12-18,<mid-1>,',
      'Sent,18-12-2026 13:18:00,Test,info@nalarsolusidigital.my.id,klontongrizal@gmail.com,nalar-email-test,<mid-test>,',
    ].join('\n');

    const req = new NextRequest('http://localhost:3000/api/internal/email-events/import', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${TEPA_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ csv }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(mockIngestBrevoEvents).toHaveBeenCalledTimes(1);
    const forwardedRows = mockIngestBrevoEvents.mock.calls[0][0];
    expect(forwardedRows).toHaveLength(2);
    expect(forwardedRows[0].st_text).toBe('First opening');
  });
});
