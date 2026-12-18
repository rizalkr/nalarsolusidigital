import { NextRequest, NextResponse } from 'next/server';
import { validateBrevoWebhookAuth } from '@/lib/admin/api-auth';
import { ingestBrevoEvents, BrevoRawEventInput } from '@/lib/admin/leads/repository';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = validateBrevoWebhookAuth(req);
  if (!auth.authorized) {
    return auth.unauthorizedResponse!;
  }

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Malformed or missing JSON request body.' },
        { status: 400 }
      );
    }

    const rawEvents: BrevoRawEventInput[] = Array.isArray(body)
      ? (body as BrevoRawEventInput[])
      : body && typeof body === 'object'
      ? [body as BrevoRawEventInput]
      : [];

    if (rawEvents.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Expected Brevo webhook JSON object or non-empty array.' },
        { status: 400 }
      );
    }

    const result = await ingestBrevoEvents(rawEvents, {
      source: 'webhook',
      useServiceRole: true,
    });

    return NextResponse.json({
      ok: true,
      data: result,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
