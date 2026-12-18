import {
  LeadStatus,
  VerificationStatus,
  ChannelUtama,
} from './types';
import {
  normalizeLeadPhone,
  normalizeLeadEmail,
  extractDomain,
  deriveTierFromScore,
} from './rules';

export class LeadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LeadValidationError';
  }
}

export interface ParsedLeadRow {
  tier: 1 | 2 | 3 | 4;
  sub_kelompok: string | null;
  sektor: string;
  kota: string;
  wilayah: string;
  nama_bisnis: string;
  tipe_usaha: string | null;
  verified_gbp: boolean | null;
  jumlah_ulasan: number | null;
  rating: number | null;
  jumlah_foto: number | null;
  nomor_telepon: string | null;
  nomor_telepon_normalized: string | null;
  tipe_kontak: string | null;
  link_wa: string | null;
  website: string | null;
  domain: string | null;
  email: string | null;
  email_normalized: string | null;
  channel_utama: ChannelUtama;
  layanan_pintu_masuk: string | null;
  celah_terlihat: string | null;
  bukti_url: string | null;
  skor: number | null;
  sumber_lead: string | null;
  email_draft_subject: string | null;
  email_draft_body: string | null;
  status_web: string | null;
  url_medsos: string | null;
  strategi_pitch: string | null;
  alamat: string | null;
  link_maps: string | null;
  status: LeadStatus;
  status_diminta: string | null;
  status_diterapkan: LeadStatus;
  verification_status: VerificationStatus;
  verification_source: string | null;
  batch_riset: string | null;
  catatan: string | null;
  initial_interaction_date?: string | null;
  initial_interaction_note?: string | null;
}

export interface ImportRowReport {
  baris: number;
  nama_bisnis: string;
  nomor_telepon: string | null;
  email?: string | null;
  channel_utama?: ChannelUtama;
  status_diminta: string | null;
  status_diterapkan: LeadStatus;
  status_verifikasi: VerificationStatus;
  hasil: 'masuk' | 'dilewati_duplikat' | 'gagal';
  pesan?: string;
}

export interface ImportSummary {
  total_processed: number;
  masuk: number;
  dilewati_duplikat: number;
  gagal: number;
  errors: Array<{ baris: number; pesan: string }>;
  leads: ParsedLeadRow[];
  rows: ImportRowReport[];
}

/**
 * Normalizes business name for composite deduplication.
 */
export function normalizeBusinessName(name: string): string {
  return (name || '').trim().toLowerCase();
}

/**
 * Generates composite deduplication key: phone + normalized business name.
 */
export function makeCompositeDedupKey(phoneNormalized: string, businessName: string): string {
  return `${phoneNormalized}:::${normalizeBusinessName(businessName)}`;
}

/**
 * Generates secondary email deduplication key: domain + normalized business name.
 */
export function makeDomainNameDedupKey(domain: string, businessName: string): string {
  return `${domain.trim().toLowerCase()}:::${normalizeBusinessName(businessName)}`;
}

/**
 * Defensive string coercion for input parsing.
 * Accepts numbers and booleans and converts to trimmed string.
 * Rejects objects/arrays and throws LeadValidationError.
 */
export function coerceString(val: unknown, fieldName: string): string {
  if (val === null || val === undefined) {
    return '';
  }
  if (typeof val === 'object') {
    const receivedType = Array.isArray(val) ? 'array' : 'object';
    throw new LeadValidationError(
      `Field "${fieldName}" bernilai tipe ${receivedType} yang tidak valid. Diterapkan: teks, angka, atau boolean.`
    );
  }
  return String(val).trim();
}

/**
 * Normalizes boolean strings or values from spreadsheets and JSON.
 */
export function parseBoolean(val: unknown, fieldName: string = 'boolean'): boolean | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') {
    if (val === 1) return true;
    if (val === 0) return false;
  }
  if (typeof val === 'object') {
    const receivedType = Array.isArray(val) ? 'array' : 'object';
    throw new LeadValidationError(
      `Field "${fieldName}" bertipe ${receivedType} yang tidak valid. Diterapkan: boolean, teks ("ya"/"tidak"), atau angka (1/0).`
    );
  }
  const str = String(val).trim().toLowerCase();
  if (['ya', 'yes', 'true', '1', 'v', 'verified'].includes(str)) return true;
  if (['tidak', 'no', 'false', '0', 'unverified'].includes(str)) return false;
  return null;
}

