import { describe, expect, it } from 'vitest';
import { calculateDuesState } from '../duesCalculator';
import { Apartment, Expense, ExtraCharge, MonthlyPeriod, Payment } from '../../types';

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

  it('tracks extra charges separately from monthly dues FIFO while including them in cash balance', () => {
    const extraCharges: ExtraCharge[] = [
      {
        id: 'ec1',
        title: 'Kuyu Motor ve Asansör Ekstra Gider',
        amountPerApartment: 900,
        dueDate: '2026-12-25',
        isActive: true,
        createdAt: '2026-12-01T10:00:00Z',
      },
    ];
    const payments: Payment[] = [
      // Daire 1: Aralık aidatı + ekstra tam (900)
      { id: 'p1', apartmentId: 'a1', amount: 1500, paymentDate: '2026-12-02', method: 'havale', targetMonthKey: '2026-12', createdAt: '2026-12-02T10:00:00Z' },
      { id: 'p2', apartmentId: 'a1', amount: 900, paymentDate: '2026-12-03', method: 'havale', extraChargeId: 'ec1', createdAt: '2026-12-03T10:00:00Z' },
      // Daire 2: sadece ekstra için 150 kısmi ödeme (aylık aidata karışmamalı!)
      { id: 'p3', apartmentId: 'a2', amount: 150, paymentDate: '2026-12-04', method: 'havale', extraChargeId: 'ec1', createdAt: '2026-12-04T10:00:00Z' },
    ];

    const calc = calculateDuesState(apartments, periods, payments, [], [], 5000, '2026-12', 1500, extraCharges);

    expect(calc.extraSummaries).toHaveLength(1);
    const ecSum = calc.extraSummaries[0];
    expect(ecSum.totalExpected).toBe(2700);
    expect(ecSum.totalCollected).toBe(1050);
    expect(ecSum.paidCount).toBe(1);
    expect(ecSum.partialCount).toBe(1);
    expect(ecSum.unpaidCount).toBe(1);

    // Daire 2 ekstra ödemesi aylık aidata yansımamalı
    const d2 = calc.apartmentSummaries.find((s) => s.apartment.id === 'a2')!;
    expect(d2.status).toBe('unpaid');
    expect(d2.paidAmount).toBe(0);
    expect(d2.extraDebtTotal).toBe(750);

    // Daire 1 ekstra borcu yok, aylık aidatı ödendi
    const d1 = calc.apartmentSummaries.find((s) => s.apartment.id === 'a1')!;
    expect(d1.status).toBe('paid');
    expect(d1.extraDebtTotal).toBe(0);

    // Kasa: 5000 + 1500 + 900 + 150 = 7550
    expect(calc.cash.totalCollected).toBe(2550);
    expect(calc.cash.currentCashBalance).toBe(7550);
    // Bu ay toplanan aylık aidat yalnızca 1500
    expect(calc.cash.monthCollected).toBe(1500);
  });

  it('keeps contiguous monthly timeline when browsing future months without jumping payments', () => {
    const startPeriods: MonthlyPeriod[] = [{ monthKey: '2026-12', duesAmount: 1500 }];
    const payments: Payment[] = [
      // Daire 1: 2 aylık peşin ödedi (3000) -> yalnızca 2026-12 ve 2027-01 ödenmiş olmalı!
      { id: 'p1', apartmentId: 'a1', amount: 3000, paymentDate: '2026-12-05', method: 'havale', targetMonthKey: '2026-12', createdAt: '2026-12-05T10:00:00Z' },
    ];

    // 2026-12 görünümü: bu ay ödendi, +1500 peşin
    const dec = calculateDuesState(apartments, startPeriods, payments, [], [], 0, '2026-12', 1500, [], '2026-12');
    const d1Dec = dec.apartmentSummaries.find((s) => s.apartment.id === 'a1')!;
    expect(d1Dec.status).toBe('paid');
    expect(d1Dec.advanceCredit).toBe(1500);

    // 2027-03 görünümü (3 ay ileri): 2027-01 ödendi, 2027-02 ve 2027-03 ÖDENMEDİ olmalı!
    const mar = calculateDuesState(apartments, startPeriods, payments, [], [], 0, '2027-03', 1500, [], '2026-12');
    const d1Mar = mar.apartmentSummaries.find((s) => s.apartment.id === 'a1')!;
    expect(d1Mar.status).toBe('unpaid');
    expect(d1Mar.monthlyBreakdown.find((b) => b.monthKey === '2026-12')?.status).toBe('paid');
    expect(d1Mar.monthlyBreakdown.find((b) => b.monthKey === '2027-01')?.status).toBe('paid');
    expect(d1Mar.monthlyBreakdown.find((b) => b.monthKey === '2027-02')?.status).toBe('unpaid');
    expect(d1Mar.monthlyBreakdown.find((b) => b.monthKey === '2027-03')?.status).toBe('unpaid');
    // Geleceğe göz atarken henüz gelmemiş aylar gecikmiş borç sayılmamalı (2026-12 ödendi -> borç 0)
    expect(d1Mar.totalDebtUpToMonth).toBe(0);
  });

  it('does not pull payments backward when browsing months before tracking start', () => {
    const startPeriods: MonthlyPeriod[] = [{ monthKey: '2026-12', duesAmount: 1500 }];
    const payments: Payment[] = [
      { id: 'p1', apartmentId: 'a1', amount: 1500, paymentDate: '2026-12-05', method: 'havale', targetMonthKey: '2026-12', createdAt: '2026-12-05T10:00:00Z' },
    ];

    const past = calculateDuesState(apartments, startPeriods, payments, [], [], 0, '2026-08', 1500, [], '2026-12');
    expect(past.isBeforeTrackingStart).toBe(true);
    expect(past.trackingStartMonthKey).toBe('2026-12');
    expect(past.cash.monthExpected).toBe(0);
    expect(past.cash.monthCollected).toBe(0);

    const d1Past = past.apartmentSummaries.find((s) => s.apartment.id === 'a1')!;
    expect(d1Past.totalDebtUpToMonth).toBe(0);
    expect(d1Past.monthlyBreakdown.find((b) => b.monthKey === '2026-12')?.status).toBe('paid');
  });

  it('marks extra charge completed when all apartments have paid and keeps cash balance intact', () => {
    const extraCharges: ExtraCharge[] = [
      { id: 'ec1', title: 'Asansör Tamir', amountPerApartment: 500, dueDate: '2026-12-25', isActive: true, createdAt: '2026-12-01T10:00:00Z' },
    ];
    const payments: Payment[] = [
      { id: 'p1', apartmentId: 'a1', amount: 500, paymentDate: '2026-12-02', method: 'havale', extraChargeId: 'ec1', createdAt: '2026-12-02T10:00:00Z' },
      { id: 'p2', apartmentId: 'a2', amount: 500, paymentDate: '2026-12-03', method: 'havale', extraChargeId: 'ec1', createdAt: '2026-12-03T10:00:00Z' },
      { id: 'p3', apartmentId: 'a3', amount: 500, paymentDate: '2026-12-04', method: 'havale', extraChargeId: 'ec1', createdAt: '2026-12-04T10:00:00Z' },
    ];

    const res = calculateDuesState(apartments, periods, payments, [], [], 1000, '2026-12', 1500, extraCharges, '2026-12');
    expect(res.extraSummaries[0].isCompleted).toBe(true);
    expect(res.cash.currentCashBalance).toBe(2500);
    // Tamamlanan ekstra ödeme daire borç dökümünden otomatik kalkmalı
    expect(res.apartmentSummaries[0].extraBreakdown).toHaveLength(0);
    expect(res.apartmentSummaries[0].extraDebtTotal).toBe(0);
  });
});
