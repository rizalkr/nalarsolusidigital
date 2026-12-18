import fs from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';
import { createClient } from '@supabase/supabase-js';

const SPEC_MD_PATH =
  process.env.BACKFILL_SPEC_MD ||
  '/home/rizalkurnia/Downloads/crm-email-b2b-struktur-dan-backfill-2026-12-18.md';
const TARGET_CSV_PATH =
  process.env.BACKFILL_TARGET_CSV ||
  '/home/rizalkurnia/Downloads/data-target-email-b2b-nalar-2026-12-18.csv';
const BREVO_CSV_PATH =
  process.env.BACKFILL_BREVO_CSV ||
  '/home/rizalkurnia/Downloads/logs-12487201-1797580215644.csv';

const DEWARI_EXISTING_ID = '815fe8fd-8d28-415f-bb6b-f1085801a23e';
const SENDER_EMAIL = 'info@nalarsolusidigital.my.id';
const BATCH_RISET_FINAL10 = 'email-b2b-final-10-2026-12-18';
const BATCH_RISET_BATCH15 = 'email-b2b-batch-15-2026-12-18';

const FREE_WEBMAIL = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.id',
  'ymail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'icloud.com',
]);

const FINAL_10_ENRICHMENT = {
  'sales@mediapneumatic.com': {
    sektor: 'Distributor & Solusi Pneumatic Industri',
    kota: 'Indonesia',
    wilayah: 'Jabodetabek',
    website: 'https://mediapneumatic.com/',
    celah_terlihat: 'Halaman Flow Proper Units setelah Manufacturing Indonesia perlu perapian penawaran teknis.',
    layanan_pintu_masuk: 'katalog digital',
    skor: 85,
  },
  'marketing.umpgas@gmail.com': {
    sektor: 'Distributor Gas Industri, Gas Medis, Gas Spesial & Safety Equipment',
    kota: 'Kota Bekasi, Jawa Barat',
    wilayah: 'Kota Bekasi',
    website: 'https://www.umpgas.com/',
    celah_terlihat: 'Teks tanggal cut off di artikel hydrogen UMP Gas dan penggunaan email Gmail untuk penawaran.',
    layanan_pintu_masuk: 'email bisnis',
    skor: 86,
  },
  'dewari.citraloka@gmail.com': {
    sektor: 'Kontraktor & Konsultan Konstruksi / Andalalin',
    kota: 'Kab. Bekasi',
    wilayah: 'Kab. Bekasi',
    website: 'https://www.dewaricitraloka.com/',
    celah_terlihat: 'Website generik 6 lini bisnis dengan ejaan Supervisior/Procument dan pengalaman Andalalin belum ditonjolkan.',
    layanan_pintu_masuk: 'website company profile',
    skor: 88,
  },
  'cvmanunggal.smg@gmail.com': {
    sektor: 'Kontraktor / Vendor Proyek',
    kota: 'Kota Semarang, Jawa Tengah',
    wilayah: 'Semarang',
    website: null,
    celah_terlihat: 'Email BOQ di halaman Vendor Proyek Manunggal masih memakai Gmail.',
    layanan_pintu_masuk: 'email bisnis',
    skor: 83,
  },
  'tristarperdanateknik@gmail.com': {
    sektor: 'Supplier, Fabrikasi, Repair Machining, Conveyor & Angkur Baja',
    kota: 'Kota Surabaya, Jawa Timur',
    wilayah: 'Surabaya',
    website: 'https://tristarperdanateknik.com/',
    celah_terlihat: 'Dua alamat email berbeda (Gmail dan Yahoo) dipublikasikan di artikel/kontak resmi.',
    layanan_pintu_masuk: 'penyeragaman kontak',
    skor: 87,
  },
  'office@tekanusa.co.id': {
    sektor: 'Konsultan Audit Struktur Bangunan, NDT & SLF',
    kota: 'Kabupaten Tangerang, Banten',
    wilayah: 'Tangerang',
    website: 'https://tekanusa.co.id/',
    celah_terlihat: 'Beberapa jalur penawaran tampil di halaman tanpa penegasan jalur RFQ utama.',
    layanan_pintu_masuk: 'penyeragaman kontak',
    skor: 88,
  },
  'marketing@pt-ssi.com': {
    sektor: 'Industri & Layanan Teknis B2B',
    kota: 'Indonesia',
    wilayah: 'Indonesia',
    website: 'https://pt-ssi.com/',
    celah_terlihat: 'Empat PDF sertifikat Supra Surya gagal tampil di halaman situs.',
    layanan_pintu_masuk: 'website company profile',
    skor: 86,
  },
  'sales@sanbaoel.id': {
    sektor: 'Manufaktur & Peralatan Listrik Industri',
    kota: 'Indonesia',
    wilayah: 'Indonesia',
    website: 'https://sanbaoel.id/',
    celah_terlihat: 'Datasheet Indonesia setelah SNI November Sanbao belum tersedia/terintegrasi rapi.',
    layanan_pintu_masuk: 'katalog digital',
    skor: 86,
  },
  'info@multias.co.id': {
    sektor: 'Distributor Mekanisasi Pertanian (Kubota & Topcon)',
    kota: 'Kota Bekasi, Jawa Barat',
    wilayah: 'Kota Bekasi',
    website: 'https://multias.co.id/',
    celah_terlihat: 'Angka luas lahan di halaman konsultasi Multi Andalan serta dua nomor kontak tanpa keterangan peran.',
    layanan_pintu_masuk: 'website company profile',
    skor: 87,
  },
  'makalanipt@gmail.com': {
    sektor: 'Produsen Beton Precast (Makalani Group)',
    kota: 'Kota Surakarta, Jawa Tengah',
    wilayah: 'Solo Raya',
    website: 'https://solo.makalani.id/',
    celah_terlihat: 'Subdomain solo.makalani.id mengalami error dan katalog dimensi produk belum lengkap.',
    layanan_pintu_masuk: 'website company profile',
    skor: 85,
  },
};

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function extractDomain(website, email) {
  if (website) {
    try {
      const candidate = /^https?:\/\//i.test(website) ? website : `https://${website}`;
      const host = new URL(candidate).hostname.toLowerCase().replace(/^www\./, '');
      if (host && host.includes('.')) return host;
    } catch {
      // ignore
    }
  }
  if (email && email.includes('@')) {
    const dom = email.split('@')[1].trim().toLowerCase();
    if (dom && !FREE_WEBMAIL.has(dom)) return dom;
  }
  return null;
}

