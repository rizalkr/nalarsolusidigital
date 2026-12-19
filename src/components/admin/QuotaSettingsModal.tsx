'use client';

import React, { useState } from 'react';
import { OperationalSettings } from '@/lib/admin/leads/types';
import { SETTINGS_LIMITS } from '@/lib/admin/leads/constants';
import { updateOperationalSettingsAction } from '@/app/(admin)/admin/leads/actions';
import { X, Settings, AlertTriangle, Loader2 } from 'lucide-react';

interface QuotaSettingsModalProps {
  initialSettings: OperationalSettings;
  onClose: () => void;
  onSaved: () => void;
}

export function QuotaSettingsModal({
  initialSettings,
  onClose,
  onSaved,
}: QuotaSettingsModalProps) {
  const [maxDailySlots, setMaxDailySlots] = useState<string>(
    String(initialSettings.maxDailySlots)
  );
  const [waAccounts, setWaAccounts] = useState<string>(
    String(initialSettings.waAccounts)
  );
  const [maxDailyEmailSlots, setMaxDailyEmailSlots] = useState<string>(
    String(initialSettings.maxDailyEmailSlots)
  );
  const [emailAccounts, setEmailAccounts] = useState<string>(
    String(initialSettings.emailAccounts)
  );
  const [emailSenderAddress, setEmailSenderAddress] = useState<string>(
    initialSettings.emailSenderAddress
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedMaxWa = Number(maxDailySlots);
    const parsedWaAcc = Number(waAccounts);
    const parsedMaxEmail = Number(maxDailyEmailSlots);
    const parsedEmailAcc = Number(emailAccounts);
    const cleanedSender = emailSenderAddress.trim().toLowerCase();

    if (
      !Number.isInteger(parsedMaxWa) ||
      parsedMaxWa < SETTINGS_LIMITS.maxDailySlots.min ||
      parsedMaxWa > SETTINGS_LIMITS.maxDailySlots.max
    ) {
      setError(
        `Kuota Kirim WA / Hari harus antara ${SETTINGS_LIMITS.maxDailySlots.min} dan ${SETTINGS_LIMITS.maxDailySlots.max}.`
      );
      return;
    }

    if (
      !Number.isInteger(parsedWaAcc) ||
      parsedWaAcc < SETTINGS_LIMITS.waAccounts.min ||
      parsedWaAcc > SETTINGS_LIMITS.waAccounts.max
    ) {
      setError(
        `Jumlah Akun WA Aktif harus antara ${SETTINGS_LIMITS.waAccounts.min} dan ${SETTINGS_LIMITS.waAccounts.max}.`
      );
      return;
    }

    if (
      !Number.isInteger(parsedMaxEmail) ||
      parsedMaxEmail < SETTINGS_LIMITS.maxDailyEmailSlots.min ||
      parsedMaxEmail > SETTINGS_LIMITS.maxDailyEmailSlots.max
    ) {
      setError(
        `Kuota Kirim Email / Hari harus antara ${SETTINGS_LIMITS.maxDailyEmailSlots.min} dan ${SETTINGS_LIMITS.maxDailyEmailSlots.max}.`
      );
      return;
    }

    if (
      !Number.isInteger(parsedEmailAcc) ||
      parsedEmailAcc < SETTINGS_LIMITS.emailAccounts.min ||
      parsedEmailAcc > SETTINGS_LIMITS.emailAccounts.max
    ) {
      setError(
        `Jumlah Pengirim Email Aktif harus antara ${SETTINGS_LIMITS.emailAccounts.min} dan ${SETTINGS_LIMITS.emailAccounts.max}.`
      );
      return;
    }

    if (!cleanedSender || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedSender)) {
      setError('Alamat email pengirim tidak valid.');
      return;
    }

    setIsSubmitting(true);
    const res = await updateOperationalSettingsAction({
      maxDailySlots: parsedMaxWa,
      waAccounts: parsedWaAcc,
      maxDailyEmailSlots: parsedMaxEmail,
      emailAccounts: parsedEmailAcc,
      emailSenderAddress: cleanedSender,
    });
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Gagal menyimpan pengaturan kuota.');
      return;
    }

    onSaved();
    onClose();
  };

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-primary/60 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quota-modal-title"
        className="relative w-full max-w-lg bg-white rounded-2xl border border-border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between p-5 border-b border-border bg-surface/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-accent-surface text-brand-accent-strong">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 id="quota-modal-title" className="text-lg font-bold text-brand-primary">
                Atur Kuota Operasional
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Perubahan berlaku langsung dan tercatat ke audit log.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal pengaturan kuota"
            className="p-1.5 text-text-secondary hover:text-brand-primary rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs sm:text-sm flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="quota-max-wa"
                className="block text-xs font-semibold text-brand-primary mb-1"
              >
                Kuota Kirim WA / Hari
              </label>
              <input
                id="quota-max-wa"
                type="number"
                min={SETTINGS_LIMITS.maxDailySlots.min}
                max={SETTINGS_LIMITS.maxDailySlots.max}
                value={maxDailySlots}
                onChange={(e) => setMaxDailySlots(e.target.value)}
                required
                className="w-full bg-white border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus-visible:outline-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
              <span className="text-[11px] text-text-secondary mt-0.5 block">
                Rentang: {SETTINGS_LIMITS.maxDailySlots.min}–{SETTINGS_LIMITS.maxDailySlots.max}
              </span>
            </div>

            <div>
              <label
                htmlFor="quota-wa-accounts"
                className="block text-xs font-semibold text-brand-primary mb-1"
              >
                Jumlah Akun WA Aktif
              </label>
              <input
                id="quota-wa-accounts"
                type="number"
                min={SETTINGS_LIMITS.waAccounts.min}
                max={SETTINGS_LIMITS.waAccounts.max}
                value={waAccounts}
                onChange={(e) => setWaAccounts(e.target.value)}
                required
                className="w-full bg-white border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus-visible:outline-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
              <span className="text-[11px] text-text-secondary mt-0.5 block">
                Rentang: {SETTINGS_LIMITS.waAccounts.min}–{SETTINGS_LIMITS.waAccounts.max}
              </span>
            </div>

            <div>
              <label
                htmlFor="quota-max-email"
                className="block text-xs font-semibold text-brand-primary mb-1"
              >
                Kuota Kirim Email / Hari
              </label>
              <input
                id="quota-max-email"
                type="number"
                min={SETTINGS_LIMITS.maxDailyEmailSlots.min}
                max={SETTINGS_LIMITS.maxDailyEmailSlots.max}
                value={maxDailyEmailSlots}
                onChange={(e) => setMaxDailyEmailSlots(e.target.value)}
                required
                className="w-full bg-white border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus-visible:outline-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
              <span className="text-[11px] text-text-secondary mt-0.5 block">
                Rentang: {SETTINGS_LIMITS.maxDailyEmailSlots.min}–{SETTINGS_LIMITS.maxDailyEmailSlots.max}
              </span>
            </div>

            <div>
              <label
                htmlFor="quota-email-accounts"
                className="block text-xs font-semibold text-brand-primary mb-1"
              >
                Jumlah Pengirim Email Aktif
              </label>
              <input
                id="quota-email-accounts"
                type="number"
                min={SETTINGS_LIMITS.emailAccounts.min}
                max={SETTINGS_LIMITS.emailAccounts.max}
                value={emailAccounts}
                onChange={(e) => setEmailAccounts(e.target.value)}
                required
                className="w-full bg-white border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus-visible:outline-brand-accent focus:ring-1 focus:ring-brand-accent"
              />
              <span className="text-[11px] text-text-secondary mt-0.5 block">
                Rentang: {SETTINGS_LIMITS.emailAccounts.min}–{SETTINGS_LIMITS.emailAccounts.max}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="quota-email-sender"
              className="block text-xs font-semibold text-brand-primary mb-1"
            >
              Alamat Email Pengirim
            </label>
            <input
              id="quota-email-sender"
              type="email"
              value={emailSenderAddress}
              onChange={(e) => setEmailSenderAddress(e.target.value)}
              placeholder="info@nalarsolusidigital.my.id"
              required
              className="w-full bg-white border border-border rounded-lg px-3 py-2 text-sm font-mono text-text-primary focus-visible:outline-brand-accent focus:ring-1 focus:ring-brand-accent"
            />
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-semibold text-text-secondary hover:text-brand-primary bg-surface hover:bg-border/60 border border-border rounded-lg transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-brand-primary hover:bg-brand-primary/90 rounded-lg transition-colors cursor-pointer"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
