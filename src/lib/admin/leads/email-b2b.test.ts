import { describe, it, expect } from 'vitest';
import { isLeadEligibleForQueue } from './repository';
import { processImportRows } from './csv-mapper';
import {
  normalizeLeadEmail,
  extractDomain,
  mapBrevoEventName,
  parseBrevoTimestampWib,
  normalizeInteractionChannel,
} from './rules';

describe('Email B2B CRM Domain, Dedup & Queue Isolation', () => {
  describe('Queue Isolation (isLeadEligibleForQueue)', () => {
    it('excludes channel_utama=email leads from WhatsApp queue even if phone is populated', () => {
      expect(
        isLeadEligibleForQueue(
          {
            channel_utama: 'email',
            nomor_telepon_normalized: '6281234567890',
            email_normalized: 'b2b@company.co.id',
          },
          'whatsapp'
        )
      ).toBe(false);
    });

    it('excludes whatsapp leads without phone from WhatsApp queue', () => {
      expect(
        isLeadEligibleForQueue(
          {
            channel_utama: 'whatsapp',
            nomor_telepon_normalized: null,
            email_normalized: null,
          },
          'whatsapp'
        )
      ).toBe(false);
    });

    it('allows keduanya leads in both WhatsApp and Email queues when respective contacts exist', () => {
      const dewari = {
        channel_utama: 'keduanya' as const,
        nomor_telepon_normalized: '6281218508050',
        email_normalized: 'dewari.citraloka@gmail.com',
      };
      expect(isLeadEligibleForQueue(dewari, 'whatsapp')).toBe(true);
      expect(isLeadEligibleForQueue(dewari, 'email')).toBe(true);
    });
  });

  describe('Email & Domain Helpers + Brevo Mapping', () => {
    it('normalizes email and extracts domain without polluting domain with free webmail', () => {
      expect(normalizeLeadEmail('  Sales@MediaPneumatic.COM ')).toBe('sales@mediapneumatic.com');
      expect(extractDomain('https://www.rakitpanel.co.id/panel-listrik', 'x@gmail.com')).toBe(
        'rakitpanel.co.id'
      );
      expect(extractDomain(null, 'cvmanunggal.smg@gmail.com')).toBeNull();
      expect(extractDomain(null, 'office@tekanusa.co.id')).toBe('tekanusa.co.id');
    });

    it('maps Brevo event labels and WIB timestamps accurately', () => {
      expect(mapBrevoEventName('First opening')).toBe('opened');
      expect(mapBrevoEventName('unique_opened')).toBe('opened');
      expect(mapBrevoEventName('complaint')).toBe('spam');
      expect(mapBrevoEventName('invalid_email')).toBe('invalid');

      expect(parseBrevoTimestampWib('18-12-2026 14:17:43')).toBe('2026-12-18T07:17:43.000Z');
      expect(normalizeInteractionChannel('wa_business')).toBe('whatsapp');
      expect(normalizeInteractionChannel('email')).toBe('email');
    });
  });

  describe('Email-only CSV Import & 3-way Deduplication', () => {
    it('imports email-only leads without phone number and maps tier from skor', () => {
      const res = processImportRows([
        {
          perusahaan: 'PT Solusi Inti Bersama',
          sektor: 'Distributor Fastener',
          kota_provinsi: 'Kota Surabaya, Jawa Timur',
          website: 'https://solusibersama.co.id/',
          email_tujuan: 'cs@solusibersama.co.id',
          skor: 94,
          status: 'siap_kirim',
        },
        {
          perusahaan: 'PT Duplikat Email',
          email_tujuan: 'CS@SOLUSIBERSAMA.CO.ID',
          status: 'siap_kirim',
        },
        {
          perusahaan: 'PT Solusi Inti Bersama',
          website: 'https://solusibersama.co.id/kontak',
          email_tujuan: 'pipa@solusibersama.co.id',
          status: 'siap_kirim',
        },
      ]);

      expect(res.masuk).toBe(1);
      expect(res.dilewati_duplikat).toBe(2);
      expect(res.gagal).toBe(0);
      expect(res.leads[0].channel_utama).toBe('email');
      expect(res.leads[0].nomor_telepon).toBeNull();
      expect(res.leads[0].domain).toBe('solusibersama.co.id');
      expect(res.leads[0].tier).toBe(1);
    });
  });
});
