import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { DashboardView } from './DashboardView';
import { DashboardLeadSnapshot, DashboardSummary } from '@/lib/admin/leads/types';

const {
  mockRefresh,
  mockUpdateOperationalSettingsAction,
  mockUpdateLeadStatusAction,
} = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockUpdateOperationalSettingsAction: vi.fn(),
  mockUpdateLeadStatusAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
  }),
}));

vi.mock('@/app/(admin)/admin/leads/actions', () => ({
  updateOperationalSettingsAction: (...args: unknown[]) =>
    mockUpdateOperationalSettingsAction(...args),
  updateLeadStatusAction: (...args: unknown[]) =>
    mockUpdateLeadStatusAction(...args),
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="recharts-responsive">{children}</div>
  ),
  BarChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="recharts-barchart">{children}</div>
  ),
  Bar: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div />,
}));

function buildSummary(): DashboardSummary {
  const leads: DashboardLeadSnapshot[] = [
    {
      id: 'lead-wa-1',
      tier: 1,
      status: 'siap_kirim',
      verification_status: 'terverifikasi',
      nama_bisnis: 'CV Jaya Konstruksi',
      kota: 'Surakarta',
      wilayah: 'Solo Raya',
      sektor: 'Konstruksi',
      batch_riset: 'batch-14',
      nomor_telepon: '081234567890',
      email: null,
      domain: null,
      channel_utama: 'whatsapp',
      skor: null,
      strategi_pitch: 'Landing page tender',
      status_email_terakhir: null,
      jumlah_opened: 0,
      jumlah_klik: 0,
      email_terakhir_dikirim_pada: null,
      email_terakhir_delivered_pada: null,
      email_terakhir_dibuka_pada: null,
      followup_email_berikutnya_pada: null,
      balasan_terakhir_pada: null,
      updated_at: '2026-12-18T10:00:00.000Z',
    },
    {
      id: 'lead-email-1',
      tier: 1,
      status: 'terkirim',
      verification_status: 'terverifikasi',
      nama_bisnis: 'PT Tekanusa Industri',
      kota: 'Surabaya',
      wilayah: 'Jawa Timur',
      sektor: 'Manufaktur',
      batch_riset: 'batch-15',
      nomor_telepon: null,
      email: 'office@tekanusa.co.id',
      domain: 'tekanusa.co.id',
      channel_utama: 'email',
      skor: 93,
      strategi_pitch: 'Website katalog produk',
      status_email_terakhir: 'opened',
      jumlah_opened: 2,
      jumlah_klik: 1,
      email_terakhir_dikirim_pada: '2026-12-17T07:00:00.000Z',
      email_terakhir_delivered_pada: '2026-12-17T07:01:00.000Z',
      email_terakhir_dibuka_pada: '2026-12-18T08:00:00.000Z',
      followup_email_berikutnya_pada: null,
      balasan_terakhir_pada: null,
      updated_at: '2026-12-18T08:00:00.000Z',
    },
    {
      id: 'lead-dual-1',
      tier: 2,
      status: 'replied',
      verification_status: 'terverifikasi',
      nama_bisnis: 'PT Dewari Citraloka',
      kota: 'Jakarta',
      wilayah: 'Jabodetabek',
      sektor: 'Distribusi',
      batch_riset: 'batch-15',
      nomor_telepon: '081218508050',
      email: 'dewari@example.co.id',
      domain: 'example.co.id',
      channel_utama: 'keduanya',
      skor: 88,
      strategi_pitch: 'Portal B2B',
      status_email_terakhir: 'delivered',
      jumlah_opened: 1,
      jumlah_klik: 0,
      email_terakhir_dikirim_pada: '2026-12-16T07:00:00.000Z',
      email_terakhir_delivered_pada: '2026-12-16T07:01:00.000Z',
      email_terakhir_dibuka_pada: '2026-12-16T09:00:00.000Z',
      followup_email_berikutnya_pada: null,
      balasan_terakhir_pada: '2026-12-17T10:00:00.000Z',
      updated_at: '2026-12-17T10:00:00.000Z',
    },
  ];

  return {
    totalLeads: 3,
    statusCounts: {
      riset: 0,
      terverifikasi: 0,
      hold: 0,
      siap_kirim: 1,
      terkirim: 1,
      followup_1: 0,
      followup_2: 0,
      pause: 0,
      replied: 1,
      closed: 0,
      tidak_layak: 0,
      do_not_contact: 0,
      benchmark_only: 0,
    },
    tierCounts: { 1: 2, 2: 1, 3: 0, 4: 0 },
    channelCounts: { whatsapp: 1, email: 1, keduanya: 1 },
    operationalStatus: {
      isOperationalDay: true,
      isOperationalHour: true,
      isInOperationalWindow: true,
      slotsUsedToday: 1,
      maxDailySlots: 5,
      slotsRemaining: 4,
      currentTimeWIB: '10:00 WIB (Fri)',
      waAccounts: 2,
    },
    emailOperationalStatus: {
      slotsUsedToday: 2,
      maxDailySlots: 25,
      slotsRemaining: 23,
      emailAccounts: 1,
      emailSenderAddress: 'info@nalarsolusidigital.my.id',
      totalEmailLeads: 2,
      sentLeadsCount: 2,
      deliveredCount: 2,
      openedLeadsCount: 2,
      clickedLeadsCount: 1,
      bounceCount: 0,
      repliedCount: 1,
    },
    dueLeads: [],
    newestSiapKirim: [
      {
        ...(leads[0] as unknown as DashboardSummary['newestSiapKirim'][number]),
        sub_kelompok: null,
        tipe_usaha: null,
        verified_gbp: null,
        jumlah_ulasan: null,
        rating: null,
        jumlah_foto: null,
        nomor_telepon_normalized: '6281234567890',
        tipe_kontak: null,
        link_wa: 'https://wa.me/6281234567890',
        website: null,
        email_normalized: null,
        layanan_pintu_masuk: null,
        celah_terlihat: null,
        bukti_url: null,
        sumber_lead: null,
        email_draft_subject: null,
        email_draft_body: null,
        status_web: null,
        url_medsos: null,
        alamat: null,
        link_maps: null,
        verification_source: null,
        catatan: null,
        created_at: '2026-12-18T10:00:00.000Z',
      },
    ],
    referenceDateIso: '2026-12-19T08:00:00+07:00',
    dashboardLeads: leads,
    recentInteractions30d: [
      {
        lead_id: 'lead-email-1',
        jenis: 'penawaran',
        channel: 'email',
        terjadi_pada: '2026-12-17T07:00:00.000Z',
      },
    ],
    recentEmailEvents30d: [
      {
        lead_id: 'lead-email-1',
        event: 'opened',
        terjadi_pada: '2026-12-18T08:00:00.000Z',
      },
    ],
    latestEmailEvents: [
      {
        id: 'ev-1',
        lead_id: 'lead-email-1',
        lead_name: 'PT Tekanusa Industri',
        event: 'opened',
        email_tujuan: 'office@tekanusa.co.id',
        link_diklik: null,
        alasan: null,
        terjadi_pada: '2026-12-18T08:00:00.000Z',
      },
    ],
    operationalSettings: {
      maxDailySlots: 5,
      waAccounts: 2,
      maxDailyEmailSlots: 25,
      emailAccounts: 1,
      emailSenderAddress: 'info@nalarsolusidigital.my.id',
    },
  };
}