/**
 * Normalizes number strings or values from spreadsheets and JSON.
 */
export function parseNumber(val: unknown, fieldName: string = 'number'): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isNaN(val) ? null : val;
  if (typeof val === 'object') {
    const receivedType = Array.isArray(val) ? 'array' : 'object';
    throw new LeadValidationError(
      `Field "${fieldName}" bertipe ${receivedType} yang tidak valid. Diterapkan: angka atau teks angka.`
    );
  }
  const str = String(val).replace(/,/g, '.').replace(/[^\d.-]/g, '').trim();
  if (!str) return null;
  const num = Number(str);
  return isNaN(num) ? null : num;
}

/**
 * Splits combined Sektor & Kota (e.g. "Kontraktor Bangunan - Surakarta")
 */
export function splitSektorAndKota(input: string): { sektor: string; kota: string } {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    return { sektor: 'Lainnya', kota: 'Tidak Diketahui' };
  }

  if (trimmed.includes(' - ')) {
    const parts = trimmed.split(' - ');
    return {
      sektor: parts[0].trim() || 'Lainnya',
      kota: parts.slice(1).join(' - ').trim() || 'Solo Raya',
    };
  }

  if (trimmed.includes(' / ')) {
    const parts = trimmed.split(' / ');
    return {
      sektor: parts[0].trim() || 'Lainnya',
      kota: parts.slice(1).join(' / ').trim() || 'Solo Raya',
    };
  }

  return {
    sektor: trimmed,
    kota: 'Solo Raya',
  };
}

export const ALLOWED_IMPORT_INITIAL_STATUSES: LeadStatus[] = [
  'riset',
  'terverifikasi',
  'siap_kirim',
  'hold',
  'tidak_layak',
  'do_not_contact',
  'benchmark_only',
];

export const FORBIDDEN_DIRECT_OUTREACH_STATUSES: LeadStatus[] = [
  'terkirim',
  'followup_1',
  'followup_2',
  'replied',
  'pause',
  'closed',
];

/**
 * Determines and validates status & verification_status.
 * Enforces domain rules and explicitly distinguishes requested vs applied status.
 */
