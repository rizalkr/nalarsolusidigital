import { describe, it, expect } from 'vitest';
import {
  buildDailyTrendSeries,
  computeChannelComparison,
  computeDimensionBreakdown,
  computeHotEmailLeads,
  computeLeadFunnelMetrics,
  computeRate,
  filterLeadsByChannelExact,
  formatPercent,
} from './dashboard-metrics';
import { ALL_LEAD_STATUSES } from './constants';
import { ChannelUtama, DashboardLeadSnapshot } from './types';

function makeLead(overrides: Partial<DashboardLeadSnapshot>): DashboardLeadSnapshot {
  return {
    id: 'lead-1',
    tier: 1,
    status: 'siap_kirim',
    verification_status: 'terverifikasi',
    nama_bisnis: 'PT Contoh Jaya',
    kota: 'Surabaya',
    wilayah: 'Jawa Timur',
    sektor: 'Manufaktur',
    batch_riset: 'batch-15',
    nomor_telepon: '081234567890',
    email: 'halo@contoh.co.id',
    domain: 'contoh.co.id',
    channel_utama: 'whatsapp',
    skor: 92,
    strategi_pitch: 'Audit website B2B',
    status_email_terakhir: null,
    jumlah_opened: 0,
    jumlah_klik: 0,
    email_terakhir_dikirim_pada: null,
    email_terakhir_delivered_pada: null,
    email_terakhir_dibuka_pada: null,
    followup_email_berikutnya_pada: null,
    balasan_terakhir_pada: null,
    updated_at: '2026-12-18T10:00:00.000Z',
    ...overrides,
  };
}

