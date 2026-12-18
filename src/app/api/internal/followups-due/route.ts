import { NextRequest, NextResponse } from 'next/server';
import { validateInternalApiKey } from '@/lib/admin/api-auth';
import { getDashboardSummary } from '@/lib/admin/leads/repository';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = validateInternalApiKey(req);
  if (!auth.authorized) {
    return auth.unauthorizedResponse!;
  }

  try {
    const { searchParams } = new URL(req.url);
    const dateStr = searchParams.get('date');
    const channelParam = searchParams.get('channel')?.toLowerCase();
    const refDate = dateStr ? new Date(`${dateStr}T12:00:00+07:00`) : new Date();

    const summary = await getDashboardSummary(refDate, true);

    const filteredDue = summary.dueLeads.filter(({ lead }) => {
      if (!channelParam) return true;
      const ch = lead.channel_utama || 'whatsapp';
      if (channelParam === 'email') return ch === 'email' || ch === 'keduanya';
      if (channelParam === 'whatsapp') return ch === 'whatsapp' || ch === 'keduanya';
      return true;
    });

    return NextResponse.json({
      ok: true,
      data: {
        date: refDate.toISOString(),
        total_due: filteredDue.length,
        due_leads: filteredDue.map(({ lead, daysOverdue, lastInteractionDate }) => ({
          id: lead.id,
          nama_bisnis: lead.nama_bisnis,
          tier: lead.tier,
          channel_utama: lead.channel_utama,
          sektor: lead.sektor,
          kota: lead.kota,
          wilayah: lead.wilayah,
          nomor_telepon: lead.nomor_telepon,
          email: lead.email,
          status: lead.status,
          days_overdue: daysOverdue,
          last_interaction_date: lastInteractionDate,
        })),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