export function resolveLeadStatuses(params: {
  rawStatus: string;
  statusSourceKey: string;
  tier: number;
  explicitVerificationStatus?: string;
  isRisetFormat?: boolean;
}): {
  status: LeadStatus;
  status_diminta: string | null;
  status_diterapkan: LeadStatus;
  verification_status: VerificationStatus;
} {
  const { rawStatus, statusSourceKey, tier, explicitVerificationStatus, isRisetFormat } = params;
  const trimmed = (rawStatus || '').trim();
  const normalized = trimmed.toLowerCase().replace(/[\s-]+/g, '_');

  let verificationStatus: VerificationStatus | undefined;
  if (explicitVerificationStatus) {
    const normVer = explicitVerificationStatus.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (['belum', 'terverifikasi', 'parsial', 'hold', 'tidak_layak'].includes(normVer)) {
      verificationStatus = normVer as VerificationStatus;
    }
  }

  if (!trimmed) {
    if (tier === 4) {
      return {
        status: 'benchmark_only',
        status_diminta: null,
        status_diterapkan: 'benchmark_only',
        verification_status: verificationStatus || 'terverifikasi',
      };
    }
    return {
      status: 'riset',
      status_diminta: null,
      status_diterapkan: 'riset',
      verification_status: verificationStatus || 'belum',
    };
  }

  const isDirectStatusField =
    statusSourceKey.toLowerCase() === 'status' || statusSourceKey.toLowerCase() === 'status_wa';

  if (
    FORBIDDEN_DIRECT_OUTREACH_STATUSES.includes(normalized as LeadStatus) ||
    normalized.startsWith('terkirim') ||
    normalized.startsWith('followup') ||
    normalized.startsWith('follow_up') ||
    normalized === 'replied' ||
    normalized === 'pause' ||
    normalized === 'closed'
  ) {
    if (
      statusSourceKey.toLowerCase().includes('status wa') &&
      (trimmed.toUpperCase().includes('TERKIRIM') ||
        trimmed.toUpperCase().includes('SUDAH KIRIM') ||
        trimmed.toUpperCase().includes('PENAWARAN'))
    ) {
      return {
        status: 'terkirim',
        status_diminta: trimmed,
        status_diterapkan: 'terkirim',
        verification_status: verificationStatus || 'terverifikasi',
      };
    }

    if (isDirectStatusField) {
      throw new LeadValidationError(
        `Status outreach "${trimmed}" tidak boleh di-set langsung via field status. Status outreach hanya boleh dicapai melalui pencatatan interaksi.`
      );
    }
  }

  let targetStatus: LeadStatus | null = null;

  if (normalized === 'do_not_contact' || normalized === 'dnc' || normalized.includes('do_not_contact')) {
    targetStatus = 'do_not_contact';
  } else if (normalized === 'benchmark_only' || normalized === 'benchmark') {
    targetStatus = 'benchmark_only';
  } else if (normalized === 'siap_kirim') {
    targetStatus = 'siap_kirim';
  } else if (normalized === 'terverifikasi' || normalized === 'cadangan') {
    if (isRisetFormat && statusSourceKey.toLowerCase().includes('riset')) {
      targetStatus = 'siap_kirim';
    } else {
      targetStatus = 'terverifikasi';
    }
  } else if (normalized === 'hold' || normalized.includes('hold') || normalized.includes('belum_pasti')) {
    targetStatus = 'hold';
  } else if (normalized === 'tidak_layak' || normalized.includes('tidak_layak')) {
    targetStatus = 'tidak_layak';
  } else if (normalized === 'riset') {
    targetStatus = 'riset';
  }

  if (!targetStatus) {
    throw new LeadValidationError(
      `Status "${trimmed}" tidak valid. Status awal yang diizinkan: riset, terverifikasi, siap_kirim, hold, tidak_layak, do_not_contact, benchmark_only.`
    );
  }

  if (tier === 4) {
    if (
      targetStatus !== 'benchmark_only' &&
      targetStatus !== 'tidak_layak' &&
      targetStatus !== 'hold' &&
      targetStatus !== 'riset'
    ) {
      throw new LeadValidationError(
        `Prospek Tier 4 adalah benchmark-only dan tidak boleh berstatus "${targetStatus}".`
      );
    }
  } else if (targetStatus === 'benchmark_only') {
    throw new LeadValidationError('Status benchmark_only hanya untuk prospek Tier 4.');
  }

  if (targetStatus === 'siap_kirim') {
    if (
      verificationStatus &&
      (verificationStatus === 'belum' ||
        verificationStatus === 'tidak_layak' ||
        verificationStatus === 'hold')
    ) {
      throw new LeadValidationError(
        `Kontak belum terverifikasi tidak bisa siap kirim (verification_status saat ini: "${verificationStatus}").`
      );
    }
    verificationStatus = verificationStatus || 'terverifikasi';
  }

  if (!verificationStatus) {
    if (targetStatus === 'terverifikasi' || targetStatus === 'benchmark_only') {
      verificationStatus = 'terverifikasi';
    } else if (targetStatus === 'hold') {
      verificationStatus = 'hold';
    } else if (targetStatus === 'tidak_layak' || targetStatus === 'do_not_contact') {
      verificationStatus = 'tidak_layak';
    } else {
      verificationStatus = 'belum';
    }
  }

  return {
    status: targetStatus,
    status_diminta: trimmed,
    status_diterapkan: targetStatus,
    verification_status: verificationStatus,
  };
}

/**
 * Backward compatibility wrapper for determineLeadStatuses.
 */
