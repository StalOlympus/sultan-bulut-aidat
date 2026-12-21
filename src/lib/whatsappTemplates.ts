import { CalculatedDuesState, Expense, SiteSettings } from '../types';
import { formatIbanPretty, formatMonthLabel, formatTRY } from './turkish';

export function buildMonthlySummaryMessage(
  settings: SiteSettings,
  calc: CalculatedDuesState,
  monthExpenses: Expense[]
): string {
  const monthLabel = formatMonthLabel(calc.selectedMonthKey);
  const { cash, apartmentSummaries } = calc;

  const paidExp = monthExpenses.filter((e) => e.isPaid);
  const unpaidExp = monthExpenses.filter((e) => !e.isPaid);

  const lines: string[] = [
    `*${settings.siteName} — ${monthLabel} Aidat ve Gider Özeti*`,
    '',
    `• Toplam Daire: ${apartmentSummaries.length}`,
    `• Ödeyen: ${cash.paidCount} | Kısmi: ${cash.partialCount} | Ödemeyen: ${cash.unpaidCount}`,
    `• Bu Ay Toplanan: ${formatTRY(cash.monthCollected)}`,
    `• Güncel Kasa Bakiyesi: ${formatTRY(cash.currentCashBalance)}`,
  ];

  if (paidExp.length > 0) {
    lines.push('', '*Ödenen Giderler:*');
    paidExp.forEach((e) => lines.push(`• ${e.title}: ${formatTRY(e.amount)} (Ödendi)`));
  }

  if (unpaidExp.length > 0) {
    lines.push('', '*Ödenmemiş Giderler:*');
    unpaidExp.forEach((e) => lines.push(`• ${e.title}: ${formatTRY(e.amount)} (Bekliyor)`));
  }

  const shareUrl = settings.siteShareUrl || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  if (shareUrl) {
    lines.push('', `Detaylı liste için: ${shareUrl}`);
  }

  return lines.join('\n');
}

export function buildReminderMessage(
  settings: SiteSettings,
  monthKey: string,
  duesAmount: number
): string {
  const monthLabel = formatMonthLabel(monthKey);
  const ibanPretty = formatIbanPretty(settings.iban);
  const lines: string[] = [
    `*${settings.siteName} — ${monthLabel} Aidat Hatırlatması*`,
    '',
    `Değerli sakinlerimiz, ${monthLabel} ayı aidat tutarı *${formatTRY(duesAmount)}* olup son ödeme tarihi ayın *${settings.dueDayOfMonth}.* günüdür.`,
  ];

  if (ibanPretty) {
    lines.push('', `Banka: ${settings.bankName || '-'}`);
    lines.push(`Alıcı: ${settings.accountHolder || settings.siteName}`);
    lines.push(`IBAN: ${ibanPretty}`);
    lines.push('Açıklama kısmına daire numaranızı yazmayı unutmayınız.');
  }

  const shareUrl = settings.siteShareUrl || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
  if (shareUrl) {
    lines.push('', `Ödeme durumunu görmek veya dekont göndermek için: ${shareUrl}`);
  }

  return lines.join('\n');
}

export function openWhatsAppShare(text: string): void {
  const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}
