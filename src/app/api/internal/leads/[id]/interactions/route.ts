import { NextRequest, NextResponse } from 'next/server';
import { validateInternalApiKey } from '@/lib/admin/api-auth';
import { transitionLeadWithAudit, getLeadDetail } from '@/lib/admin/leads/repository';
import { normalizeInteractionChannel } from '@/lib/admin/leads/rules';
import { LeadStatus, InteractionType } from '@/lib/admin/leads/types';

export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  const auth = validateInternalApiKey(req);
  if (!auth.authorized) {
    return auth.unauthorizedResponse!;
  }

  try {
    const { id } = await params;
    const body = await req.json();

    const jenis = body.jenis as InteractionType;
    const isi = body.isi as string | undefined;
    const terjadiPada = body.terjadi_pada as string | undefined;
    const rawChannel = body.channel as string | undefined;

    if (!jenis) {
      return NextResponse.json(
        { ok: false, error: 'Field "jenis" is required.' },
        { status: 400 }
      );
    }

    const detail = await getLeadDetail(id, true);
    if (!detail) {
      return NextResponse.json({ ok: false, error: 'Lead not found.' }, { status: 404 });
    }

    let targetStatus = body.status as LeadStatus | undefined;
    if (!targetStatus) {
      if (jenis === 'penawaran' && detail.lead.status === 'siap_kirim') {
        targetStatus = 'terkirim';
      } else if (jenis === 'followup_1') {
        targetStatus = 'followup_1';
      } else if (jenis === 'followup_2') {
        targetStatus = 'followup_2';
      } else if (jenis === 'balasan_masuk') {
        targetStatus = 'replied';
      } else {
        targetStatus = detail.lead.status;
      }
    }

    const defaultChannel = detail.lead.channel_utama === 'email' ? 'email' : 'whatsapp';
    const normalizedChannel = normalizeInteractionChannel(rawChannel, defaultChannel);

    const result = await transitionLeadWithAudit(
      {
        leadId: id,
        toStatus: targetStatus,
        interaction: {
          jenis,
          isi: isi || null,
          terjadi_pada: terjadiPada || new Date().toISOString(),
          channel: normalizedChannel,
          subjek_email: (body.subjek_email as string | undefined) || null,
          email_tujuan: (body.email_tujuan as string | undefined) || null,
          email_pengirim: (body.email_pengirim as string | undefined) || null,
          provider: (body.provider as string | undefined) || null,
          provider_message_id: (body.provider_message_id as string | undefined) || null,
          batch_kirim: (body.batch_kirim as string | undefined) || null,
        },
        actorPrefix: 'api: ',
      },
      true
    );

    return NextResponse.json({
      ok: true,
      data: {
        lead: result.lead,
        interaction: result.interaction,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
