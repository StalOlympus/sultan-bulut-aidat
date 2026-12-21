import { describe, expect, it } from 'vitest';
import { calculateDuesState } from '../duesCalculator';
import { Apartment, Expense, MonthlyPeriod, Payment } from '../../types';

const apartments: Apartment[] = [
  { id: 'a1', block: '', number: '1', sortOrder: 1, residentInitials: 'A. Y.', isActive: true },
  { id: 'a2', block: '', number: '2', sortOrder: 2, residentInitials: 'F. K.', isActive: true },
  { id: 'a3', block: '', number: '3', sortOrder: 3, residentInitials: 'İ. Ö.', isActive: true },
];

const periods: MonthlyPeriod[] = [
  { monthKey: '2026-09', duesAmount: 1000 },
  { monthKey: '2026-10', duesAmount: 1200 },
  { monthKey: '2026-11', duesAmount: 1200 },
  { monthKey: '2026-12', duesAmount: 1500 },
];

describe('calculateDuesState', () => {
  it('handles historical rate change, partial payments, and multi-month FIFO advance payment', () => {
    const payments: Payment[] = [
      // Daire 1: Eylül 1000 ödedi + Ekim-Kasım-Aralık için 3900 toplu yatırdı
      { id: 'p1', apartmentId: 'a1', amount: 1000, paymentDate: '2026-09-05', method: 'havale', targetMonthKey: '2026-09', createdAt: '2026-09-05T10:00:00Z' },
      { id: 'p2', apartmentId: 'a1', amount: 4200, paymentDate: '2026-10-05', method: 'havale', targetMonthKey: null, createdAt: '2026-10-05T10:00:00Z' },
      // Daire 2: Sadece Aralık için 800 kısmi ödeme yaptı
      { id: 'p3', apartmentId: 'a2', amount: 800, paymentDate: '2026-12-03', method: 'nakit', targetMonthKey: '2026-12', createdAt: '2026-12-03T10:00:00Z' },
    ];

    const expenses: Expense[] = [
      { id: 'e1', monthKey: '2026-12', title: 'Elektrik', category: 'elektrik', amount: 2000, dueDate: '2026-12-18', isPaid: true, paidDate: '2026-12-10', createdAt: '2026-12-01T10:00:00Z' },
      { id: 'e2', monthKey: '2026-12', title: 'Su', category: 'su', amount: 500, dueDate: '2026-12-20', isPaid: false, createdAt: '2026-12-01T10:00:00Z' },
    ];

    const calc = calculateDuesState(apartments, periods, payments, expenses, [], 10000, '2026-12');

    // Daire 1: 1000 + 1200 + 1200 + 1500 = 4900, toplam ödeme 5200 -> 300 peşin fazla
    const d1 = calc.apartmentSummaries.find((s) => s.apartment.id === 'a1')!;
    expect(d1.status).toBe('paid');
    expect(d1.totalDebtUpToMonth).toBe(0);
    expect(d1.advanceCredit).toBe(300);
    expect(d1.monthlyBreakdown.find((b) => b.monthKey === '2026-09')?.dueAmount).toBe(1000);

    // Daire 2: Aralık 800/1500 kısmi; önceki 3 ay ödenmemiş (1000 + 1200 + 1200 + 700 = 4100)
    const d2 = calc.apartmentSummaries.find((s) => s.apartment.id === 'a2')!;
    expect(d2.status).toBe('partial');
    expect(d2.paidAmount).toBe(800);
    expect(d2.remainingAmount).toBe(700);
    expect(d2.totalDebtUpToMonth).toBe(4100);
    expect(d2.unpaidMonthsCount).toBe(4);

    // Daire 3: Hiç ödeme yok -> 4900 borç
    const d3 = calc.apartmentSummaries.find((s) => s.apartment.id === 'a3')!;
    expect(d3.status).toBe('unpaid');
    expect(d3.totalDebtUpToMonth).toBe(4900);

    // Kasa: 10000 + (1000+4200+800) - 2000 = 14000; bekleyen düşülünce 13500
    expect(calc.cash.totalCollected).toBe(6000);
    expect(calc.cash.totalPaidExpenses).toBe(2000);
    expect(calc.cash.totalUnpaidExpenses).toBe(500);
    expect(calc.cash.currentCashBalance).toBe(14000);
    expect(calc.cash.projectedCashBalance).toBe(13500);
  });
});
