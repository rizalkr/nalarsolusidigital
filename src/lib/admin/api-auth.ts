import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

function validateBearerSecret(
  req: NextRequest,
  expectedKey: string | undefined,
  envName: string
): {
  authorized: boolean;
  unauthorizedResponse?: NextResponse;
} {
  if (!expectedKey) {
    return {
      authorized: false,
      unauthorizedResponse: NextResponse.json(
        { ok: false, error: `${envName} is not configured on the server.` },
        { status: 401 }
      ),
    };
  }

  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return {
      authorized: false,
      unauthorizedResponse: NextResponse.json(
        {
          ok: false,
          error: 'Missing or malformed Authorization header. Expected Bearer token.',
        },
        { status: 401 }
      ),
    };
  }

  const providedKey = match[1].trim();
  const expectedBuffer = Buffer.from(expectedKey);
  const providedBuffer = Buffer.from(providedKey);

  if (
    expectedBuffer.length !== providedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    return {
      authorized: false,
      unauthorizedResponse: NextResponse.json(
        { ok: false, error: 'Invalid API key.' },
        { status: 401 }
      ),
    };
  }

  return { authorized: true };
}

export function validateInternalApiKey(req: NextRequest): {
  authorized: boolean;
  unauthorizedResponse?: NextResponse;
} {
  return validateBearerSecret(req, process.env.TEPA_API_KEY, 'TEPA_API_KEY');
}

export function validateBrevoWebhookAuth(req: NextRequest): {
  authorized: boolean;
  unauthorizedResponse?: NextResponse;
} {
  return validateBearerSecret(
    req,
    process.env.BREVO_WEBHOOK_SECRET,
    'BREVO_WEBHOOK_SECRET'
  );
}