export function determineLeadStatuses(
  rawStatus: string,
  tier: number,
  isRisetFormat: boolean = false
): {
  status: LeadStatus;
  verification_status: VerificationStatus;
} {
  try {
    const res = resolveLeadStatuses({
      rawStatus,
      statusSourceKey: isRisetFormat ? 'Status Riset' : 'Status WA',
      tier,
      isRisetFormat,
    });
    return {
      status: res.status,
      verification_status: res.verification_status,
    };
  } catch {
    if (tier === 4) {
      return { status: 'benchmark_only', verification_status: 'terverifikasi' };
    }
    return { status: 'riset', verification_status: 'belum' };
  }
}

function resolveChannelUtama(
  rawChannel: string,
  hasPhone: boolean,
  hasEmail: boolean
): ChannelUtama {
  const norm = rawChannel.trim().toLowerCase();
  if (norm === 'whatsapp' || norm === 'email' || norm === 'keduanya') {
    return norm;
  }
  if (hasPhone && hasEmail) return 'keduanya';
  if (hasEmail) return 'email';
  return 'whatsapp';
}

/**
 * Maps a single row of arbitrary key-value pairs to ParsedLeadRow.
 * Supports WhatsApp-only, Email-only, and Dual-channel leads.
 */
export function mapRawRowToLead(
  row: Record<string, unknown>,
  options: {
    defaultBatchRiset?: string | null;
  } = {}
): { lead: ParsedLeadRow | null; error?: string } {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return {
      lead: null,
      error: `Data baris tidak valid: diharapkan object tapi menerima ${Array.isArray(row) ? 'array' : typeof row}`,
    };
  }

  const getVal = (aliases: string[]): { value: string; key: string } => {
    for (const key of Object.keys(row)) {
      const cleanKey = key.trim().toLowerCase();
      for (const alias of aliases) {
        if (cleanKey === alias.toLowerCase()) {
          const coerced = coerceString(row[key], key);
          return { value: coerced, key };
        }
      }
    }
    for (const key of Object.keys(row)) {
      const cleanKey = key.trim().toLowerCase();
      for (const alias of aliases) {
        const cleanAlias = alias.toLowerCase();
        if (cleanKey.includes(cleanAlias)) {
          if (
            (cleanAlias === 'sektor' || cleanAlias === 'kota') &&
            (cleanKey.includes('&') || cleanKey.includes('dan'))
          ) {
            continue;
          }
          const coerced = coerceString(row[key], key);
          return { value: coerced, key };
        }
      }
    }
    return { value: '', key: '' };
  };

  try {
    const rawNamaEntry = getVal([
      'Nama Bisnis',
      'Nama Usaha',
      'Business Name',
      'Perusahaan',
      'Nama',
      'nama_bisnis',
      'perusahaan',
    ]);
    const rawNama = rawNamaEntry.value;
    if (!rawNama) {
      return {
        lead: null,
        error: 'Field "Nama Bisnis" wajib diisi (tidak boleh kosong atau null).',
      };
    }

    const rawPhone = getVal([
      'Nomor Telepon',
      'No Telepon',
      'No Telp',
      'Telepon',
      'Phone',
      'WhatsApp',
      'nomor_telepon',
    ]).value;
    const rawEmail = getVal([
      'Email',
      'Email Tujuan',
      'email_tujuan',
      'email',
    ]).value;

    const normalizedPhone = rawPhone ? normalizeLeadPhone(rawPhone) : '';
    const hasValidPhone = Boolean(normalizedPhone && normalizedPhone.length >= 8);
    if (rawPhone && !hasValidPhone) {
      return { lead: null, error: `Nomor telepon tidak valid: "${rawPhone}"` };
    }

    const normalizedEmail = rawEmail ? normalizeLeadEmail(rawEmail) : null;
    if (rawEmail && !normalizedEmail) {
      return { lead: null, error: `Alamat email tidak valid: "${rawEmail}"` };
    }

    if (!hasValidPhone && !normalizedEmail) {
      return {
        lead: null,
        error: 'Field "Nomor Telepon" atau "Email" wajib diisi (minimal salah satu harus ada).',
      };
    }

    // Parse score & tier
    const rawSkor = parseNumber(getVal(['skor', 'Skor', 'score']).value, 'Skor');
    const clampedSkor =
      rawSkor !== null ? Math.max(0, Math.min(100, Math.round(rawSkor))) : null;

    const rawTier = parseNumber(getVal(['Tier', 'tier']).value, 'Tier');
    const tier: 1 | 2 | 3 | 4 =
      rawTier === 1 || rawTier === 2 || rawTier === 3 || rawTier === 4
        ? rawTier
        : clampedSkor !== null
        ? deriveTierFromScore(clampedSkor)
        : 2;

    // Sektor, Kota, Wilayah
    const rawSektor = getVal(['Sektor', 'sektor']).value;
    const rawKota = getVal(['Kota', 'City', 'kota', 'kota_provinsi', 'Kota/provinsi']).value;
    const rawSektorKota = getVal(['Sektor & Kota', 'Sektor dan Kota']).value;

    let sektor = rawSektor;
    let kota = rawKota;

    if (!sektor && !kota && rawSektorKota) {
      const split = splitSektorAndKota(rawSektorKota);
      sektor = split.sektor;
      kota = split.kota;
    } else if (!sektor) {
      sektor = 'Umum';
    }
    if (!kota) {
      kota = 'Solo Raya';
    }

    const rawWilayah = getVal(['Wilayah', 'Region', 'wilayah']).value;
    const wilayah =
      rawWilayah ||
      (kota.toLowerCase().includes('solo') ||
      kota.toLowerCase().includes('surakarta') ||
      kota.toLowerCase().includes('klaten')
        ? 'Solo Raya'
        : kota);

    // Website & Domain
    const rawWebsite = getVal(['website', 'Website', 'url_website', 'Situs']).value || null;
    const rawDomain = getVal(['domain', 'Domain']).value || null;
    const domain = rawDomain
      ? rawDomain.trim().toLowerCase().replace(/^www\./, '')
      : extractDomain(rawWebsite, normalizedEmail);

    // Email B2B specific fields
    const layananPintuMasuk =
      getVal(['layanan_pintu_masuk', 'Layanan pintu masuk', 'Layanan']).value || null;
    const celahTerlihat =
      getVal(['celah_terlihat', 'Celah terlihat']).value || null;
    const buktiUrl =
      getVal(['bukti_url', 'celah_url', 'URL celah', 'sumber_email_url', 'bukti_aktif_url']).value ||
      null;
    const sumberLead =
      getVal(['sumber_lead', 'sumber_riset', 'Sumber Lead']).value || null;
    const emailDraftSubject =
      getVal(['email_draft_subject', 'subjek_email', 'Subjek']).value || null;
    const emailDraftBody =
      getVal(['email_draft_body', 'draf_email', 'Draf email']).value || null;

    // Channel utama
    const rawChannel = getVal(['channel_utama', 'Channel', 'channel']).value;
    const channelUtama = resolveChannelUtama(
      rawChannel,
      hasValidPhone,
      Boolean(normalizedEmail)
    );

    // Status & Verification Status
    const statusEntry = getVal(['status', 'Status', 'Status WA', 'Status Riset']);
    const verificationStatusEntry = getVal(['verification_status', 'Status Verifikasi']);
    const isRisetFormat = Boolean(
      rawWilayah || getVal(['Batch Riset', 'Batch', 'batch_riset']).value
    );

    const { status, status_diminta, status_diterapkan, verification_status } =
      resolveLeadStatuses({
        rawStatus: statusEntry.value,
        statusSourceKey: statusEntry.key || 'status',
        tier,
        explicitVerificationStatus: verificationStatusEntry.value,
        isRisetFormat,
      });

    const verificationSource =
      getVal([
        'Sumber Verifikasi',
        'Verification Source',
        'Sumber',
        'verification_source',
        'sumber_email_url',
      ]).value || null;
    const batchRiset =
      getVal(['Batch Riset', 'Batch', 'batch_riset']).value ||
      options.defaultBatchRiset ||
      null;

    const rawTglPenawaran = getVal([
      'Tanggal/Waktu Penawaran',
      'Tanggal Penawaran',
      'Tgl Kirim',
    ]).value;
    const rawCatatan = getVal([
      'Detail Penawaran & Catatan',
      'Catatan',
      'Notes',
      'catatan',
    ]).value;

    const rawPitch = getVal([
      'Strategi & Sudut Pandang Pitching',
      'Strategi Pitching',
      'Pitch',
      'strategi_pitch',
      'pemicu',
    ]).value;

    const lead: ParsedLeadRow = {
      tier,
      sub_kelompok: getVal(['Sub-Kelompok', 'Sub Kelompok', 'sub_kelompok']).value || null,
      sektor,
      kota,
      wilayah,
      nama_bisnis: rawNama,
      tipe_usaha: getVal(['Tipe Usaha', 'Tipe', 'tipe_usaha']).value || null,
      verified_gbp: parseBoolean(
        getVal(['Verified GBP', 'GBP', 'verified_gbp']).value,
        'Verified GBP'
      ),
      jumlah_ulasan: parseNumber(
        getVal(['Jumlah Ulasan', 'Ulasan', 'Reviews', 'jumlah_ulasan']).value,
        'Jumlah Ulasan'
      ),
      rating: parseNumber(getVal(['Rating', 'rating']).value, 'Rating'),
      jumlah_foto: parseNumber(
        getVal(['Jumlah Foto', 'Foto', 'Photos', 'jumlah_foto']).value,
        'Jumlah Foto'
      ),
      nomor_telepon: hasValidPhone ? rawPhone : null,
      nomor_telepon_normalized: hasValidPhone ? normalizedPhone : null,
      tipe_kontak:
        getVal(['Tipe Kontak', 'tipe_kontak']).value ||
        (hasValidPhone ? 'WhatsApp (Seluler)' : 'Email Bisnis'),
      link_wa: hasValidPhone
        ? getVal(['Link WA', 'Link WhatsApp', 'link_wa']).value ||
          `https://wa.me/${normalizedPhone}`
        : null,
      website: rawWebsite,
      domain,
      email: normalizedEmail ? rawEmail.trim() : null,
      email_normalized: normalizedEmail,
      channel_utama: channelUtama,
      layanan_pintu_masuk: layananPintuMasuk,
      celah_terlihat: celahTerlihat,
      bukti_url: buktiUrl,
      skor: clampedSkor,
      sumber_lead: sumberLead,
      email_draft_subject: emailDraftSubject,
      email_draft_body: emailDraftBody,
      status_web:
        getVal(['Status Web', 'Website Status', 'status_web']).value ||
        (rawWebsite ? 'Website aktif' : null),
      url_medsos:
        getVal(['URL / Medsos Saat Ini', 'Medsos', 'Social Media', 'Instagram', 'url_medsos'])
          .value || null,
      strategi_pitch: rawPitch || celahTerlihat || null,
      alamat: getVal(['Alamat Lengkap', 'Alamat', 'Address', 'alamat']).value || null,
      link_maps:
        getVal(['Link Google Maps', 'Link Maps', 'Google Maps', 'Maps', 'link_maps']).value ||
        null,
      status,
      status_diminta,
      status_diterapkan,
      verification_status,
      verification_source: verificationSource,
      batch_riset: batchRiset,
      catatan: rawCatatan || null,
      initial_interaction_date: rawTglPenawaran || null,
      initial_interaction_note: rawCatatan || null,
    };

    return { lead };
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : 'Kesalahan saat memproses baris lead.';
    return { lead: null, error: errorMsg };
  }
}

