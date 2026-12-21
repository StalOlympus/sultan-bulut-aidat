import { AppState, CalculatedDuesState, EXPENSE_CATEGORIES } from '../types';
import { formatApartmentLabel, formatDateTR, formatMonthLabel } from './turkish';

export async function exportSiteToExcel(
  state: AppState,
  calc: CalculatedDuesState
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  // 1) Aidat Durumu sayfası
  const statusRows = calc.apartmentSummaries.map((s) => ({
    Daire: formatApartmentLabel(s.apartment),
    Sakin: s.apartment.residentName || s.apartment.residentInitials,
    'Baş Harf': s.apartment.residentInitials,
    'Dönem Aidatı (₺)': s.dueAmount,
    'Ödenen (₺)': s.paidAmount,
    'Kalan (₺)': s.remainingAmount,
    Durum:
      s.status === 'paid'
        ? 'Ödendi'
        : s.status === 'partial'
        ? 'Kısmi Ödedi'
        : 'Ödemedi',
    'Toplam Borç (₺)': s.totalDebtUpToMonth,
    'Ödenmemiş Ay': s.unpaidMonthsCount,
    'Peşin Fazla (₺)': s.advanceCredit,
  }));
  const wsStatus = XLSX.utils.json_to_sheet(statusRows);
  XLSX.utils.book_append_sheet(wb, wsStatus, 'Aidat Durumu');

  // 2) Ekstra Ödemeler sayfası (varsa)
  if (calc.extraSummaries.length > 0) {
    const extraRows = calc.apartmentSummaries.map((s) => {
      const row: Record<string, string | number> = {
        Daire: formatApartmentLabel(s.apartment),
        Sakin: s.apartment.residentName || s.apartment.residentInitials,
      };
      for (const eb of s.extraBreakdown) {
        row[`${eb.title} (Ödenen ₺)`] = eb.paidAmount;
        row[`${eb.title} (Kalan ₺)`] = eb.remainingAmount;
      }
      row['Toplam Ekstra Borç (₺)'] = s.extraDebtTotal;
      return row;
    });
    const wsExtra = XLSX.utils.json_to_sheet(extraRows);
    XLSX.utils.book_append_sheet(wb, wsExtra, 'Ekstra Ödemeler');
  }

  // 3) Ödemeler sayfası
  const aptMap = new Map(state.apartments.map((a) => [a.id, a]));
  const extraMap = new Map((state.extraCharges || []).map((ec) => [ec.id, ec]));
  const paymentRows = [...state.payments]
    .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
    .map((p) => {
      const apt = aptMap.get(p.apartmentId);
      const ec = p.extraChargeId ? extraMap.get(p.extraChargeId) : null;
      return {
        Tarih: formatDateTR(p.paymentDate),
        Daire: apt ? formatApartmentLabel(apt) : '-',
        Sakin: apt?.residentName || apt?.residentInitials || '-',
        Tür: ec ? `Ekstra: ${ec.title}` : 'Aylık Aidat',
        'Tutar (₺)': p.amount,
        Yöntem: p.method === 'nakit' ? 'Nakit' : p.method === 'ekstre' ? 'Banka Ekstresi' : 'Havale / EFT',
        'Hedef Ay': ec
          ? '-'
          : p.targetMonthKey
          ? formatMonthLabel(p.targetMonthKey)
          : 'Otomatik (Eskiden Yeniye)',
        Gönderen: p.payerName || '-',
        Not: p.note || '',
      };
    });
  const wsPayments = XLSX.utils.json_to_sheet(paymentRows);
  XLSX.utils.book_append_sheet(wb, wsPayments, 'Ödemeler');

  // 3) Giderler sayfası
  const catLabel = new Map(EXPENSE_CATEGORIES.map((c) => [c.key, c.label]));
  const expenseRows = [...state.expenses]
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
    .map((e) => ({
      Ay: formatMonthLabel(e.monthKey),
      Gider: e.title,
      Kategori: catLabel.get(e.category) || e.category,
      'Tutar (₺)': e.amount,
      'Son Ödeme': formatDateTR(e.dueDate),
      Durum: e.isPaid ? 'Ödendi' : 'Ödenmedi',
      'Ödenme Tarihi': e.paidDate ? formatDateTR(e.paidDate) : '-',
      Not: e.note || '',
    }));
  const wsExpenses = XLSX.utils.json_to_sheet(expenseRows);
  XLSX.utils.book_append_sheet(wb, wsExpenses, 'Giderler');

  // 4) Kasa Özeti
  const summaryRows = [
    { Kalem: 'Site Adı', Değer: state.settings.siteName },
    { Kalem: 'Rapor Ayı', Değer: formatMonthLabel(calc.selectedMonthKey) },
    { Kalem: 'Başlangıç Kasa (₺)', Değer: calc.cash.openingCashBalance },
    { Kalem: 'Toplam Tahsilat (₺)', Değer: calc.cash.totalCollected },
    { Kalem: 'Toplam Ödenen Gider (₺)', Değer: calc.cash.totalPaidExpenses },
    { Kalem: 'Toplam Bekleyen Gider (₺)', Değer: calc.cash.totalUnpaidExpenses },
    { Kalem: 'Güncel Kasa Bakiyesi (₺)', Değer: calc.cash.currentCashBalance },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Kasa Özeti');

  const safeMonth = calc.selectedMonthKey.replace(/[^0-9-]/g, '');
  XLSX.writeFile(wb, `site-aidat-rapor-${safeMonth}.xlsx`);
}

export function exportJsonBackup(state: AppState): void {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `site-aidat-yedek-${datePart}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseJsonBackup(text: string): AppState {
  const parsed = JSON.parse(text);
  const data = parsed?.data || parsed;
  if (
    !data ||
    !data.settings ||
    !Array.isArray(data.apartments) ||
    !Array.isArray(data.periods) ||
    !Array.isArray(data.payments) ||
    !Array.isArray(data.expenses)
  ) {
    throw new Error('Geçersiz yedek dosyası formatı.');
  }
  return {
    settings: data.settings,
    apartments: data.apartments,
    periods: data.periods,
    payments: data.payments,
    pendingReceipts: Array.isArray(data.pendingReceipts) ? data.pendingReceipts : [],
    expenseTemplates: Array.isArray(data.expenseTemplates) ? data.expenseTemplates : [],
    expenses: data.expenses,
    extraCharges: Array.isArray(data.extraCharges) ? data.extraCharges : [],
  };
}
