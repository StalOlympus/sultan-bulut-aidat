import { describe, expect, it } from 'vitest';
import { buildMonthlySummaryMessage, buildReminderMessage } from '../whatsappTemplates';
import { CalculatedDuesState, Expense, SiteSettings } from '../../types';

const settings: SiteSettings = {
  siteName: 'Çınar Apartmanı',
  bankName: 'Ziraat Bankası',
  iban: 'TR120001000234567890123456',
  accountHolder: 'Çınar Apartmanı Yönetimi',
  defaultDuesAmount: 1500,
  dueDayOfMonth: 15,
  openingCashBalance: 10000,
  siteShareUrl: 'https://ornek.github.io/site-aidat/',
};

const calc: CalculatedDuesState = {
  selectedMonthKey: '2026-11',
  trackingStartMonthKey: '2026-11',
  isBeforeTrackingStart: false,
  apartmentSummaries: Array.from({ length: 12 }, (_, i) => ({
    apartment: {
      id: `apt-${i + 1}`,
      block: '',
      number: String(i + 1),
      sortOrder: i + 1,
      residentInitials: 'A. Y.',
      isActive: true,
    },
    dueAmount: 1500,
    paidAmount: i < 10 ? 1500 : i === 10 ? 800 : 0,
    remainingAmount: i < 10 ? 0 : i === 10 ? 700 : 1500,
    status: i < 10 ? 'paid' : i === 10 ? 'partial' : 'unpaid',
    hasPendingReceipt: false,
    pendingCount: 0,
    totalDebtUpToMonth: 0,
    unpaidMonthsCount: 0,
    advanceCredit: 0,
    monthlyBreakdown: [],
    extraDebtTotal: 0,
    extraBreakdown: [],
  })),
  extraSummaries: [],
  cash: {
    openingCashBalance: 10000,
    totalCollected: 58100,
    totalPaidExpenses: 8650,
    totalUnpaidExpenses: 0,
    currentCashBalance: 59450,
    projectedCashBalance: 59450,
    monthCollected: 15800,
    monthExpected: 18000,
    monthPaidExpenses: 8650,
    monthUnpaidExpenses: 0,
    paidCount: 10,
    partialCount: 1,
    unpaidCount: 1,
  },
  totalPendingReceipts: 0,
};

const expenses: Expense[] = [
  {
    id: 'e1',
    monthKey: '2026-11',
    title: 'Ortak Alan Elektrik',
    category: 'elektrik',
    amount: 2300,
    dueDate: '2026-11-18',
    isPaid: true,
    paidDate: '2026-11-16',
    createdAt: '2026-11-01T00:00:00Z',
  },
];

describe('whatsappTemplates', () => {
  it('formats monthly summary cleanly without problematic emojis or replacement characters', () => {
    const msg = buildMonthlySummaryMessage(settings, calc, expenses);
    expect(msg).not.toContain('\uFFFD');
    expect(msg).not.toMatch(/[✅⏳❌💰🏦]/u);
    expect(msg).toContain('*Çınar Apartmanı — Kasım 2026 Aidat ve Gider Özeti*');
    expect(msg).toContain('• Toplam Daire: 12');
    expect(msg).toContain('• Ödeyen: 10 | Kısmi: 1 | Ödemeyen: 1');
    expect(msg).toContain('• Bu Ay Toplanan: 15.800 ₺');
    expect(msg).toContain('• Güncel Kasa Bakiyesi: 59.450 ₺');
    expect(msg).toContain('• Ortak Alan Elektrik: 2.300 ₺ (Ödendi)');
  });

  it('formats reminder message cleanly with IBAN and site URL', () => {
    const msg = buildReminderMessage(settings, '2026-11', 1500);
    expect(msg).not.toContain('\uFFFD');
    expect(msg).toContain('IBAN: TR12 0001 0002 3456 7890 1234 56');
    expect(msg).toContain('https://ornek.github.io/site-aidat/');
  });
});
