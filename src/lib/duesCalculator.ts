import {
  Apartment,
  ApartmentDuesSummary,
  ApartmentExtraBreakdown,
  ApartmentMonthBreakdown,
  CalculatedDuesState,
  DuesStatus,
  Expense,
  ExtraCharge,
  ExtraChargeApartmentStatus,
  ExtraChargeSummary,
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
  defaultDuesAmount = 0,
  extraCharges: ExtraCharge[] = []
): CalculatedDuesState {
  const activeApartments = sortApartments(apartments.filter((a) => a.isActive));
  const activeExtras = [...extraCharges]
    .filter((ec) => ec.isActive !== false)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt));

  // Tüm dönemleri kronolojik sırala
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

  // Onay bekleyen dekontları aidat / ekstra bazlı say
  const pendingByApt = new Map<string, number>();
  const pendingByExtraApt = new Map<string, number>();
  let totalPendingReceipts = 0;

  for (const r of pendingReceipts) {
    if (r.status !== 'pending') continue;
    totalPendingReceipts += 1;
    if (r.apartmentId) {
      if (r.extraChargeId) {
        const key = `${r.extraChargeId}::${r.apartmentId}`;
        pendingByExtraApt.set(key, (pendingByExtraApt.get(key) || 0) + 1);
      } else {
        pendingByApt.set(r.apartmentId, (pendingByApt.get(r.apartmentId) || 0) + 1);
      }
    }
  }

  // Ödemeleri aylık aidat vs ekstra ödeme olarak ayır (ikisi de kasaya dahildir)
  const duesPaymentsByApt = new Map<string, Payment[]>();
  const extraPaidByKey = new Map<string, number>();
  let totalCollected = 0;
  let monthCollected = 0;

  for (const pay of payments) {
    const amt = round2(pay.amount);
    if (amt <= 0) continue;
    totalCollected = round2(totalCollected + amt);

    if (pay.extraChargeId) {
      const key = `${pay.extraChargeId}::${pay.apartmentId}`;
      extraPaidByKey.set(key, round2((extraPaidByKey.get(key) || 0) + amt));
      continue;
    }

    if (
      pay.targetMonthKey === selectedMonthKey ||
      (!pay.targetMonthKey && pay.paymentDate.startsWith(selectedMonthKey))
    ) {
      monthCollected = round2(monthCollected + amt);
    }
    const list = duesPaymentsByApt.get(pay.apartmentId) || [];
    list.push(pay);
    duesPaymentsByApt.set(pay.apartmentId, list);
  }

  // Ekstra ödemelerin özetleri
  const extraSummaries: ExtraChargeSummary[] = activeExtras.map((ec) => {
    let totalExpected = 0;
    let ecCollected = 0;
    let ecPaidCount = 0;
    let ecPartialCount = 0;
    let ecUnpaidCount = 0;

    const aptStatuses: ExtraChargeApartmentStatus[] = activeApartments.map((apt) => {
      const due = Math.max(0, round2(ec.amountPerApartment));
      const key = `${ec.id}::${apt.id}`;
      const paid = Math.max(0, round2(extraPaidByKey.get(key) || 0));
      const rem = Math.max(0, round2(due - paid));

      let status: DuesStatus = 'unpaid';
      if (due <= EPS || rem <= EPS) status = 'paid';
      else if (paid > EPS) status = 'partial';

      totalExpected = round2(totalExpected + due);
      ecCollected = round2(ecCollected + paid);
      if (status === 'paid') ecPaidCount += 1;
      else if (status === 'partial') ecPartialCount += 1;
      else ecUnpaidCount += 1;

      return {
        apartment: apt,
        dueAmount: due,
        paidAmount: paid,
        remainingAmount: rem,
        status,
        hasPendingReceipt: (pendingByExtraApt.get(key) || 0) > 0,
      };
    });

    return {
      extraCharge: ec,
      totalExpected,
      totalCollected: ecCollected,
      paidCount: ecPaidCount,
      partialCount: ecPartialCount,
      unpaidCount: ecUnpaidCount,
      apartments: aptStatuses,
    };
  });

  // Her daire için aylık aidat bakiyelerini hesapla
  const apartmentSummaries: ApartmentDuesSummary[] = [];
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;
  let monthExpected = 0;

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

    const aptPayments = (duesPaymentsByApt.get(apt.id) || []).sort((a, b) => {
      const dCmp = a.paymentDate.localeCompare(b.paymentDate);
      if (dCmp !== 0) return dCmp;
      return a.createdAt.localeCompare(b.createdAt);
    });

    // 1. Aşama: Hedef ayı belirtilmiş ödemeler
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

    // 2. Aşama: Genel ödemeler + artanlar FIFO olarak en eski ödenmemiş aydan ileriye dağıtılır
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

    let totalDebtUpToMonth = 0;
    let unpaidMonthsCount = 0;
    for (const b of monthlyBreakdown) {
      if (b.monthKey <= selectedMonthKey) {
        totalDebtUpToMonth = round2(totalDebtUpToMonth + b.remainingAmount);
        if (b.remainingAmount > EPS) unpaidMonthsCount += 1;
      }
    }

    // Dairenin ekstra ödeme kırılımı
    const extraBreakdown: ApartmentExtraBreakdown[] = extraSummaries.map((es) => {
      const found = es.apartments.find((x) => x.apartment.id === apt.id);
      return {
        extraChargeId: es.extraCharge.id,
        title: es.extraCharge.title,
        dueAmount: found?.dueAmount ?? es.extraCharge.amountPerApartment,
        paidAmount: found?.paidAmount ?? 0,
        remainingAmount: found?.remainingAmount ?? es.extraCharge.amountPerApartment,
        status: found?.status ?? 'unpaid',
        hasPendingReceipt: found?.hasPendingReceipt ?? false,
      };
    });
    const extraDebtTotal = round2(
      extraBreakdown.reduce((sum, x) => sum + x.remainingAmount, 0)
    );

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
      extraDebtTotal,
      extraBreakdown,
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
    extraSummaries,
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
