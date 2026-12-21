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
import { getCurrentMonthKey, monthKeyFromDate, shiftMonthKey, sortApartments } from './turkish';

const EPS = 0.005;

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function buildContiguousMonths(startMonth: string, endMonth: string): string[] {
  const result: string[] = [];
  if (endMonth < startMonth) return result;
  let cur = startMonth;
  let guard = 0;
  while (cur <= endMonth && guard < 240) {
    result.push(cur);
    cur = shiftMonthKey(cur, 1);
    guard += 1;
  }
  return result;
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
  extraCharges: ExtraCharge[] = [],
  referenceMonthKey?: string
): CalculatedDuesState {
  const todayMonthKey = referenceMonthKey || getCurrentMonthKey();
  const activeApartments = sortApartments(apartments.filter((a) => a.isActive));
  const activeExtras = [...extraCharges]
    .filter((ec) => ec.isActive !== false)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt));

  // Tüm kayıtlı dönemleri haritala
  const periodMap = new Map<string, MonthlyPeriod>();
  for (const p of periods) {
    periodMap.set(p.monthKey, p);
  }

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

  const trackedMonthCandidates: string[] = [];
  let maxMonthCandidate = todayMonthKey;

  for (const p of periods) {
    trackedMonthCandidates.push(p.monthKey);
    if (p.monthKey > maxMonthCandidate) maxMonthCandidate = p.monthKey;
  }

  for (const pay of payments) {
    const amt = round2(pay.amount);
    if (amt <= 0) continue;
    totalCollected = round2(totalCollected + amt);

    if (pay.extraChargeId) {
      const key = `${pay.extraChargeId}::${pay.apartmentId}`;
      extraPaidByKey.set(key, round2((extraPaidByKey.get(key) || 0) + amt));
      continue;
    }

    const payMonth = pay.targetMonthKey || monthKeyFromDate(pay.paymentDate);
    if (/^\d{4}-\d{2}$/.test(payMonth)) {
      trackedMonthCandidates.push(payMonth);
      if (payMonth > maxMonthCandidate) maxMonthCandidate = payMonth;
    }

    const list = duesPaymentsByApt.get(pay.apartmentId) || [];
    list.push(pay);
    duesPaymentsByApt.set(pay.apartmentId, list);
  }

  // Takip başlangıç ayı: SADECE gerçek dönem/ödeme verilerine göre belirlenir.
  // selectedMonthKey geçmişe göz atarken takip başlangıcını ASLA geriye çekmez!
  const trackingStartMonthKey =
    trackedMonthCandidates.length > 0
      ? trackedMonthCandidates.sort()[0]
      : todayMonthKey;

  const isBeforeTrackingStart = selectedMonthKey < trackingStartMonthKey;

  if (!isBeforeTrackingStart && selectedMonthKey > maxMonthCandidate) {
    maxMonthCandidate = selectedMonthKey;
  }

  // Kesintisiz aylık zaman çizelgesi (ara aylar ASLA atlanmaz)
  const monthKeys = buildContiguousMonths(trackingStartMonthKey, maxMonthCandidate);
  let lastKnownDues = Math.max(0, round2(defaultDuesAmount));
  const timelinePeriods: MonthlyPeriod[] = monthKeys.map((mk) => {
    const found = periodMap.get(mk);
    if (found) {
      lastKnownDues = Math.max(0, round2(found.duesAmount));
      return { ...found, duesAmount: lastKnownDues };
    }
    return { monthKey: mk, duesAmount: lastKnownDues };
  });

  const selectedPeriod = timelinePeriods.find((p) => p.monthKey === selectedMonthKey);
  const selectedMonthDueDefault = isBeforeTrackingStart
    ? 0
    : selectedPeriod
    ? selectedPeriod.duesAmount
    : Math.max(0, round2(defaultDuesAmount));

  // Ekstra ödemelerin özetleri (tüm daireler ödeyince isCompleted = true)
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

    const isCompleted =
      activeApartments.length > 0 && ecUnpaidCount === 0 && ecPartialCount === 0;

    return {
      extraCharge: ec,
      totalExpected,
      totalCollected: ecCollected,
      paidCount: ecPaidCount,
      partialCount: ecPartialCount,
      unpaidCount: ecUnpaidCount,
      isCompleted,
      apartments: aptStatuses,
    };
  });

  // Henüz tamamlanmamış aktif ekstra ödemeler (daire özetinde/borcunda gösterilir)
  const openExtraSummaries = extraSummaries.filter((es) => !es.isCompleted);

  // Her daire için aylık aidat bakiyelerini hesapla
  const apartmentSummaries: ApartmentDuesSummary[] = [];
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;
  let monthExpected = 0;
  let monthCollected = 0;

  // Gelecek aya göz atarken henüz gelmemiş aylar geçmiş borç sayılmaz
  const debtCutoffMonth =
    selectedMonthKey < todayMonthKey ? selectedMonthKey : todayMonthKey;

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

    // 1. Aşama: Hedef ayı belirtilmiş ödemeler (kesintisiz çizelgede her ay zaten mevcut!)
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

    const selectedBreakdown: ApartmentMonthBreakdown = isBeforeTrackingStart
      ? {
          monthKey: selectedMonthKey,
          dueAmount: 0,
          paidAmount: 0,
          remainingAmount: 0,
          status: 'paid',
        }
      : monthlyBreakdown.find((b) => b.monthKey === selectedMonthKey) || {
          monthKey: selectedMonthKey,
          dueAmount: selectedMonthDueDefault,
          paidAmount: 0,
          remainingAmount: selectedMonthDueDefault,
          status: selectedMonthDueDefault <= EPS ? 'paid' : 'unpaid',
        };

    // Seçili aya (ve en fazla bugüne) kadar toplam borç ve ödenmemiş ay sayısı
    let totalDebtUpToMonth = 0;
    let unpaidMonthsCount = 0;
    let futureAppliedFromSelected = 0;

    for (const b of monthlyBreakdown) {
      if (!isBeforeTrackingStart && b.monthKey <= debtCutoffMonth) {
        totalDebtUpToMonth = round2(totalDebtUpToMonth + b.remainingAmount);
        if (b.remainingAmount > EPS) unpaidMonthsCount += 1;
      }
      if (!isBeforeTrackingStart && b.monthKey > selectedMonthKey) {
        futureAppliedFromSelected = round2(futureAppliedFromSelected + b.paidAmount);
      }
    }

    // Seçili ay sonrası için peşin/fazla bakiye = gelecek aylara uygulanmış ödeme + artan havuz
    const advanceCredit = isBeforeTrackingStart
      ? 0
      : round2(futureAppliedFromSelected + (fifoPool > EPS ? fifoPool : 0));

    // Dairenin henüz tamamlanmamış ekstra ödeme kırılımı
    const extraBreakdown: ApartmentExtraBreakdown[] = openExtraSummaries.map((es) => {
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

    if (!isBeforeTrackingStart) {
      monthExpected = round2(monthExpected + selectedBreakdown.dueAmount);
      monthCollected = round2(monthCollected + selectedBreakdown.paidAmount);
      if (selectedBreakdown.status === 'paid') paidCount += 1;
      else if (selectedBreakdown.status === 'partial') partialCount += 1;
      else unpaidCount += 1;
    }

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
      advanceCredit,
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
    trackingStartMonthKey,
    isBeforeTrackingStart,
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
