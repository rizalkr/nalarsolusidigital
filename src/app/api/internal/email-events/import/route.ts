import { NextRequest, NextResponse } from 'next/server';
import Papa from 'papaparse';
import { validateInternalApiKey } from '@/lib/admin/api-auth';
import { ingestBrevoEvents, BrevoRawEventInput } from '@/lib/admin/leads/repository';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = validateInternalApiKey(req);
  if (!auth.authorized) {
    return auth.unauthorizedResponse!;
  }

  try {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Malformed or missing JSON request body.' },
        { status: 400 }
      );
    }

    let rawEvents: BrevoRawEventInput[] = [];

    if (typeof body?.csv === 'string' && body.csv.trim()) {
      const parsed = Papa.parse<BrevoRawEventInput>(body.csv, {
        header: true,
        skipEmptyLines: 'greedy',
      });
      if (parsed.errors && parsed.errors.length > 0 && parsed.data.length === 0) {
        return NextResponse.json(
          { ok: false, error: `Invalid CSV: ${parsed.errors[0].message}` },
          { status: 400 }
        );
      }
      rawEvents = parsed.data;
    } else if (Array.isArray(body?.events)) {
      rawEvents = body.events as BrevoRawEventInput[];
    } else {
      return NextResponse.json(
        { ok: false, error: 'Provide either "csv" string or "events" array.' },
        { status: 400 }
      );
    }

    if (rawEvents.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'No Brevo events found to import.' },
        { status: 400 }
      );
    }

    const result = await ingestBrevoEvents(rawEvents, {
      source: 'api_import',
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
