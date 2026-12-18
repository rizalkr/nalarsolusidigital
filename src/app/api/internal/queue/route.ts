import { NextRequest, NextResponse } from 'next/server';
import { validateInternalApiKey } from '@/lib/admin/api-auth';
import { getQueueData, getDashboardSummary } from '@/lib/admin/leads/repository';
import { InteractionChannel } from '@/lib/admin/leads/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = validateInternalApiKey(req);
  if (!auth.authorized) {
    return auth.unauthorizedResponse!;
  }

  try {
    const { searchParams } = new URL(req.url);
    const channelParam = searchParams.get('channel')?.toLowerCase();
    const channel: InteractionChannel = channelParam === 'email' ? 'email' : 'whatsapp';

    const queueData = await getQueueData(new Date(), true, channel);
    const summary = await getDashboardSummary(new Date(), true);

    return NextResponse.json({
      ok: true,
      data: {
        channel,
        operational_status: summary.operationalStatus,
        ...(channel === 'email'
          ? { email_operational_status: summary.emailOperationalStatus }
          : {}),
        siap_kirim_count: queueData.siapKirim.length,
        followup_due_count: queueData.followupDue.length,
        hold_count: queueData.holdList.length,
        siap_kirim: queueData.siapKirim.map((l) => ({
          id: l.id,
          tier: l.tier,
          channel_utama: l.channel_utama,
          nama_bisnis: l.nama_bisnis,
          sektor: l.sektor,
          kota: l.kota,
          wilayah: l.wilayah,
          nomor_telepon: l.nomor_telepon,
          link_wa: l.link_wa,
          email: l.email,
          website: l.website,
          skor: l.skor,
          layanan_pintu_masuk: l.layanan_pintu_masuk,
          email_draft_subject: l.email_draft_subject,
          email_draft_body: l.email_draft_body,
          strategi_pitch: l.strategi_pitch,
          updated_at: l.updated_at,
        })),
        hold: queueData.holdList.map((l) => ({
          id: l.id,
          nama_bisnis: l.nama_bisnis,
          tier: l.tier,
          channel_utama: l.channel_utama,
          nomor_telepon: l.nomor_telepon,
          email: l.email,
          verification_status: l.verification_status,
          verification_source: l.verification_source,
          catatan: l.catatan,
        })),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
