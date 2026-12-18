import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';

const { mockIngestBrevoEvents } = vi.hoisted(() => ({
  mockIngestBrevoEvents: vi.fn(),
}));

vi.mock('@/lib/admin/leads/repository', () => ({
  ingestBrevoEvents: (...args: unknown[]) => mockIngestBrevoEvents(...args),
}));

describe('POST /api/webhooks/brevo', () => {
  const SECRET = 'brevo_webhook_secret_test_999';
  const originalSecret = process.env.BREVO_WEBHOOK_SECRET;

  beforeEach(() => {
    process.env.BREVO_WEBHOOK_SECRET = SECRET;
    mockIngestBrevoEvents.mockReset();
  });

  afterEach(() => {
    process.env.BREVO_WEBHOOK_SECRET = originalSecret;
  });

  it('rejects requests without Authorization Bearer header (even if ?token= is passed)', async () => {
    const req = new NextRequest(
      `http://localhost:3000/api/webhooks/brevo?token=${SECRET}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ event: 'delivered', email: 'a@b.com', 'message-id': '<m1>' }),
      }
    );

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(mockIngestBrevoEvents).not.toHaveBeenCalled();
  });

  it('rejects invalid Bearer token with 401', async () => {
    const req = new NextRequest('http://localhost:3000/api/webhooks/brevo', {
      method: 'POST',
      headers: {
        authorization: 'Bearer wrong_secret',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ event: 'delivered', email: 'a@b.com', 'message-id': '<m1>' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('accepts valid Bearer token and forwards single event object to ingestBrevoEvents', async () => {
    mockIngestBrevoEvents.mockResolvedValueOnce({
      total_received: 1,
      inserted: 1,
      skipped_duplicates: 0,
      skipped_test: 0,
      unmatched: 0,
      invalid_events: 0,
    });

    const payload = {
      event: 'unique_opened',
      email: 'cs@solusibersama.co.id',
      'message-id': '<202612180717.28735556371@smtp-relay.mailin.fr>',
      ts_event: 1797580215,
      tag: 'nalar-b2b-batch15-2026-12-18',
    };

    const req = new NextRequest('http://localhost:3000/api/webhooks/brevo', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${SECRET}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.inserted).toBe(1);
    expect(mockIngestBrevoEvents).toHaveBeenCalledWith([payload], {
      source: 'webhook',
      useServiceRole: true,
    });
  });
});