function deriveTier(skor) {
  if (typeof skor !== 'number' || Number.isNaN(skor)) return 2;
  if (skor >= 90) return 1;
  if (skor >= 80) return 2;
  return 3;
}

function deriveWilayah(kotaProvinsi) {
  if (!kotaProvinsi) return 'Indonesia';
  const parts = kotaProvinsi.split(',');
  return parts[0].trim() || kotaProvinsi.trim();
}

function parseMarkdownTable(sectionText) {
  const lines = sectionText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|'));
  if (lines.length < 3) return [];
  const splitRow = (line) =>
    line
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim().replace(/\\\|/g, '|'));
  const headers = splitRow(lines[0]);
  return lines.slice(2).map((line) => {
    const cells = splitRow(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = cells[i] ?? '';
    });
    return obj;
  });
}

function extractSection(mdText, heading) {
  const start = mdText.indexOf(heading);
  if (start === -1) return '';
  const after = mdText.slice(start + heading.length);
  const nextHeading = after.search(/\n##\s+/);
  return nextHeading === -1 ? after : after.slice(0, nextHeading);
}

function mapBrevoEvent(stText) {
  const norm = String(stText || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (norm === 'sent') return 'sent';
  if (norm === 'delivered') return 'delivered';
  if (norm === 'first_opening' || norm === 'opened') return 'opened';
  if (norm === 'click' || norm === 'clicked') return 'clicked';
  if (norm === 'soft_bounce') return 'soft_bounce';
  if (norm === 'hard_bounce') return 'hard_bounce';
  if (norm === 'blocked') return 'blocked';
  if (norm === 'deferred') return 'deferred';
  if (norm === 'invalid' || norm === 'invalid_email') return 'invalid';
  if (norm === 'spam' || norm === 'complaint') return 'spam';
  if (norm === 'unsubscribed') return 'unsubscribed';
  if (norm === 'error') return 'error';
  return null;
}

function parseBrevoWibTs(raw) {
  const m = String(raw || '')
    .trim()
    .match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (!m) {
    throw new Error(`Unexpected Brevo timestamp: "${raw}"`);
  }
  const [, dd, mm, yyyy, hh, min, ss] = m;
  return new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+07:00`).toISOString();
}

function cleanMessageId(raw) {
  return String(raw || '')
    .trim()
    .replace(/^`+|`+$/g, '');
}

async function run() {
  loadDotEnv();
  const dryRun = process.argv.includes('--dry-run');

  const mdText = fs.readFileSync(SPEC_MD_PATH, 'utf8');
  const targetCsvText = fs.readFileSync(TARGET_CSV_PATH, 'utf8');
  const brevoCsvText = fs.readFileSync(BREVO_CSV_PATH, 'utf8');

  const targetCsvRows = Papa.parse(targetCsvText, {
    header: true,
    skipEmptyLines: 'greedy',
  }).data;
  const targetByEmail = new Map();
  for (const r of targetCsvRows) {
    if (r.email_tujuan) {
      targetByEmail.set(r.email_tujuan.trim().toLowerCase(), r);
    }
  }

  const brevoCsvRows = Papa.parse(brevoCsvText, {
    header: true,
    skipEmptyLines: 'greedy',
  }).data;

  const validBrevoEvents = [];
  let skippedTestEvents = 0;
  const sentTimestampByMid = new Map();

  for (const r of brevoCsvRows) {
    const tag = (r.tag || '').trim();
    if (tag === 'nalar-email-test') {
      skippedTestEvents++;
      continue;
    }
    const ev = mapBrevoEvent(r.st_text);
    const mid = cleanMessageId(r.mid);
    const email = (r.email || '').trim().toLowerCase();
    const terjadiPada = parseBrevoWibTs(r.ts);
    if (!ev || !mid || !email) {
      throw new Error(`Invalid Brevo CSV row: ${JSON.stringify(r)}`);
    }
    if (ev === 'sent') {
      sentTimestampByMid.set(mid, terjadiPada);
    }
    validBrevoEvents.push({
      provider: 'brevo',
      provider_message_id: mid,
      event: ev,
      email_tujuan: email,
      tag: tag || null,
      link_diklik: r.link && r.link.trim() ? r.link.trim() : null,
      alasan: null,
      terjadi_pada: terjadiPada,
      raw_payload: { ...r, _ingest_source: 'backfill' },
    });
  }

  const final10Rows = parseMarkdownTable(
    extractSection(mdText, '## Backfill final 10, status `terkirim`')
  );
  const batch15SentRows = parseMarkdownTable(
    extractSection(mdText, '## Backfill batch 15 bagian pertama, status `terkirim`')
  );
  const batch15RemainingRows = parseMarkdownTable(
    extractSection(mdText, '## Batch 15 sisa 7, status awal `siap_kirim`')
  );
  const batch15EvidenceRows = parseMarkdownTable(
    extractSection(mdText, '## Detail bukti batch 15')
  );

  const evidenceByCompany = new Map();
  for (const r of batch15EvidenceRows) {
    evidenceByCompany.set((r['Perusahaan'] || '').trim().toLowerCase(), r);
  }

  if (final10Rows.length !== 10 || batch15SentRows.length !== 8 || batch15RemainingRows.length !== 7) {
    throw new Error(
      `Expected 10 + 8 + 7 rows in spec markdown, got ${final10Rows.length} + ${batch15SentRows.length} + ${batch15RemainingRows.length}`
    );
  }

  const leadRecords = [];
  const interactionRecords = [];

  // 1. Final 10 (terkirim)
  for (const r of final10Rows) {
    const email = r['Email'].trim().toLowerCase();
    const mid = cleanMessageId(r['Message ID']);
    const meta = FINAL_10_ENRICHMENT[email];
    const domain = extractDomain(meta?.website, email);
    const isDewari = email === 'dewari.citraloka@gmail.com';
    const sentAt = sentTimestampByMid.get(mid);
    if (!sentAt) {
      throw new Error(`Missing Sent timestamp in Brevo CSV for Final 10 mid ${mid}`);
    }

    leadRecords.push({
      isDewari,
      nama_bisnis: r['Perusahaan'].trim(),
      email,
      website: meta?.website || null,
      domain,
      sektor: meta?.sektor || 'B2B Industri',
      kota: meta?.kota || 'Indonesia',
      wilayah: meta?.wilayah || 'Indonesia',
      channel_utama: isDewari ? 'keduanya' : 'email',
      tier: deriveTier(meta?.skor),
      skor: meta?.skor ?? 85,
      layanan_pintu_masuk: meta?.layanan_pintu_masuk || 'website company profile',
      celah_terlihat: meta?.celah_terlihat || null,
      strategi_pitch: meta?.celah_terlihat || null,
      bukti_url: meta?.website || null,
      status: 'terkirim',
      verification_status: 'terverifikasi',
      verification_source: meta?.website || 'Backfill Final 10 Email B2B',
      batch_riset: BATCH_RISET_FINAL10,
      sumber_lead: 'Final 10 Email B2B',
      email_draft_subject: r['Subjek'].trim(),
      email_draft_body: null,
      catatan: isDewari
        ? 'Lead WA lama diperbarui ke dual-channel (WA + Email) dari backfill Final 10.'
        : 'Backfill Final 10 outreach email (18 Des 2026).',
    });

    interactionRecords.push({
      email_tujuan: email,
      jenis: 'penawaran',
      channel: 'email',
      isi: `Email penawaran Final 10 terkirim via Brevo. Subjek: ${r['Subjek'].trim()}`,
      subjek_email: r['Subjek'].trim(),
      email_pengirim: SENDER_EMAIL,
      provider: 'brevo',
      provider_message_id: mid,
      batch_kirim: 'nalar-b2b-final-10-2026-12-18',
      terjadi_pada: sentAt,
    });
  }

  // 2. Batch 15 Part 1 (8 terkirim)
  for (const r of batch15SentRows) {
    const email = r['Email'].trim().toLowerCase();
    const mid = cleanMessageId(r['Message ID']);
    const csvMeta = targetByEmail.get(email) || {};
    const evMeta = evidenceByCompany.get(r['Perusahaan'].trim().toLowerCase()) || {};
    const website = r['Website'].trim() || csvMeta.website || null;
    const skor = Number(r['Skor'] || csvMeta.skor || 85);
    const kota = r['Kota/provinsi'].trim() || csvMeta.kota_provinsi || 'Indonesia';
    const sentAt = sentTimestampByMid.get(mid);
    if (!sentAt) {
      throw new Error(`Missing Sent timestamp in Brevo CSV for Batch 15 mid ${mid}`);
    }

    leadRecords.push({
      isDewari: false,
      nama_bisnis: r['Perusahaan'].trim(),
      email,
      website,
      domain: extractDomain(website, email),
      sektor: r['Sektor'].trim() || csvMeta.sektor || 'B2B',
      kota,
      wilayah: deriveWilayah(kota),
      channel_utama: 'email',
      tier: deriveTier(skor),
      skor,
      layanan_pintu_masuk: r['Layanan pintu masuk'].trim() || csvMeta.layanan_pintu_masuk || null,
      celah_terlihat: evMeta['Celah terlihat'] || csvMeta.celah_terlihat || null,
      strategi_pitch: csvMeta.pemicu || evMeta['Dampak'] || csvMeta.dampak || null,
      bukti_url: evMeta['URL celah'] || csvMeta.celah_url || website,
      status: 'terkirim',
      verification_status: 'terverifikasi',
      verification_source: evMeta['Sumber email'] || csvMeta.sumber_email_url || website,
      batch_riset: BATCH_RISET_BATCH15,
      sumber_lead: csvMeta.sumber_riset || 'Gemini Tasks',
      email_draft_subject: r['Subjek'].trim(),
      email_draft_body: csvMeta.draf_email || null,
      catatan: evMeta['Risiko']
        ? `Risiko: ${evMeta['Risiko']}`
        : csvMeta.risiko
        ? `Risiko: ${csvMeta.risiko}`
        : null,
    });

    interactionRecords.push({
      email_tujuan: email,
      jenis: 'penawaran',
      channel: 'email',
      isi: csvMeta.draf_email || `Email penawaran Batch 15 terkirim via Brevo. Subjek: ${r['Subjek'].trim()}`,
      subjek_email: r['Subjek'].trim(),
      email_pengirim: SENDER_EMAIL,
      provider: 'brevo',
      provider_message_id: mid,
      batch_kirim: 'nalar-b2b-batch15-2026-12-18',
      terjadi_pada: sentAt,
    });
  }

  // 3. Batch 15 Remaining 7 (siap_kirim)
  for (const r of batch15RemainingRows) {
    const email = r['Email'].trim().toLowerCase();
    const csvMeta = targetByEmail.get(email) || {};
    const evMeta = evidenceByCompany.get(r['Perusahaan'].trim().toLowerCase()) || {};
    const website = r['Website'].trim() || csvMeta.website || null;
    const skor = Number(r['Skor'] || csvMeta.skor || 82);
    const kota = r['Kota/provinsi'].trim() || csvMeta.kota_provinsi || 'Indonesia';
    const draftBody = (csvMeta.draf_email || r['Draf email'] || '').trim();
    const draftSubject = (csvMeta.subjek_email || r['Subjek'] || '').trim();

    leadRecords.push({
      isDewari: false,
      nama_bisnis: r['Perusahaan'].trim(),
      email,
      website,
      domain: extractDomain(website, email),
      sektor: r['Sektor'].trim() || csvMeta.sektor || 'B2B',
      kota,
      wilayah: deriveWilayah(kota),
      channel_utama: 'email',
      tier: deriveTier(skor),
      skor,
      layanan_pintu_masuk: r['Layanan pintu masuk'].trim() || csvMeta.layanan_pintu_masuk || null,
      celah_terlihat: evMeta['Celah terlihat'] || csvMeta.celah_terlihat || null,
      strategi_pitch: csvMeta.pemicu || evMeta['Dampak'] || csvMeta.dampak || null,
      bukti_url: evMeta['URL celah'] || csvMeta.celah_url || website,
      status: 'siap_kirim',
      verification_status: 'terverifikasi',
      verification_source: evMeta['Sumber email'] || csvMeta.sumber_email_url || website,
      batch_riset: BATCH_RISET_BATCH15,
      sumber_lead: csvMeta.sumber_riset || 'Gemini Tasks',
      email_draft_subject: draftSubject || null,
      email_draft_body: draftBody || null,
      catatan: `Dijadwalkan kirim 19 Des 2026 ~09:49 WIB.${evMeta['Risiko'] ? ` Risiko: ${evMeta['Risiko']}` : ''}`,
    });
  }

  // Dry run summary check
  const uniqueEventKeys = new Set(
    validBrevoEvents.map(
      (e) => `${e.provider}::${e.provider_message_id}::${e.event}::${e.terjadi_pada}`
    )
  );
  const uniqueOpenedEmails = new Set(
    validBrevoEvents.filter((e) => e.event === 'opened').map((e) => e.email_tujuan)
  );

  console.log('=== Backfill Parse Summary ===');
  console.log(`Leads total        : ${leadRecords.length} (expected 25)`);
  console.log(`Sent interactions  : ${interactionRecords.length} (expected 18)`);
  console.log(`Brevo events valid : ${validBrevoEvents.length} (unique keys: ${uniqueEventKeys.size}, expected 47)`);
  console.log(`Skipped test rows  : ${skippedTestEvents} (tag: nalar-email-test, expected 5)`);
  console.log(`Unique opened      : ${uniqueOpenedEmails.size} (expected 7)`);

  if (dryRun) {
    console.log('Dry-run completed successfully with 0 DB mutations.');
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const leadIdByEmail = new Map();

  for (const item of leadRecords) {
    const basePayload = {
      tier: item.tier,
      sektor: item.sektor,
      kota: item.kota,
      wilayah: item.wilayah,
      nama_bisnis: item.nama_bisnis,
      website: item.website,
      domain: item.domain,
      email: item.email,
      channel_utama: item.channel_utama,
      layanan_pintu_masuk: item.layanan_pintu_masuk,
      celah_terlihat: item.celah_terlihat,
      bukti_url: item.bukti_url,
      skor: item.skor,
      sumber_lead: item.sumber_lead,
      email_draft_subject: item.email_draft_subject,
      email_draft_body: item.email_draft_body,
      strategi_pitch: item.strategi_pitch,
      status_web: item.website ? 'Website aktif' : null,
      status: item.status,
      verification_status: item.verification_status,
      verification_source: item.verification_source,
      batch_riset: item.batch_riset,
      catatan: item.catatan,
    };

    let existingId = null;

    if (item.isDewari) {
      const { data: byId } = await supabase
        .from('leads')
        .select('id')
        .eq('id', DEWARI_EXISTING_ID)
        .maybeSingle();
      if (byId?.id) {
        existingId = byId.id;
      } else {
        const { data: byName } = await supabase
          .from('leads')
          .select('id')
          .eq('nama_bisnis_normalized', item.nama_bisnis.toLowerCase())
          .maybeSingle();
        if (byName?.id) existingId = byName.id;
      }
      if (!existingId) {
        throw new Error('Dewari lead not found in DB — expected existing row to update in-place.');
      }
    } else {
      const { data: byEmail } = await supabase
        .from('leads')
        .select('id')
        .eq('email_normalized', item.email)
        .maybeSingle();
      if (byEmail?.id) {
        existingId = byEmail.id;
      } else if (item.domain) {
        const { data: byDomain } = await supabase
          .from('leads')
          .select('id')
          .eq('domain', item.domain)
          .eq('nama_bisnis_normalized', item.nama_bisnis.toLowerCase())
          .maybeSingle();
        if (byDomain?.id) existingId = byDomain.id;
      }
    }

    if (existingId) {
      const { data: updated, error } = await supabase
        .from('leads')
        .update(basePayload)
        .eq('id', existingId)
        .select('id')
        .single();
      if (error) {
        throw new Error(`Failed to update lead "${item.nama_bisnis}": ${error.message}`);
      }
      leadIdByEmail.set(item.email, updated.id);
    } else {
      const { data: inserted, error } = await supabase
        .from('leads')
        .insert({
          ...basePayload,
          tipe_kontak: 'Email Bisnis',
        })
        .select('id')
        .single();
      if (error) {
        throw new Error(`Failed to insert lead "${item.nama_bisnis}": ${error.message}`);
      }
      leadIdByEmail.set(item.email, inserted.id);

      await supabase.from('audit_logs').insert({
        lead_id: inserted.id,
        aksi: `backfill: baru (${item.status})`,
        detail: `Batch: ${item.batch_riset}`,
      });
    }
  }

  // Upsert 18 interactions
  const interactionIdByMid = new Map();
  for (const ix of interactionRecords) {
    const leadId = leadIdByEmail.get(ix.email_tujuan);
    if (!leadId) {
      throw new Error(`Missing leadId for interaction ${ix.email_tujuan}`);
    }

    const { data: existingIx } = await supabase
      .from('interactions')
      .select('id')
      .eq('provider_message_id', ix.provider_message_id)
      .maybeSingle();

    if (existingIx?.id) {
      interactionIdByMid.set(ix.provider_message_id, existingIx.id);
    } else {
      const { data: insertedIx, error } = await supabase
        .from('interactions')
        .insert({
          lead_id: leadId,
          jenis: ix.jenis,
          channel: ix.channel,
          isi: ix.isi,
          subjek_email: ix.subjek_email,
          email_tujuan: ix.email_tujuan,
          email_pengirim: ix.email_pengirim,
          provider: ix.provider,
          provider_message_id: ix.provider_message_id,
          batch_kirim: ix.batch_kirim,
          terjadi_pada: ix.terjadi_pada,
        })
        .select('id')
        .single();
      if (error) {
        throw new Error(`Failed to insert interaction ${ix.provider_message_id}: ${error.message}`);
      }
      interactionIdByMid.set(ix.provider_message_id, insertedIx.id);
    }
  }

  // Insert 47 email_events idempotently
  const eventPayloads = validBrevoEvents.map((ev) => {
    const leadId = leadIdByEmail.get(ev.email_tujuan);
    const interactionId = interactionIdByMid.get(ev.provider_message_id) || null;
    if (!leadId) {
      throw new Error(`Missing leadId for Brevo event ${ev.email_tujuan} (${ev.provider_message_id})`);
    }
    return {
      lead_id: leadId,
      interaction_id: interactionId,
      ...ev,
    };
  });

  const { error: evErr } = await supabase
    .from('email_events')
    .upsert(eventPayloads, {
      onConflict: 'provider,provider_message_id,event,terjadi_pada',
      ignoreDuplicates: true,
    });

  if (evErr) {
    throw new Error(`Failed to upsert email_events: ${evErr.message}`);
  }

  // Live Verification Summary
  const targetEmails = leadRecords.map((l) => l.email);
  const { data: verifyLeads, error: verifyErr } = await supabase
    .from('leads')
    .select(
      'id, nama_bisnis, email_normalized, channel_utama, status, status_email_terakhir, jumlah_opened, email_terakhir_delivered_pada'
    )
    .in('email_normalized', targetEmails);

  if (verifyErr) {
    throw new Error(`Verification query failed: ${verifyErr.message}`);
  }

  const { count: totalEventsCount } = await supabase
    .from('email_events')
    .select('id', { count: 'exact', head: true });

  const sentCount = verifyLeads.filter((l) => l.status === 'terkirim').length;
  const siapKirimCount = verifyLeads.filter((l) => l.status === 'siap_kirim').length;
  const deliveredCount = verifyLeads.filter((l) => Boolean(l.email_terakhir_delivered_pada)).length;
  const openedUniqueCount = verifyLeads.filter((l) => (l.jumlah_opened || 0) > 0).length;
  const dewariRows = verifyLeads.filter((l) => l.email_normalized === 'dewari.citraloka@gmail.com');

  console.log('\n=== Supabase Live Verification ===');
  console.log(`Matched leads      : ${verifyLeads.length} / 25`);
  console.log(`Status terkirim    : ${sentCount} / 18`);
  console.log(`Status siap_kirim  : ${siapKirimCount} / 7`);
  console.log(`Delivered leads    : ${deliveredCount} / 18`);
  console.log(`Opened unique      : ${openedUniqueCount} / 7`);
  console.log(`Total email_events : ${totalEventsCount} (expected >= 47)`);
  console.log(
    `Dewari in-place    : count=${dewariRows.length}, id=${dewariRows[0]?.id}, channel=${dewariRows[0]?.channel_utama}, status=${dewariRows[0]?.status}`
  );
}

run().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