export interface ProcessImportRowsOptions {
  defaultBatchRiset?: string | null;
  existingLeadKeySet?: Set<string>;
  existingEmailSet?: Set<string>;
  existingDomainNameSet?: Set<string>;
  strictValidation?: boolean;
}

/**
 * In-memory deduplication and parsing for array of lead rows.
 * Deduplicates across:
 *   1. email_normalized
 *   2. domain + nama_bisnis_normalized
 *   3. nomor_telepon_normalized + nama_bisnis_normalized
 */
export function processImportRows(
  rows: Array<Record<string, unknown>>,
  options: ProcessImportRowsOptions = {}
): ImportSummary {
  const seenWaKeys = new Set<string>(options.existingLeadKeySet || []);
  const seenEmails = new Set<string>(options.existingEmailSet || []);
  const seenDomainNames = new Set<string>(options.existingDomainNameSet || []);
  const validLeads: ParsedLeadRow[] = [];
  const errors: Array<{ baris: number; pesan: string }> = [];
  const rowReports: ImportRowReport[] = [];
  let dilewatiDuplikat = 0;

  rows.forEach((row, idx) => {
    const rowNum = idx + 1;
    const { lead, error } = mapRawRowToLead(row, {
      defaultBatchRiset: options.defaultBatchRiset,
    });

    if (error || !lead) {
      const errorMsg = error || 'Data baris tidak valid';
      errors.push({ baris: rowNum, pesan: errorMsg });

      const rawObj =
        typeof row === 'object' && row !== null ? (row as Record<string, unknown>) : {};
      const rawNama = String(
        rawObj['Nama Bisnis'] ?? rawObj['nama_bisnis'] ?? rawObj['Perusahaan'] ?? rawObj['perusahaan'] ?? ''
      );
      const rawPhone = String(rawObj['Nomor Telepon'] ?? rawObj['nomor_telepon'] ?? '');
      const rawEmail = String(rawObj['Email'] ?? rawObj['email'] ?? rawObj['email_tujuan'] ?? '');
      const rawStatus = String(rawObj['status'] ?? rawObj['Status'] ?? '');

      rowReports.push({
        baris: rowNum,
        nama_bisnis: rawNama,
        nomor_telepon: rawPhone || null,
        email: rawEmail || null,
        status_diminta: rawStatus || null,
        status_diterapkan: 'tidak_layak',
        status_verifikasi: 'tidak_layak',
        hasil: 'gagal',
        pesan: errorMsg,
      });
      return;
    }

    const emailKey = lead.email_normalized;
    const domainNameKey = lead.domain
      ? makeDomainNameDedupKey(lead.domain, lead.nama_bisnis)
      : null;
    const waKey = lead.nomor_telepon_normalized
      ? makeCompositeDedupKey(lead.nomor_telepon_normalized, lead.nama_bisnis)
      : null;

    let dupReason: string | null = null;
    if (emailKey && seenEmails.has(emailKey)) {
      dupReason = `Duplikat prospek (email "${emailKey}" sudah terdaftar).`;
    } else if (domainNameKey && seenDomainNames.has(domainNameKey)) {
      dupReason = `Duplikat prospek (domain "${lead.domain}" dan nama "${lead.nama_bisnis}" sudah terdaftar).`;
    } else if (waKey && seenWaKeys.has(waKey)) {
      dupReason = `Duplikat prospek (kombinasi nomor "${lead.nomor_telepon_normalized}" dan nama "${lead.nama_bisnis}" sudah terdaftar).`;
    }

    if (dupReason) {
      dilewatiDuplikat++;
      rowReports.push({
        baris: rowNum,
        nama_bisnis: lead.nama_bisnis,
        nomor_telepon: lead.nomor_telepon,
        email: lead.email,
        channel_utama: lead.channel_utama,
        status_diminta: lead.status_diminta,
        status_diterapkan: lead.status,
        status_verifikasi: lead.verification_status,
        hasil: 'dilewati_duplikat',
        pesan: dupReason,
      });
      return;
    }

    if (emailKey) seenEmails.add(emailKey);
    if (domainNameKey) seenDomainNames.add(domainNameKey);
    if (waKey) seenWaKeys.add(waKey);

    validLeads.push(lead);
    rowReports.push({
      baris: rowNum,
      nama_bisnis: lead.nama_bisnis,
      nomor_telepon: lead.nomor_telepon,
      email: lead.email,
      channel_utama: lead.channel_utama,
      status_diminta: lead.status_diminta,
      status_diterapkan: lead.status,
      status_verifikasi: lead.verification_status,
      hasil: 'masuk',
    });
  });

  if (options.strictValidation && errors.length > 0) {
    const firstErr = errors[0];
    throw new LeadValidationError(`Baris ${firstErr.baris}: ${firstErr.pesan}`);
  }

  return {
    total_processed: rows.length,
    masuk: validLeads.length,
    dilewati_duplikat: dilewatiDuplikat,
    gagal: errors.length,
    errors,
    leads: validLeads,
    rows: rowReports,
  };
}