describe('dashboard-metrics', () => {
  it('computes and formats percentage rates cleanly including zero-denominator', () => {
    expect(computeRate(0, 0)).toBeNull();
    expect(formatPercent(null)).toBe('—');
    expect(computeRate(3, 8)).toBe(37.5);
    expect(formatPercent(37.5)).toBe('37.5%');
    expect(computeRate(1, 3)).toBe(33.3);
  });

  it('filters leads by exact-match channel', () => {
    const leads = [
      makeLead({ id: '1', channel_utama: 'whatsapp' }),
      makeLead({ id: '2', channel_utama: 'email' }),
      makeLead({ id: '3', channel_utama: 'keduanya' }),
    ];

    expect(filterLeadsByChannelExact(leads, 'all')).toHaveLength(3);
    expect(filterLeadsByChannelExact(leads, 'whatsapp').map((l) => l.id)).toEqual(['1']);
    expect(filterLeadsByChannelExact(leads, 'email').map((l) => l.id)).toEqual(['2']);
    expect(filterLeadsByChannelExact(leads, 'keduanya').map((l) => l.id)).toEqual(['3']);
  });

  it('computes all 13 status counts, contacted basis, replyRate, and closeRate', () => {
    const leads = [
      makeLead({ id: '1', status: 'riset', tier: 1, channel_utama: 'whatsapp' }),
      makeLead({ id: '2', status: 'siap_kirim', tier: 2, channel_utama: 'email' }),
      makeLead({ id: '3', status: 'terkirim', tier: 1, channel_utama: 'email' }),
      makeLead({ id: '4', status: 'followup_1', tier: 2, channel_utama: 'whatsapp' }),
      makeLead({ id: '5', status: 'replied', tier: 1, channel_utama: 'keduanya' }),
      makeLead({ id: '6', status: 'closed', tier: 1, channel_utama: 'email' }),
    ];

    const funnel = computeLeadFunnelMetrics(leads);

    for (const s of ALL_LEAD_STATUSES) {
      expect(typeof funnel.statusCounts[s]).toBe('number');
    }

    expect(funnel.totalLeads).toBe(6);
    expect(funnel.statusCounts.riset).toBe(1);
    expect(funnel.statusCounts.siap_kirim).toBe(1);
    expect(funnel.statusCounts.terkirim).toBe(1);
    expect(funnel.statusCounts.followup_1).toBe(1);
    expect(funnel.statusCounts.replied).toBe(1);
    expect(funnel.statusCounts.closed).toBe(1);
    expect(funnel.contactedCount).toBe(4);
    expect(funnel.repliedAndClosedCount).toBe(2);
    expect(funnel.replyRate).toBe(50);
    expect(funnel.closeRate).toBe(25);
    expect(funnel.channelCounts).toEqual({ whatsapp: 2, email: 3, keduanya: 1 });
    expect(funnel.tierCounts).toEqual({ 1: 4, 2: 2, 3: 0, 4: 0 });
  });

  it('computes channel comparison rows accurately', () => {
    const leads = [
      makeLead({ id: '1', channel_utama: 'whatsapp', status: 'terkirim' }),
      makeLead({ id: '2', channel_utama: 'email', status: 'replied' }),
      makeLead({ id: '3', channel_utama: 'email', status: 'terkirim' }),
      makeLead({ id: '4', channel_utama: 'keduanya', status: 'closed' }),
    ];

    const rows = computeChannelComparison(leads);
    expect(rows).toHaveLength(3);

    const waRow = rows.find((r) => r.channel === 'whatsapp')!;
    expect(waRow.contacted).toBe(1);
    expect(waRow.replyRate).toBe(0);

    const emailRow = rows.find((r) => r.channel === 'email')!;
    expect(emailRow.contacted).toBe(2);
    expect(emailRow.repliedAndClosed).toBe(1);
    expect(emailRow.replyRate).toBe(50);

    const dualRow = rows.find((r) => r.channel === 'keduanya')!;
    expect(dualRow.closed).toBe(1);
    expect(dualRow.closeRate).toBe(100);
  });

  it('computes dimension breakdown for batch_riset, wilayah, and sektor', () => {
    const leads = [
      makeLead({ id: '1', batch_riset: 'batch-15', wilayah: 'Jawa Timur', sektor: 'Konstruksi', status: 'terkirim' }),
      makeLead({ id: '2', batch_riset: 'batch-15', wilayah: 'Jawa Timur', sektor: 'Konstruksi', status: 'replied' }),
      makeLead({ id: '3', batch_riset: null, wilayah: 'Jawa Tengah', sektor: 'Logistik', status: 'siap_kirim' }),
    ];

    const byBatch = computeDimensionBreakdown(leads, 'batch_riset');
    expect(byBatch.map((b) => b.label)).toEqual(['batch-15', 'Tanpa Batch']);
    expect(byBatch[0].replyRate).toBe(50);
    expect(byBatch[1].siapKirim).toBe(1);

    const byWilayah = computeDimensionBreakdown(leads, 'wilayah');
    expect(byWilayah.map((w) => w.label)).toEqual(['Jawa Timur', 'Jawa Tengah']);

    const bySektor = computeDimensionBreakdown(leads, 'sektor');
    expect(bySektor.map((s) => s.label)).toEqual(['Konstruksi', 'Logistik']);
  });

  it('selects and sorts hot email leads excluding replied/closed/do_not_contact', () => {
    const leads = [
      makeLead({
        id: 'old-open',
        channel_utama: 'email',
        status: 'terkirim',
        jumlah_opened: 2,
        email_terakhir_dibuka_pada: '2026-12-16T08:00:00.000Z',
      }),
      makeLead({
        id: 'new-click',
        channel_utama: 'keduanya',
        status: 'followup_1',
        jumlah_opened: 1,
        jumlah_klik: 1,
        email_terakhir_dibuka_pada: '2026-12-18T09:00:00.000Z',
      }),
      makeLead({
        id: 'already-replied',
        channel_utama: 'email',
        status: 'replied',
        jumlah_opened: 5,
      }),
      makeLead({
        id: 'wa-only',
        channel_utama: 'whatsapp',
        status: 'terkirim',
        jumlah_opened: 3,
      }),
    ];

    const hot = computeHotEmailLeads(leads, 5);
    expect(hot.map((l) => l.id)).toEqual(['new-click', 'old-open']);
  });

  it('builds WIB daily trend buckets and filters by channel exact match', () => {
    const leadChannelMap = new Map<string, ChannelUtama>([
      ['l-wa', 'whatsapp'],
      ['l-email', 'email'],
      ['l-dual', 'keduanya'],
    ]);

    // 2026-12-18T20:00:00Z is 2026-12-19 03:00 WIB
    const interactions = [
      {
        lead_id: 'l-wa',
        jenis: 'penawaran' as const,
        channel: 'whatsapp',
        terjadi_pada: '2026-12-18T05:00:00.000Z', // 18 Dec WIB
      },
      {
        lead_id: 'l-email',
        jenis: 'penawaran' as const,
        channel: 'email',
        terjadi_pada: '2026-12-18T20:00:00.000Z', // 19 Dec WIB
      },
      {
        lead_id: 'l-dual',
        jenis: 'balasan_masuk' as const,
        channel: 'email',
        terjadi_pada: '2026-12-18T21:00:00.000Z', // 19 Dec WIB
      },
    ];

    const emailEvents = [
      {
        lead_id: 'l-email',
        event: 'delivered' as const,
        terjadi_pada: '2026-12-18T20:05:00.000Z', // 19 Dec WIB
      },
      {
        lead_id: 'l-email',
        event: 'opened' as const,
        terjadi_pada: '2026-12-18T20:10:00.000Z', // 19 Dec WIB
      },
    ];

    const seriesAll = buildDailyTrendSeries({
      interactions,
      emailEvents,
      leadChannelMap,
      referenceDate: '2026-12-19T08:00:00+07:00',
      days: 7,
      channelFilter: 'all',
    });

    expect(seriesAll).toHaveLength(7);
    const dec18 = seriesAll.find((p) => p.date === '2026-12-18')!;
    const dec19 = seriesAll.find((p) => p.date === '2026-12-19')!;
    expect(dec18.waPenawaran).toBe(1);
    expect(dec19.emailPenawaran).toBe(1);
    expect(dec19.balasan).toBe(1);
    expect(dec19.emailDelivered).toBe(1);
    expect(dec19.emailOpened).toBe(1);

    const seriesEmailOnly = buildDailyTrendSeries({
      interactions,
      emailEvents,
      leadChannelMap,
      referenceDate: '2026-12-19T08:00:00+07:00',
      days: 14,
      channelFilter: 'email',
    });

    expect(seriesEmailOnly).toHaveLength(14);
    const dec18Email = seriesEmailOnly.find((p) => p.date === '2026-12-18')!;
    const dec19Email = seriesEmailOnly.find((p) => p.date === '2026-12-19')!;
    expect(dec18Email.waPenawaran).toBe(0);
    expect(dec19Email.emailPenawaran).toBe(1);
    expect(dec19Email.balasan).toBe(0);
  });
});
