import { describe, expect, it } from 'vitest';
import { parseReceiptText } from '../receiptParser';
import { Apartment } from '../../types';

const apartments: Apartment[] = [
  { id: 'apt-3', block: '', number: '3', sortOrder: 3, residentName: 'İbrahim Öztürk', residentInitials: 'İ. Ö.', isActive: true },
  { id: 'apt-4', block: 'A', number: '4', sortOrder: 4, residentName: 'Ayşe Demir', residentInitials: 'A. D.', altPayers: ['Zeynep Demir'], isActive: true },
  { id: 'apt-7', block: '', number: '7', sortOrder: 7, residentName: 'Mustafa Arslan', residentInitials: 'M. A.', altPayers: ['Kerem Arslan'], isActive: true },
];

describe('parseReceiptText', () => {
  it('parses Turkish bank receipt while ignoring transfer fee / BSMV', () => {
    const sample = `
      T.C. ZİRAAT BANKASI A.Ş.
      FAST İşlem Dekontu
      İşlem Tarihi: 14.12.2026
      Gönderen: İBRAHİM ÖZTÜRK
      İşlem Tutarı: 1.500,00 TL
      İşlem Ücreti: 6,38 TL
      BSMV Masraf: 0,32 TL
      Açıklama: Aralık ayı aidat ödemesi
    `;
    const res = parseReceiptText(sample, apartments, 1500);
    expect(res.amount).toBe(1500);
    expect(res.paymentDate).toBe('2026-12-14');
    expect(res.detectedApartmentId).toBe('apt-3');
    expect(res.confidence).toBeGreaterThanOrEqual(75);
  });

  it('matches alternative payer and apartment label (A Blok D:4)', () => {
    const sample = `
      Garanti BBVA Dekont
      Tarih: 05/12/2026
      Gönderen Adı: Zeynep Demir
      Tutar: 1.500,00₺
      Açıklama: A Blok D:4 aidat
    `;
    const res = parseReceiptText(sample, apartments, 1500);
    expect(res.amount).toBe(1500);
    expect(res.paymentDate).toBe('2026-12-05');
    expect(res.detectedApartmentId).toBe('apt-4');
    expect(res.matchReasons.some((r) => r.includes('Zeynep Demir'))).toBe(true);
  });

  it('recognizes multi-month payment amount and apartment number', () => {
    const sample = `
      Türkiye İş Bankası
      10 Aralık 2026
      Gonderen Tutari: 3.000,00 TRY
      Açıklama: Daire 7 Kasım Aralık aidat
    `;
    const res = parseReceiptText(sample, apartments, 1500);
    expect(res.amount).toBe(3000);
    expect(res.paymentDate).toBe('2026-12-10');
    expect(res.detectedApartmentId).toBe('apt-7');
  });
});
