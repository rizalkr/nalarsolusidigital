'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Lead, Interaction, AuditLog, EmailEvent, EmailEventType } from '@/lib/admin/leads/types';
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUS_BADGES,
  VERIFICATION_STATUS_LABELS,
  INTERACTION_TYPE_LABELS,
  CHANNEL_UTAMA_LABELS,
  CHANNEL_UTAMA_BADGES,
  EMAIL_EVENT_LABELS,
  EMAIL_EVENT_BADGES,
} from '@/lib/admin/leads/constants';
import {
  buildLeadWhatsAppUrl,
  buildLeadMailtoUrl,
  getOperationalWindowStatus,
} from '@/lib/admin/leads/rules';
import { LeadActionModal, ActionModalConfig } from './LeadActionModal';
import {
  MapPin,
  ExternalLink,
  MessageCircle,
  AlertTriangle,
  Clock,
  History,
  Ban,
  ArrowLeft,
  Mail,
  Activity,
} from 'lucide-react';

interface LeadDetailViewProps {
  lead: Lead;
  interactions: Interaction[];
  auditLogs: AuditLog[];
  emailEvents?: EmailEvent[];
  todaySlotsUsed: number;
}

export function LeadDetailView({
  lead,
  interactions,
  auditLogs,
  emailEvents = [],
  todaySlotsUsed,
}: LeadDetailViewProps) {
  const [modalConfig, setModalConfig] = useState<ActionModalConfig | null>(null);

  const operationalStatus = getOperationalWindowStatus(new Date(), todaySlotsUsed);
  const waUrl = buildLeadWhatsAppUrl(lead.nomor_telepon);
  const mailUrl = buildLeadMailtoUrl(
    lead.email,
    lead.email_draft_subject,
    lead.email_draft_body
  );
  const ch = lead.channel_utama || 'whatsapp';
  const chBadge = CHANNEL_UTAMA_BADGES[ch];
  const defaultActionChannel = ch === 'email' ? 'email' : 'whatsapp';

  const statusBadge = LEAD_STATUS_BADGES[lead.status] || {
    bg: 'bg-gray-50',
    text: 'text-gray-700',
    border: 'border-gray-200',
  };

  const isDNC = lead.status === 'do_not_contact';
  const isTier4 = lead.tier === 4;
  const isVerifiedForSend =
    lead.verification_status === 'terverifikasi' ||
    lead.verification_status === 'parsial';

  const formatTs = (ts: string | null) =>
    ts
      ? new Date(ts).toLocaleString('id-ID', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : '—';

  return (
    <div className="space-y-6">
      {/* Back button and status header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/leads"
            className="p-2 border border-border rounded-lg text-text-secondary hover:text-brand-primary hover:bg-surface transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-brand-primary">
                {lead.nama_bisnis}
              </h1>
              <span
                className={`px-2 py-0.5 rounded text-xs font-semibold border ${chBadge.bg} ${chBadge.text} ${chBadge.border}`}
              >
                {CHANNEL_UTAMA_LABELS[ch]}
              </span>
              <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-800">
                Tier {lead.tier}
              </span>
              {typeof lead.skor === 'number' && (
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Skor {lead.skor}
                </span>
              )}
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}
              >
                {LEAD_STATUS_LABELS[lead.status]}
              </span>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              {lead.kota} · {lead.sektor} {lead.wilayah ? `· Wilayah: ${lead.wilayah}` : ''}
            </p>
          </div>
        </div>

        {/* External Quick Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors shadow-xs"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Buka Chat WA</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {mailUrl && (
            <a
              href={mailUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-sky-700 text-white text-xs font-semibold rounded-lg hover:bg-sky-800 transition-colors shadow-xs"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Kirim Email</span>
            </a>
          )}
          {lead.link_maps && (
            <a
              href={lead.link_maps}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-border text-xs font-semibold text-text-secondary hover:text-brand-primary rounded-lg transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Maps</span>
            </a>
          )}
        </div>
      </div>

      {/* Operational Warnings */}
      {lead.verification_status === 'parsial' && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs sm:text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <span>
            <strong>Peringatan Verifikasi Parsial:</strong> Kontak belum terverifikasi penuh.
            Pastikan catatan verifikasi sudah dicek sebelum mengirim penawaran.
          </span>
        </div>
      )}

      {isDNC && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs sm:text-sm flex items-start gap-2.5">
          <Ban className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
          <span>
            <strong>Prospek Diblokir (Do Not Contact):</strong> Sesuai aturan #3, seluruh aksi operasional
            untuk prospek ini telah dinonaktifkan permanen.
          </span>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Profile Card */}
          <div className="bg-white border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-brand-primary border-b border-border pb-3">
              Informasi Prospek
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-text-secondary block font-medium">Nomor Telepon / WA</span>
                <span className="font-semibold text-brand-primary text-sm mt-0.5 block">
                  {lead.nomor_telepon || '— (Lead khusus Email)'}
                </span>
                <span className="text-text-secondary/80 text-[11px]">
                  Tipe: {lead.tipe_kontak || '—'}
                </span>
              </div>

              <div>
                <span className="text-text-secondary block font-medium">Email B2B & Domain</span>
                <span className="font-semibold text-brand-primary text-sm mt-0.5 block">
                  {lead.email || '—'}
                </span>
                <span className="text-text-secondary/80 text-[11px]">
                  Domain: {lead.domain || '—'}
                  {lead.website ? ` · ${lead.website}` : ''}
                </span>
              </div>

              <div>
                <span className="text-text-secondary block font-medium">Status Verifikasi Kontak</span>
                <span className="font-semibold text-brand-primary mt-0.5 block">
                  {VERIFICATION_STATUS_LABELS[lead.verification_status]}
                </span>
                {lead.verification_source && (
                  <span className="text-text-secondary/80 text-[11px]">
                    Sumber: {lead.verification_source}
                  </span>
                )}
              </div>

              <div>
                <span className="text-text-secondary block font-medium">Website & GBP</span>
                <span className="font-medium text-brand-primary mt-0.5 block">
                  Web: {lead.status_web || '—'} · GBP: {lead.verified_gbp ? 'Terverifikasi' : '—'}
                </span>
                {lead.website && (
                  <a
                    href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand-accent-strong hover:underline text-[11px] inline-flex items-center gap-1 mt-0.5"
                  >
                    <span>{lead.website}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>

              {lead.layanan_pintu_masuk && (
                <div>
                  <span className="text-text-secondary block font-medium">Layanan Pintu Masuk</span>
                  <span className="text-brand-primary font-semibold">{lead.layanan_pintu_masuk}</span>
                </div>
              )}

              {lead.sumber_lead && (
                <div>
                  <span className="text-text-secondary block font-medium">Sumber Lead</span>
                  <span className="text-brand-primary font-medium">{lead.sumber_lead}</span>
                </div>
              )}

              {lead.batch_riset && (
                <div>
                  <span className="text-text-secondary block font-medium">Batch Riset</span>
                  <span className="text-brand-primary font-medium">{lead.batch_riset}</span>
                </div>
              )}

              {lead.bukti_url && (
                <div>
                  <span className="text-text-secondary block font-medium">URL Bukti / Celah</span>
                  <a
                    href={lead.bukti_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand-accent-strong hover:underline inline-flex items-center gap-1 break-all"
                  >
                    <span>{lead.bukti_url}</span>
                    <ExternalLink className="w-3 h-3 flex-shrink-0" />
                  </a>
                </div>
              )}
            </div>

            {lead.celah_terlihat && (
              <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-xl">
                <span className="text-xs font-bold text-sky-900 block mb-1">
                  Celah Terlihat:
                </span>
                <p className="text-xs sm:text-sm text-sky-950 leading-relaxed">
                  {lead.celah_terlihat}
                </p>
              </div>
            )}

            {lead.strategi_pitch && (
              <div className="p-3.5 bg-accent-surface border border-brand-accent/20 rounded-xl">
                <span className="text-xs font-bold text-brand-accent-strong block mb-1">
                  Strategi & Sudut Pandang Pitching:
                </span>
                <p className="text-xs sm:text-sm text-brand-primary leading-relaxed">
                  {lead.strategi_pitch}
                </p>
              </div>
            )}

            {(lead.email_draft_subject || lead.email_draft_body) && (
              <div className="p-3.5 bg-surface border border-border rounded-xl space-y-1.5 text-xs">
                <span className="font-bold text-brand-primary block">
                  Draf Email: {lead.email_draft_subject || '—'}
                </span>
                {lead.email_draft_body && (
                  <p className="text-text-secondary whitespace-pre-wrap leading-relaxed">
                    {lead.email_draft_body}
                  </p>
                )}
              </div>
            )}

            {lead.catatan && (
              <div className="p-3 bg-surface border border-border rounded-xl text-xs text-text-secondary">
                <strong className="text-brand-primary">Catatan:</strong> {lead.catatan}
              </div>
            )}
          </div>

          {/* Ringkasan Telemetri Email */}
          {(lead.email || emailEvents.length > 0) && (
            <div className="bg-white border border-border rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-sky-700" />
                  <h2 className="text-base font-bold text-brand-primary">
                    Ringkasan & Event Email (Brevo)
                  </h2>
                </div>
                {lead.status_email_terakhir && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                    {EMAIL_EVENT_LABELS[lead.status_email_terakhir as EmailEventType] ||
                      lead.status_email_terakhir}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-surface rounded-xl border border-border">
                  <span className="text-text-secondary block">Dikirim Terakhir</span>
                  <span className="font-semibold text-brand-primary mt-0.5 block">
                    {formatTs(lead.email_terakhir_dikirim_pada)}
                  </span>
                </div>
                <div className="p-3 bg-surface rounded-xl border border-border">
                  <span className="text-text-secondary block">Delivered</span>
                  <span className="font-semibold text-brand-primary mt-0.5 block">
                    {formatTs(lead.email_terakhir_delivered_pada)}
                  </span>
                </div>
                <div className="p-3 bg-surface rounded-xl border border-border">
                  <span className="text-text-secondary block">Opened / Klik</span>
                  <span className="font-semibold text-brand-primary mt-0.5 block">
                    {lead.jumlah_opened || 0}x open · {lead.jumlah_klik || 0}x klik
                  </span>
                  {lead.email_pertama_dibuka_pada && (
                    <span className="text-[11px] text-text-secondary block">
                      Awal: {formatTs(lead.email_pertama_dibuka_pada)}
                    </span>
                  )}
                </div>
                <div className="p-3 bg-surface rounded-xl border border-border">
                  <span className="text-text-secondary block">Follow-up / Balasan</span>
                  <span className="font-semibold text-brand-primary mt-0.5 block">
                    {lead.balasan_terakhir_pada
                      ? `Dibalas ${formatTs(lead.balasan_terakhir_pada)}`
                      : formatTs(lead.followup_email_berikutnya_pada)}
                  </span>
                </div>
              </div>

              {emailEvents.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                    Log Event Brevo ({emailEvents.length})
                  </h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {emailEvents.map((ev) => {
                      const evBadge = EMAIL_EVENT_BADGES[ev.event] || {
                        bg: 'bg-slate-50',
                        text: 'text-slate-700',
                        border: 'border-slate-200',
                      };
                      return (
                        <div
                          key={ev.id}
                          className="p-2.5 bg-surface border border-border rounded-lg text-xs flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${evBadge.bg} ${evBadge.text} ${evBadge.border}`}
                            >
                              {EMAIL_EVENT_LABELS[ev.event] || ev.event}
                            </span>
                            <span className="font-mono text-[11px] text-text-secondary truncate">
                              {ev.provider_message_id}
                            </span>
                            {ev.alasan && (
                              <span className="text-rose-700 truncate">{ev.alasan}</span>
                            )}
                          </div>
                          <span className="text-text-secondary whitespace-nowrap text-[11px]">
                            {formatTs(ev.terjadi_pada)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Timeline Interaksi */}
          <div className="bg-white border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-primary" />
                <h2 className="text-base font-bold text-brand-primary">
                  Timeline Interaksi ({interactions.length})
                </h2>
              </div>
              <button
                type="button"
                disabled={isDNC}
                onClick={() =>
                  setModalConfig({
                    lead,
                    targetStatus: lead.status,
                    interactionType: 'catatan',
                    defaultChannel: defaultActionChannel,
                    title: 'Tambah Catatan Interaksi',
                  })
                }
                className="text-xs font-semibold text-brand-accent-strong hover:underline disabled:opacity-40 cursor-pointer"
              >
                + Catat Interaksi
              </button>
            </div>

            <div className="space-y-3">
              {interactions.length === 0 ? (
                <p className="text-xs text-text-secondary py-6 text-center">
                  Belum ada catatan interaksi untuk prospek ini.
                </p>
              ) : (
                interactions.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 bg-surface border border-border rounded-xl text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-brand-primary">
                          {INTERACTION_TYPE_LABELS[item.jenis] || item.jenis}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-border text-[10px] font-semibold uppercase text-text-secondary">
                          {item.channel}
                        </span>
                      </div>
                      <span className="text-text-secondary">{formatTs(item.terjadi_pada)}</span>
                    </div>
                    {item.subjek_email && (
                      <p className="font-semibold text-brand-primary pt-0.5">
                        Subjek: {item.subjek_email}
                      </p>
                    )}
                    {item.provider_message_id && (
                      <p className="font-mono text-[11px] text-text-secondary">
                        MID: {item.provider_message_id}
                      </p>
                    )}
                    {item.isi && (
                      <p className="text-text-secondary leading-relaxed pt-1 whitespace-pre-wrap">
                        {item.isi}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Audit Logs */}
          <div className="bg-white border border-border rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <History className="w-4 h-4 text-brand-primary" />
              <h2 className="text-base font-bold text-brand-primary">Jejak Audit Status</h2>
            </div>

            <div className="space-y-2">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-text-secondary py-4 text-center">
                  Belum ada log audit.
                </p>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between text-xs py-2 border-b border-border/40 last:border-b-0"
                  >
                    <div>
                      <span className="font-semibold text-brand-primary font-mono">
                        {log.aksi}
                      </span>
                      {log.detail && (
                        <p className="text-text-secondary text-[11px] mt-0.5">
                          {log.detail}
                        </p>
                      )}
                    </div>
                    <span className="text-text-secondary text-[11px] whitespace-nowrap pl-3">
                      {new Date(log.created_at).toLocaleString('id-ID', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Contextual Action Panel */}
        <div className="space-y-6">
          <div className="bg-white border border-border rounded-2xl p-5 shadow-xs space-y-4 sticky top-20">
            <div className="border-b border-border pb-3">
              <h2 className="text-base font-bold text-brand-primary">
                Panel Aksi Operasional
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                Aksi disesuaikan dengan status saat ini ({LEAD_STATUS_LABELS[lead.status]}).
              </p>
            </div>

            {!operationalStatus.isInOperationalWindow && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                <Clock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  Saat ini di luar jam operasional kirim (09:00–15:00 WIB). Aksi tetap dapat dicatat untuk backdate.
                </span>
              </div>
            )}

            <div className="space-y-2.5">
              {lead.status === 'riset' && (
                <>
                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: isTier4 ? 'benchmark_only' : 'terverifikasi',
                        targetVerificationStatus: 'terverifikasi',
                        title: isTier4 ? 'Set Benchmark Only' : 'Tandai Kontak Terverifikasi',
                        defaultNote: 'Kontak aktif dan valid untuk penawaran',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors cursor-pointer text-center"
                  >
                    Tandai Terverifikasi
                  </button>
                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'hold',
                        targetVerificationStatus: 'hold',
                        title: 'Tandai Hold Verifikasi',
                        defaultNote: 'Butuh cek manual lebih lanjut',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-white border border-border text-xs font-semibold text-text-primary hover:bg-surface rounded-lg transition-colors cursor-pointer text-center"
                  >
                    Tandai Hold
                  </button>
                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'tidak_layak',
                        targetVerificationStatus: 'tidak_layak',
                        title: 'Tandai Tidak Layak',
                        isDestructive: true,
                        defaultNote: 'Kontak tidak aktif / tidak memenuhi syarat',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer text-center"
                  >
                    Tandai Tidak Layak
                  </button>
                </>
              )}

              {(lead.status === 'terverifikasi' || lead.status === 'hold') && (
                <>
                  {!isTier4 ? (
                    <button
                      type="button"
                      disabled={isDNC || !isVerifiedForSend}
                      onClick={() =>
                        setModalConfig({
                          lead,
                          targetStatus: 'siap_kirim',
                          title: 'Pindahkan ke Siap Kirim',
                          defaultNote: 'Siap masuk antrean outreach',
                        })
                      }
                      className="w-full py-2.5 px-4 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors disabled:opacity-40 cursor-pointer text-center"
                    >
                      Pindahkan ke Siap Kirim
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setModalConfig({
                          lead,
                          targetStatus: 'benchmark_only',
                          title: 'Set Benchmark Only (Tier 4)',
                        })
                      }
                      className="w-full py-2.5 px-4 bg-slate-700 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer text-center"
                    >
                      Set Benchmark Only
                    </button>
                  )}

                  {!isVerifiedForSend && (
                    <p className="text-[11px] text-rose-600">
                      Terkunci: Kontak belum terverifikasi (Aturan #4).
                    </p>
                  )}
                </>
              )}

              {lead.status === 'siap_kirim' && (
                <>
                  {waUrl && ch !== 'email' && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>1. Buka Chat WhatsApp</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {mailUrl && ch !== 'whatsapp' && (
                    <a
                      href={mailUrl}
                      className="w-full py-2.5 px-4 bg-sky-700 text-white text-xs font-semibold rounded-lg hover:bg-sky-800 transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>1. Buka Email</span>
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'terkirim',
                        interactionType: 'penawaran',
                        defaultChannel: defaultActionChannel,
                        defaultSubject: lead.email_draft_subject || undefined,
                        title: '2. Tandai Penawaran Terkirim',
                        defaultNote:
                          defaultActionChannel === 'email'
                            ? 'Penawaran pertama dikirim via Email B2B'
                            : 'Pesan penawaran pertama dikirim via WhatsApp',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors cursor-pointer text-center"
                  >
                    Tandai Terkirim
                  </button>
                </>
              )}

              {(lead.status === 'terkirim' || lead.status === 'followup_1') && (
                <>
                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() => {
                      const nextStatus = lead.status === 'terkirim' ? 'followup_1' : 'followup_2';
                      setModalConfig({
                        lead,
                        targetStatus: nextStatus,
                        interactionType: nextStatus,
                        defaultChannel: defaultActionChannel,
                        title: `Catat ${nextStatus === 'followup_1' ? 'Follow-up 1' : 'Follow-up 2'}`,
                        defaultNote: `Follow-up ${nextStatus === 'followup_1' ? 'pertama' : 'kedua'} via ${defaultActionChannel === 'email' ? 'Email' : 'WhatsApp'}`,
                      });
                    }}
                    className="w-full py-2.5 px-4 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors cursor-pointer text-center"
                  >
                    Catat {lead.status === 'terkirim' ? 'Follow-up 1' : 'Follow-up 2'}
                  </button>

                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'replied',
                        interactionType: 'balasan_masuk',
                        defaultChannel: defaultActionChannel,
                        title: 'Catat Balasan Masuk',
                        defaultNote: `Prospek memberikan balasan via ${defaultActionChannel === 'email' ? 'Email' : 'WhatsApp'}`,
                      })
                    }
                    className="w-full py-2.5 px-4 bg-white border border-border text-xs font-semibold text-brand-primary hover:bg-surface rounded-lg transition-colors cursor-pointer text-center"
                  >
                    Catat Balasan Masuk
                  </button>

                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'pause',
                        title: 'Pause Prospek',
                        defaultNote: 'Jeda sementara tindak lanjut',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-white border border-amber-200 text-xs font-semibold text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer text-center"
                  >
                    Pause
                  </button>
                </>
              )}

              {lead.status === 'followup_2' && (
                <div className="space-y-2">
                  <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900">
                    <strong>Aturan #1 Ditegakkan:</strong> Follow-up maksimal 2x. Setelah Follow-up 2 tanpa balasan, prospek di-pause sesuai aturan operasional.
                  </div>

                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'pause',
                        title: 'Pause Prospek (Sesuai Aturan #1)',
                        defaultNote: 'Follow-up maksimal 2x — prospek di-pause sesuai aturan.',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:bg-brand-primary/90 transition-colors cursor-pointer text-center"
                  >
                    Pause Prospek
                  </button>

                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'replied',
                        interactionType: 'balasan_masuk',
                        defaultChannel: defaultActionChannel,
                        title: 'Catat Balasan Masuk',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-white border border-border text-xs font-semibold text-brand-primary hover:bg-surface rounded-lg transition-colors cursor-pointer text-center"
                  >
                    Catat Balasan Masuk
                  </button>
                </div>
              )}

              {lead.status === 'pause' && (
                <div className="space-y-2">
                  <p className="text-xs text-text-secondary">
                    Follow-up maksimal 2x — prospek di-pause sesuai aturan.
                  </p>
                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'replied',
                        interactionType: 'balasan_masuk',
                        defaultChannel: defaultActionChannel,
                        title: 'Catat Balasan Masuk',
                      })
                    }
                    className="w-full py-2.5 px-4 bg-white border border-border text-xs font-semibold text-brand-primary hover:bg-surface rounded-lg transition-colors cursor-pointer text-center"
                  >
                    Catat Balasan Masuk
                  </button>
                </div>
              )}

              {!['closed', 'do_not_contact', 'benchmark_only'].includes(lead.status) && (
                <div className="pt-3 border-t border-border space-y-2">
                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'closed',
                        title: 'Tandai Deal Berhasil (Closed)',
                        defaultNote: 'Kesepakatan tercapai',
                      })
                    }
                    className="w-full py-2 px-3 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer text-center"
                  >
                    Tandai Closed (Deal)
                  </button>

                  <button
                    type="button"
                    disabled={isDNC}
                    onClick={() =>
                      setModalConfig({
                        lead,
                        targetStatus: 'do_not_contact',
                        title: 'Tandai Do Not Contact (Blokir)',
                        isDestructive: true,
                        defaultNote: 'Permintaan pemilik bisnis untuk tidak dihubungi',
                      })
                    }
                    className="w-full py-2 px-3 bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold rounded-lg hover:bg-rose-100 transition-colors cursor-pointer text-center"
                  >
                    Do Not Contact
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <LeadActionModal
        config={modalConfig}
        onClose={() => setModalConfig(null)}
        onSuccess={() => window.location.reload()}
      />
    </div>
  );
}