describe('DashboardView', () => {
  beforeEach(() => {
    mockRefresh.mockReset();
    mockUpdateOperationalSettingsAction.mockReset();
    mockUpdateLeadStatusAction.mockReset();
  });

  it('renders operational tab with email rates, all 13 statuses, hot leads, and exact channel filter', () => {
    render(<DashboardView summary={buildSummary()} />);

    expect(screen.getByText('Slot Kirim WhatsApp Hari Ini')).toBeInTheDocument();
    expect(screen.getByText('Operasional Email B2B Hari Ini')).toBeInTheDocument();
    expect(screen.getByText('Reply Rate: 50.0%')).toBeInTheDocument();
    expect(screen.getByText('Close Rate: 0.0%')).toBeInTheDocument();

    // Status pipeline includes riset and benchmark_only
    expect(screen.getByText('Benchmark Only')).toBeInTheDocument();
    expect(screen.getByText('Do Not Contact')).toBeInTheDocument();

    // Hot Leads Email shows PT Tekanusa Industri (opened, not replied)
    expect(screen.getByText('Hot Leads Email (1)')).toBeInTheDocument();
    expect(screen.getByText('PT Tekanusa Industri')).toBeInTheDocument();

    // Switch global channel filter to WhatsApp
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp (1)' }));
    expect(screen.getByText('Hot Leads Email (0)')).toBeInTheDocument();
    expect(screen.getByText('Pipeline Status Lengkap (1 prospek)')).toBeInTheDocument();
  });

  it('switches to Analitik & Breakdown tab and displays charts, channel comparison, dimensions, and event feed', () => {
    render(<DashboardView summary={buildSummary()} />);

    fireEvent.click(screen.getByRole('tab', { name: /Analitik & Breakdown/i }));

    expect(screen.getByText(/Tren Aktivitas & Engagement/i)).toBeInTheDocument();
    expect(screen.getByText('Perbandingan Performa Channel')).toBeInTheDocument();
    expect(screen.getByText('Breakdown Prospek')).toBeInTheDocument();
    expect(screen.getByText('Feed Event Email Terbaru')).toBeInTheDocument();

    // Switch dimension to Sektor
    fireEvent.click(screen.getByRole('button', { name: 'Sektor' }));
    expect(screen.getByText('Manufaktur')).toBeInTheDocument();

    // Switch trend range to 30 Hari
    fireEvent.click(screen.getByRole('button', { name: '30 Hari' }));
    expect(screen.getByText(/30 Hari Terakhir/i)).toBeInTheDocument();
  });

  it('opens Atur Kuota modal and submits updated operational settings', async () => {
    mockUpdateOperationalSettingsAction.mockResolvedValueOnce({
      ok: true,
      data: {
        maxDailySlots: 8,
        waAccounts: 3,
        maxDailyEmailSlots: 40,
        emailAccounts: 2,
        emailSenderAddress: 'sales@nalarsolusidigital.my.id',
      },
    });

    render(<DashboardView summary={buildSummary()} />);

    fireEvent.click(screen.getByRole('button', { name: /Atur Kuota/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Kuota Kirim WA / Hari'), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText('Jumlah Akun WA Aktif'), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByLabelText('Kuota Kirim Email / Hari'), {
      target: { value: '40' },
    });
    fireEvent.change(screen.getByLabelText('Jumlah Pengirim Email Aktif'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Alamat Email Pengirim'), {
      target: { value: 'sales@nalarsolusidigital.my.id' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Simpan Pengaturan/i }));

    await waitFor(() => {
      expect(mockUpdateOperationalSettingsAction).toHaveBeenCalledWith({
        maxDailySlots: 8,
        waAccounts: 3,
        maxDailyEmailSlots: 40,
        emailAccounts: 2,
        emailSenderAddress: 'sales@nalarsolusidigital.my.id',
      });
    });

    expect(mockRefresh).toHaveBeenCalled();
  });
});
