import { describe, expect, it } from 'vitest';
import { parseStatementRows } from '../statementParser';
import { Apartment, Payment } from '../../types';

const apartments: Apartment[] = [
  { id: 'apt-1', block: '', number: '1', sortOrder: 1, residentName: 'Ahmet Yılmaz', residentInitials: 'A. Y.', isActive: true },
  { id: 'apt-7', block: '', number: '7', sortOrder: 7, residentName: 'Mustafa Arslan', residentInitials: 'M. A.', altPayers: ['Kerem Arslan'], isActive: true },
];

describe('parseStatementRows', () => {
  it('filters out outgoing debits, matches incoming rows, and flags duplicates', () => {
    const existing: Payment[] = [
      { id: 'p1', apartmentId: 'apt-1', amount: 1500, paymentDate: '2026-12-03', method: 'havale', createdAt: '2026-12-03T10:00:00Z' },
    ];

    const rows = [
      {
        'İşlem Tarihi': '03.12.2026',
        'İşlem Açıklaması': 'AHMET YILMAZ - Daire 1 Aralık aidat',
        Tutar: '1.500,00',
      },
      {
        'İşlem Tarihi': '10.12.2026',
        'İşlem Açıklaması': 'Elektrik Faturası Otomatik Ödeme',
        Tutar: '-2.450,00',
      },
      {
        'İşlem Tarihi': '12.12.2026',
        'İşlem Açıklaması': 'KEREM ARSLAN FAST Daire 7',
        Tutar: '1.500,00 TL',
      },
    ];

    const parsed = parseStatementRows(rows, apartments, 1500, existing, '2026-12');
    expect(parsed).toHaveLength(2);

    const row1 = parsed.find((r) => r.matchedApartmentId === 'apt-1')!;
    expect(row1.isPossibleDuplicate).toBe(true);
    expect(row1.selected).toBe(false);

    const row2 = parsed.find((r) => r.matchedApartmentId === 'apt-7')!;
    expect(row2.isPossibleDuplicate).toBe(false);
    expect(row2.amount).toBe(1500);
    expect(row2.selected).toBe(true);
  });
});
