import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import LeadsPage from './page';
import { Lead } from '@/lib/admin/leads/types';

const { mockLeadWithWa, mockLeadEmailOnly } = vi.hoisted(() => {
  const base: Omit<
    Lead,
    | 'id'
    | 'nama_bisnis'
    | 'nomor_telepon'
    | 'nomor_telepon_normalized'
    | 'link_wa'
    | 'email'
    | 'email_normalized'
    | 'channel_utama'
  > = {
    tier: 1,
    sub_kelompok: '1A',
    sektor: 'Kontraktor Bangunan',
    kota: 'Surakarta',
    wilayah: 'Solo Raya',
    tipe_usaha: 'Jasa Konstruksi',
    verified_gbp: true,
    jumlah_ulasan: 25,
    rating: 4.8,
    jumlah_foto: 12,
    tipe_kontak: 'WhatsApp (Seluler)',
    website: null,
    domain: null,
    layanan_pintu_masuk: null,
    celah_terlihat: null,
    bukti_url: null,
    skor: null,
    sumber_lead: null,
    email_draft_subject: null,
    email_draft_body: null,
    status_web: 'Belum ada web',
    url_medsos: 'https://instagram.com/bangunjayasolusi',
    strategi_pitch: 'Tawarkan paket landing page portofolio proyek tender',
    alamat: 'Jl. Slamet Riyadi No. 100, Surakarta',
    link_maps: 'https://maps.google.com/?q=BangunJaya',
    status: 'terverifikasi',
    verification_status: 'terverifikasi',
    verification_source: 'Kop surat tender & cek live WA',
    batch_riset: '2026-11-01',
    catatan: 'Kontak aktif via PIC Pak Budi',
    email_terakhir_dikirim_pada: null,
    email_terakhir_delivered_pada: null,
    email_pertama_dibuka_pada: null,
    email_terakhir_dibuka_pada: null,
    jumlah_opened: 0,
    jumlah_klik: 0,
    status_email_terakhir: null,
    followup_email_berikutnya_pada: null,
    balasan_terakhir_pada: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const leadWa: Lead = {
    ...base,
    id: 'lead-test-123',
    nama_bisnis: 'PT Bangun Jaya Solusi',
    nomor_telepon: '+62 812-3456-7890',
    nomor_telepon_normalized: '6281234567890',
    link_wa: 'https://wa.me/6281234567890',
    email: null,
    email_normalized: null,
    channel_utama: 'whatsapp',
  };

  const leadEmail: Lead = {
    ...base,
    id: 'lead-email-456',
    nama_bisnis: 'PT Solusi Inti Bersama',
    nomor_telepon: null,
    nomor_telepon_normalized: null,
    link_wa: null,
    email: 'cs@solusibersama.co.id',
    email_normalized: 'cs@solusibersama.co.id',
    website: 'https://solusibersama.co.id/',
    domain: 'solusibersama.co.id',
    channel_utama: 'email',
    skor: 94,
    status: 'terkirim',
    status_email_terakhir: 'delivered',
  };

  return { mockLeadWithWa: leadWa, mockLeadEmailOnly: leadEmail };
});

vi.mock('@/lib/admin/leads/repository', () => ({
  listLeads: vi.fn().mockResolvedValue({
    leads: [mockLeadWithWa, mockLeadEmailOnly],
    total: 2,
    page: 1,
    limit: 25,
    totalPages: 1,
  }),
  listDistinctBatches: vi.fn().mockResolvedValue(['email-b2b-batch-15-2026-12-18']),
}));

describe('LeadsPage (/admin/leads)', () => {
  it('renders both WA and email-only leads safely without runtime errors', async () => {
    const pageJsx = await LeadsPage({
      searchParams: Promise.resolve({}),
    });

    render(pageJsx);

    expect(screen.getByText('PT Bangun Jaya Solusi')).toBeInTheDocument();
    expect(screen.getByText('+62 812-3456-7890')).toBeInTheDocument();

    expect(screen.getByText('PT Solusi Inti Bersama')).toBeInTheDocument();
    expect(screen.getByText('cs@solusibersama.co.id')).toBeInTheDocument();

    const waLink = screen.getByRole('link', { name: /wa/i });
    expect(waLink).toBeInTheDocument();
    expect(waLink).toHaveAttribute('href', 'https://wa.me/6281234567890');
    expect(waLink).toHaveAttribute('target', '_blank');
    expect(waLink).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
