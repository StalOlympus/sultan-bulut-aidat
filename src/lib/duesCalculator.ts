import {
  Apartment,
  ApartmentDuesSummary,
  ApartmentMonthBreakdown,
  CalculatedDuesState,
  DuesStatus,
  Expense,
  MonthlyPeriod,
  Payment,
  PendingReceipt,
} from '../types';
import { sortApartments } from './turkish';

const EPS = 0.005;

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function calculateDuesState(
  apartments: Apartment[],
  periods: MonthlyPeriod[],
  payments: Payment[],
  expenses: Expense[],
  pendingReceipts: PendingReceipt[],
  openingCashBalance: number,
  selectedMonthKey: string,
  defaultDuesAmount = 0
): CalculatedDuesState {
  const activeApartments = sortApartments(apartments.filter((a) => a.isActive));

  // Tüm dönemleri kronolojik sırala (seçili ay dönem listesinde yoksa varsayılan aidatla sanal dahil etme: sadece dönemleri koru)
  const periodMap = new Map<string, MonthlyPeriod>();
  for (const p of periods) {
    periodMap.set(p.monthKey, p);
  }
  const sortedPeriods = [...periodMap.values()].sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );
  const selectedPeriod = periodMap.get(selectedMonthKey);
  const selectedMonthDueDefault = selectedPeriod
    ? selectedPeriod.duesAmount
    : defaultDuesAmount;

  // Onay bekleyen dekontları daire bazlı say
  const pendingByApt = new Map<string, number>();
  let totalPendingReceipts = 0;
  for (const r of pendingReceipts) {
    if (r.status !== 'pending') continue;
    totalPendingReceipts += 1;
    if (r.apartmentId) {
      pendingByApt.set(r.apartmentId, (pendingByApt.get(r.apartmentId) || 0) + 1);
    }
  }

  // Ödemeleri daire bazında grupla ve kronolojik sırala
  const paymentsByApt = new Map<string, Payment[]>();
  let totalCollected = 0;
  let monthCollected = 0;

  for (const pay of payments) {
    const amt = round2(pay.amount);
    if (amt <= 0) continue;
    totalCollected = round2(totalCollected + amt);
    if (
      pay.targetMonthKey === selectedMonthKey ||
      (!pay.targetMonthKey && pay.paymentDate.startsWith(selectedMonthKey))
    ) {
      monthCollected = round2(monthCollected + amt);
    }
    const list = paymentsByApt.get(pay.apartmentId) || [];
    list.push(pay);
    paymentsByApt.set(pay.apartmentId, list);
  }

  // Her daire için dönem bakiyelerini hesapla
  const apartmentSummaries: ApartmentDuesSummary[] = [];
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;
  let monthExpected = 0;

  // Dağıtım için geçerli ay anahtarları listesi (tanımlı dönemler; seçili ay yoksa sona eklenir)
  const timelinePeriods: MonthlyPeriod[] = periodMap.has(selectedMonthKey)
    ? sortedPeriods
    : [...sortedPeriods, { monthKey: selectedMonthKey, duesAmount: selectedMonthDueDefault }].sort(
        (a, b) => a.monthKey.localeCompare(b.monthKey)
      );

  for (const apt of activeApartments) {
    const dueByMonth = new Map<string, number>();
    const paidByMonth = new Map<string, number>();

    for (const p of timelinePeriods) {
      dueByMonth.set(p.monthKey, Math.max(0, round2(p.duesAmount)));
      paidByMonth.set(p.monthKey, 0);
    }

    const aptPayments = (paymentsByApt.get(apt.id) || []).sort((a, b) => {
      const dCmp = a.paymentDate.localeCompare(b.paymentDate);
      if (dCmp !== 0) return dCmp;
      return a.createdAt.localeCompare(b.createdAt);
    });

    // 1. Aşama: Belirli bir hedef ayı olan ödemeleri önce o aya uygula, artanını havuzda tut
    const targetedLeftovers: number[] = [];
    const generalPayments: number[] = [];

    for (const pay of aptPayments) {
      let remaining = round2(pay.amount);
      if (remaining <= 0) continue;

      if (pay.targetMonthKey && dueByMonth.has(pay.targetMonthKey)) {
        const due = dueByMonth.get(pay.targetMonthKey)!;
        const already = paidByMonth.get(pay.targetMonthKey)!;
        const room = Math.max(0, round2(due - already));
        const applied = Math.min(remaining, room);
        paidByMonth.set(pay.targetMonthKey, round2(already + applied));
        remaining = round2(remaining - applied);
        if (remaining > EPS) {
          targetedLeftovers.push(remaining);
        }
      } else {
        generalPayments.push(remaining);
      }
    }

    // 2. Aşama: Genel ödemeleri ve hedef aydan artan tutarları en eski ödenmemiş aydan ileriye FIFO dağıt
    let fifoPool = round2(
      [...generalPayments, ...targetedLeftovers].reduce((sum, x) => sum + x, 0)
    );

    for (const p of timelinePeriods) {
      if (fifoPool <= EPS) break;
      const due = dueByMonth.get(p.monthKey)!;
      const already = paidByMonth.get(p.monthKey)!;
      const room = Math.max(0, round2(due - already));
      if (room <= EPS) continue;
      const applied = Math.min(fifoPool, room);
      paidByMonth.set(p.monthKey, round2(already + applied));
      fifoPool = round2(fifoPool - applied);
    }

    // Ay bazlı kırılım
    const monthlyBreakdown: ApartmentMonthBreakdown[] = timelinePeriods.map((p) => {
      const due = dueByMonth.get(p.monthKey) || 0;
      const paid = Math.min(due, paidByMonth.get(p.monthKey) || 0);
      const rem = Math.max(0, round2(due - paid));
      let status: DuesStatus = 'unpaid';
      if (due <= EPS || rem <= EPS) status = 'paid';
      else if (paid > EPS) status = 'partial';
      return {
        monthKey: p.monthKey,
        dueAmount: due,
        paidAmount: paid,
        remainingAmount: rem,
        status,
      };
    });

    const selectedBreakdown = monthlyBreakdown.find((b) => b.monthKey === selectedMonthKey) || {
      monthKey: selectedMonthKey,
      dueAmount: selectedMonthDueDefault,
      paidAmount: 0,
      remainingAmount: selectedMonthDueDefault,
      status: selectedMonthDueDefault <= EPS ? 'paid' : 'unpaid',
    };

    // Seçili aya kadar (dahil) toplam borç ve ödenmemiş ay sayısı
    let totalDebtUpToMonth = 0;
    let unpaidMonthsCount = 0;
    for (const b of monthlyBreakdown) {
      if (b.monthKey <= selectedMonthKey) {
        totalDebtUpToMonth = round2(totalDebtUpToMonth + b.remainingAmount);
        if (b.remainingAmount > EPS) unpaidMonthsCount += 1;
      }
    }

    monthExpected = round2(monthExpected + selectedBreakdown.dueAmount);
    if (selectedBreakdown.status === 'paid') paidCount += 1;
    else if (selectedBreakdown.status === 'partial') partialCount += 1;
    else unpaidCount += 1;

    const pendingCount = pendingByApt.get(apt.id) || 0;
    apartmentSummaries.push({
      apartment: apt,
      dueAmount: selectedBreakdown.dueAmount,
      paidAmount: selectedBreakdown.paidAmount,
      remainingAmount: selectedBreakdown.remainingAmount,
      status: selectedBreakdown.status,
      hasPendingReceipt: pendingCount > 0,
      pendingCount,
      totalDebtUpToMonth,
      unpaidMonthsCount,
      advanceCredit: fifoPool > EPS ? fifoPool : 0,
      monthlyBreakdown,
    });
  }

  // Giderler & kasa hesabı
  let totalPaidExpenses = 0;
  let totalUnpaidExpenses = 0;
  let monthPaidExpenses = 0;
  let monthUnpaidExpenses = 0;

  for (const exp of expenses) {
    const amt = Math.max(0, round2(exp.amount));
    if (exp.isPaid) {
      totalPaidExpenses = round2(totalPaidExpenses + amt);
      if (exp.monthKey === selectedMonthKey) {
        monthPaidExpenses = round2(monthPaidExpenses + amt);
      }
    } else {
      totalUnpaidExpenses = round2(totalUnpaidExpenses + amt);
      if (exp.monthKey === selectedMonthKey) {
        monthUnpaidExpenses = round2(monthUnpaidExpenses + amt);
      }
    }
  }

  const opening = round2(openingCashBalance);
  const currentCashBalance = round2(opening + totalCollected - totalPaidExpenses);
  const projectedCashBalance = round2(currentCashBalance - totalUnpaidExpenses);

  return {
    selectedMonthKey,
    apartmentSummaries,
    cash: {
      openingCashBalance: opening,
      totalCollected,
      totalPaidExpenses,
      totalUnpaidExpenses,
      currentCashBalance,
      projectedCashBalance,
      monthCollected,
      monthExpected,
      monthPaidExpenses,
      monthUnpaidExpenses,
      paidCount,
      partialCount,
      unpaidCount,
    },
    totalPendingReceipts,
  };
}
