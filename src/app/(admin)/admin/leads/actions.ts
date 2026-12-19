'use server';

import { revalidatePath } from 'next/cache';
import {
  transitionLeadWithAudit,
  importLeads,
  ingestBrevoEvents,
  updateOperationalSettings,
  type TransitionLeadOptions,
  type BrevoRawEventInput,
  type IngestBrevoEventsResult,
} from '@/lib/admin/leads/repository';
import { createClient } from '@/lib/admin/supabase/server';
import { SETTINGS_LIMITS } from '@/lib/admin/leads/constants';
import { normalizeLeadEmail } from '@/lib/admin/leads/rules';
import type { OperationalSettings } from '@/lib/admin/leads/types';

export interface ActionResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  warning?: string;
}

export async function updateLeadStatusAction(
  options: TransitionLeadOptions
): Promise<ActionResponse> {
  try {
    const result = await transitionLeadWithAudit({
      ...options,
      actorPrefix: '',
    });

    revalidatePath('/admin');
    revalidatePath('/admin/leads');
    revalidatePath(`/admin/leads/${options.leadId}`);
    revalidatePath('/admin/antrean');

    return { ok: true, data: result };
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Terjadi kesalahan saat memperbarui status prospek.';
    return { ok: false, error: msg };
  }
}

export async function commitImportCsvAction(
  rows: Array<Record<string, unknown>>,
  defaultBatchRiset?: string | null
): Promise<
  ActionResponse<{
    masuk: number;
    dilewati_duplikat: number;
    gagal: number;
    errors: Array<{ baris: number; pesan: string }>;
    rows?: unknown[];
  }>
> {
  try {
    const summary = await importLeads(rows, {
      defaultBatchRiset,
      actorPrefix: '',
    });

    revalidatePath('/admin');
    revalidatePath('/admin/leads');
    revalidatePath('/admin/antrean');

    return { ok: true, data: summary };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Gagal memproses import CSV.';
    return { ok: false, error: msg };
  }
}

export async function importBrevoEventsAction(
  events: BrevoRawEventInput[]
): Promise<ActionResponse<IngestBrevoEventsResult>> {
  try {
    const summary = await ingestBrevoEvents(events, {
      source: 'ui_csv_import',
      useServiceRole: true,
    });

    revalidatePath('/admin');
    revalidatePath('/admin/leads');
    revalidatePath('/admin/antrean');

    return { ok: true, data: summary };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Gagal mengimpor log event Brevo.';
    return { ok: false, error: msg };
  }
}

export async function updateOperationalSettingsAction(
  input: Partial<OperationalSettings>
): Promise<ActionResponse<OperationalSettings>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) {
      return {
        ok: false,
        error: 'Sesi admin tidak valid. Silakan login kembali.',
      };
    }

    const updates: Partial<OperationalSettings> = {};
    const intFields = [
      { key: 'maxDailySlots', label: 'Kuota Kirim WA / Hari', limits: SETTINGS_LIMITS.maxDailySlots },
      { key: 'waAccounts', label: 'Jumlah Akun WA Aktif', limits: SETTINGS_LIMITS.waAccounts },
      { key: 'maxDailyEmailSlots', label: 'Kuota Kirim Email / Hari', limits: SETTINGS_LIMITS.maxDailyEmailSlots },
      { key: 'emailAccounts', label: 'Jumlah Pengirim Email Aktif', limits: SETTINGS_LIMITS.emailAccounts },
    ] as const;

    for (const { key, label, limits } of intFields) {
      if (input[key] !== undefined) {
        const val = input[key];
        if (
          typeof val !== 'number' ||
          !Number.isInteger(val) ||
          val < limits.min ||
          val > limits.max
        ) {
          return {
            ok: false,
            error: `${label} harus berupa bilangan bulat antara ${limits.min} dan ${limits.max}.`,
          };
        }
        updates[key] = val;
      }
    }

    if (input.emailSenderAddress !== undefined) {
      const normalized = normalizeLeadEmail(input.emailSenderAddress);
      if (!normalized) {
        return {
          ok: false,
          error: 'Alamat email pengirim tidak valid.',
        };
      }
      updates.emailSenderAddress = normalized;
    }

    if (Object.keys(updates).length === 0) {
      return {
        ok: false,
        error: 'Tidak ada pengaturan valid yang diubah.',
      };
    }

    const updated = await updateOperationalSettings(updates, false);

    revalidatePath('/admin');
    revalidatePath('/admin/antrean');

    return { ok: true, data: updated };
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Gagal menyimpan pengaturan kuota.';
    return { ok: false, error: msg };
  }
}
