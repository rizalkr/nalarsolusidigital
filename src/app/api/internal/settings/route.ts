import { NextRequest, NextResponse } from 'next/server';
import { validateInternalApiKey } from '@/lib/admin/api-auth';
import { updateOperationalSettings, getOperationalSettings } from '@/lib/admin/leads/repository';
import { SETTINGS_LIMITS } from '@/lib/admin/leads/constants';
import { normalizeLeadEmail } from '@/lib/admin/leads/rules';
import { OperationalSettings } from '@/lib/admin/leads/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = validateInternalApiKey(req);
  if (!auth.authorized) {
    return auth.unauthorizedResponse!;
  }

  try {
    const settings = await getOperationalSettings(true);
    return NextResponse.json({
      ok: true,
      data: settings,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = validateInternalApiKey(req);
  if (!auth.authorized) {
    return auth.unauthorizedResponse!;
  }

  try {
    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Malformed or missing JSON request body.' },
        { status: 400 }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { ok: false, error: 'Request body must be a valid JSON object.' },
        { status: 400 }
      );
    }

    const updates: Partial<OperationalSettings> = {};

    const intFields = [
      { key: 'maxDailySlots', limits: SETTINGS_LIMITS.maxDailySlots },
      { key: 'waAccounts', limits: SETTINGS_LIMITS.waAccounts },
      { key: 'maxDailyEmailSlots', limits: SETTINGS_LIMITS.maxDailyEmailSlots },
      { key: 'emailAccounts', limits: SETTINGS_LIMITS.emailAccounts },
    ] as const;

    for (const { key, limits } of intFields) {
      if (key in body) {
        const val = body[key];
        if (
          typeof val !== 'number' ||
          !Number.isInteger(val) ||
          val < limits.min ||
          val > limits.max
        ) {
          return NextResponse.json(
            {
              ok: false,
              error: `Field "${key}" must be an integer between ${limits.min} and ${limits.max}.`,
            },
            { status: 400 }
          );
        }
        updates[key] = val;
      }
    }

    if ('emailSenderAddress' in body) {
      const val = body.emailSenderAddress;
      const normalized = typeof val === 'string' ? normalizeLeadEmail(val) : null;
      if (!normalized) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Field "emailSenderAddress" must be a valid email address.',
          },
          { status: 400 }
        );
      }
      updates.emailSenderAddress = normalized;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'No valid operational settings provided. Whitelisted fields are "maxDailySlots", "waAccounts", "maxDailyEmailSlots", "emailAccounts", and "emailSenderAddress".',
        },
        { status: 400 }
      );
    }

    const result = await updateOperationalSettings(updates, true);

    return NextResponse.json({
      ok: true,
      data: result,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
