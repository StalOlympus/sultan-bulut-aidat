import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  CheckCircle2,
  Clock,
  AlertCircle,
  Star,
  Plus,
  X,
  Trash2,
  FileImage,
  Upload,
} from 'lucide-react';
import {
  ApartmentDuesSummary,
  CalculatedDuesState,
  Payment,
  PaymentMethod,
  SessionRole,
  SiteSettings,
} from '../types';
import {
  formatApartmentLabel,
  formatDateTR,
  formatIbanPretty,
  formatMonthLabel,
  formatShortMonthLabel,
  formatTRY,
  getTodayISO,
} from '../lib/turkish';

interface DuesTabProps {
  role: SessionRole;
  settings: SiteSettings;
  calc: CalculatedDuesState;
  payments: Payment[];
  pinnedApartmentId: string | null;
  onPinApartment: (id: string | null) => void;
  onChangeMonth: (delta: number) => void;
  onGoToUpload: (apartmentId: string) => void;
  onCopyText: (text: string, label: string) => void;
  onAddPayment: (payment: {
    apartmentId: string;
    amount: number;
    paymentDate: string;
    method: PaymentMethod;
    targetMonthKey: string | null;
    payerName: string;
    note: string;
  }) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onViewReceipt: (blobId: string, title: string) => void;
}

export const DuesTab: React.FC<DuesTabProps> = ({
  role,
  settings,
  calc,
  payments,
  pinnedApartmentId,
  onPinApartment,
  onChangeMonth,
  onGoToUpload,
  onCopyText,
  onAddPayment,
  onDeletePayment,
  onViewReceipt,
}) => {
  const [blockFilter, setBlockFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [selectedSummary, setSelectedSummary] = useState<ApartmentDuesSummary | null>(null);
  const [quickPayTarget, setQuickPayTarget] = useState<ApartmentDuesSummary | null>(null);

  // Hızlı ödeme formu
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payMethod, setPayMethod] = useState<PaymentMethod>('nakit');
  const [payTargetMonth, setPayTargetMonth] = useState<string>(calc.selectedMonthKey);
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  const blocks = useMemo(() => {
    const set = new Set<string>();
    for (const s of calc.apartmentSummaries) {
      if (s.apartment.block?.trim()) set.add(s.apartment.block.trim().toUpperCase());
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'tr-TR'));
  }, [calc.apartmentSummaries]);

  const pinnedSummary = useMemo(
    () => calc.apartmentSummaries.find((s) => s.apartment.id === pinnedApartmentId) || null,
    [calc.apartmentSummaries, pinnedApartmentId]
  );

  const filteredList = useMemo(() => {
    return calc.apartmentSummaries.filter((s) => {
      if (blockFilter !== 'ALL' && (s.apartment.block || '').toUpperCase() !== blockFilter) {
        return false;
      }
      if (statusFilter === 'unpaid' && s.status === 'paid') return false;
      if (statusFilter === 'paid' && s.status !== 'paid') return false;
      return true;
    });
  }, [calc.apartmentSummaries, blockFilter, statusFilter]);

  const openQuickPay = (summary: ApartmentDuesSummary) => {
    setQuickPayTarget(summary);
    const suggested =
      summary.remainingAmount > 0 ? summary.remainingAmount : summary.dueAmount || settings.defaultDuesAmount;
    setPayAmount(String(suggested));
    setPayDate(getTodayISO());
    setPayMethod('nakit');
    setPayTargetMonth(calc.selectedMonthKey);
    setPayNote('Elden / nakit teslim');
  };

  const submitQuickPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPayTarget) return;
    const amt = Number(payAmount.replace(',', '.'));
    if (!Number.isFinite(amt) || amt <= 0) return;
    setSavingPay(true);
    try {
      await onAddPayment({
        apartmentId: quickPayTarget.apartment.id,
        amount: amt,
        paymentDate: payDate,
        method: payMethod,
        targetMonthKey: payTargetMonth === 'AUTO' ? null : payTargetMonth,
        payerName: quickPayTarget.apartment.residentName || '',
        note: payNote.trim(),
      });
      setQuickPayTarget(null);
    } finally {
      setSavingPay(false);
    }
  };

  const selectedAptPayments = useMemo(() => {
    if (!selectedSummary) return [];
    return payments
      .filter((p) => p.apartmentId === selectedSummary.apartment.id)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [payments, selectedSummary]);

  const activeModalSummary = selectedSummary
    ? calc.apartmentSummaries.find((s) => s.apartment.id === selectedSummary.apartment.id) ||
      selectedSummary
    : null;

  const ibanPretty = formatIbanPretty(settings.iban);

  return (
    <div className="space-y-4">
      {/* Ay Seçici */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E2DFD7] bg-white p-2 shadow-2xs">
        <button
          type="button"
          onClick={() => onChangeMonth(-1)}
          aria-label="Önceki ay"
          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl bg-[#F8F7F4] text-[#182230] hover:bg-[#EFECE5]"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <div className="text-center">
          <div className="text-lg font-extrabold text-[#182230]">
            {formatMonthLabel(calc.selectedMonthKey)}
          </div>
          <div className="text-xs font-medium text-[#526071]">
            Aylık Sabit Aidat:{' '}
            <strong className="text-[#0F4C5C] tabular-nums">
              {formatTRY(calc.apartmentSummaries[0]?.dueAmount ?? settings.defaultDuesAmount)}
            </strong>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChangeMonth(1)}
          aria-label="Sonraki ay"
          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl bg-[#F8F7F4] text-[#182230] hover:bg-[#EFECE5]"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {/* Kasa ve Tahsilat Özeti */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-[#E2DFD7] bg-[#0F4C5C] p-3.5 text-white shadow-xs">
          <div className="text-[11px] font-semibold text-white/80">Güncel Kasa</div>
          <div className="mt-1 text-base font-extrabold tabular-nums sm:text-lg">
            {formatTRY(calc.cash.currentCashBalance)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-[#526071]">Bu Ay Toplanan</div>
          <div className="mt-1 text-base font-extrabold text-[#15803D] tabular-nums sm:text-lg">
            {formatTRY(calc.cash.monthCollected)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-[#526071]">Ödeyen Daire</div>
          <div className="mt-1 text-base font-extrabold text-[#182230] tabular-nums sm:text-lg">
            {calc.cash.paidCount} / {calc.apartmentSummaries.length}
          </div>
          {calc.cash.unpaidCount + calc.cash.partialCount > 0 && (
            <div className="text-[10px] font-bold text-[#B91C1C]">
              {calc.cash.unpaidCount + calc.cash.partialCount} bekliyor
            </div>
          )}
        </div>
      </div>

      {/* Sabitlenen "Benim Dairem" Kartı */}
      {pinnedSummary && (
        <div className="rounded-2xl border-2 border-[#0F4C5C] bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1 rounded-full bg-[#0F4C5C]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0F4C5C]">
                <Star className="h-3.5 w-3.5 fill-current" />
                Benim Dairem
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-[#182230]">
                {formatApartmentLabel(pinnedSummary.apartment)} —{' '}
                {role === 'admin'
                  ? pinnedSummary.apartment.residentName || pinnedSummary.apartment.residentInitials
                  : pinnedSummary.apartment.residentInitials}
              </div>
            </div>
            <StatusBadge status={pinnedSummary.status} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F7F4] px-3.5 py-2.5 text-sm">
            <div>
              <span className="text-[#526071]">Toplam Borç: </span>
              <strong
                className={`tabular-nums ${
                  pinnedSummary.totalDebtUpToMonth > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {pinnedSummary.totalDebtUpToMonth > 0
                  ? formatTRY(pinnedSummary.totalDebtUpToMonth)
                  : 'Borcu yok'}
              </strong>
              {pinnedSummary.advanceCredit > 0 && (
                <span className="ml-2 text-xs font-bold text-[#15803D]">
                  (+{formatTRY(pinnedSummary.advanceCredit)} peşin)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onPinApartment(null)}
              className="text-xs font-bold text-[#526071] underline hover:text-[#182230]"
            >
              Sabitlemeyi Kaldır
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onGoToUpload(pinnedSummary.apartment.id)}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F4C5C] px-4 text-sm font-bold text-white hover:bg-[#0B3A46]"
            >
              <Upload className="h-4 w-4" />
              <span>Dekont Gönder</span>
            </button>
            {ibanPretty && (
              <button
                type="button"
                onClick={() => onCopyText(settings.iban.replace(/\s+/g, ''), 'Site IBAN numarası')}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-4 text-sm font-bold text-[#182230] hover:bg-[#EFECE5]"
              >
                <Copy className="h-4 w-4" />
                <span>IBAN Kopyala</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Site IBAN Kartı (Benim Dairem sabitli değilse de kolay görünür) */}
      {ibanPretty && !pinnedSummary && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2DFD7] bg-white px-4 py-3 shadow-2xs">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#526071]">
              {settings.bankName || 'Site Banka Hesabı'} • {settings.accountHolder || settings.siteName}
            </div>
            <div className="mt-0.5 truncate text-sm font-extrabold tracking-wide text-[#182230] tabular-nums">
              {ibanPretty}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCopyText(settings.iban.replace(/\s+/g, ''), 'Site IBAN numarası')}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#0F4C5C]/10 px-3.5 text-sm font-bold text-[#0F4C5C] hover:bg-[#0F4C5C]/20"
          >
            <Copy className="h-4 w-4" />
            <span>IBAN Kopyala</span>
          </button>
        </div>
      )}

      {/* Filtreler */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all' as const, label: `Tümü (${calc.apartmentSummaries.length})` },
            {
              key: 'unpaid' as const,
              label: `Ödemeyenler (${calc.cash.unpaidCount + calc.cash.partialCount})`,
            },
            { key: 'paid' as const, label: `Ödeyenler (${calc.cash.paidCount})` },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold transition ${
                statusFilter === f.key
                  ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white'
                  : 'border-[#E2DFD7] bg-white text-[#182230] hover:bg-[#F8F7F4]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {blocks.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setBlockFilter('ALL')}
              className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold ${
                blockFilter === 'ALL'
                  ? 'border-[#0F4C5C] bg-[#0F4C5C]/10 text-[#0F4C5C]'
                  : 'border-[#E2DFD7] bg-white text-[#526071]'
              }`}
            >
              Tüm Bloklar
            </button>
            {blocks.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBlockFilter(b)}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold ${
                  blockFilter === b
                    ? 'border-[#0F4C5C] bg-[#0F4C5C]/10 text-[#0F4C5C]'
                    : 'border-[#E2DFD7] bg-white text-[#526071]'
                }`}
              >
                {b} Blok
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Daire Listesi */}
      <div className="space-y-2.5">
        {filteredList.length === 0 ? (
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-center text-sm font-medium text-[#526071]">
            Bu filtreye uygun daire bulunamadı.
          </div>
        ) : (
          filteredList.map((s) => {
            const displayName =
              role === 'admin'
                ? s.apartment.residentName || 'İsim girilmedi'
                : s.apartment.residentInitials;
            return (
              <div
                key={s.apartment.id}
                className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 shadow-2xs transition hover:border-[#0F4C5C]/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSummary(s)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-extrabold tabular-nums ${
                        s.status === 'paid'
                          ? 'bg-[#15803D]/12 text-[#15803D]'
                          : s.status === 'partial'
                          ? 'bg-[#B45309]/12 text-[#B45309]'
                          : 'bg-[#B91C1C]/12 text-[#B91C1C]'
                      }`}
                    >
                      {s.apartment.block ? `${s.apartment.block}${s.apartment.number}` : s.apartment.number}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-base font-extrabold text-[#182230]">
                          {formatApartmentLabel(s.apartment)}
                        </span>
                        {pinnedApartmentId === s.apartment.id && (
                          <Star className="h-4 w-4 fill-amber-400 text-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[#526071]">
                        <span className="font-semibold text-[#182230]/80">{displayName}</span>
                        {s.status === 'partial' && (
                          <span className="font-bold text-[#B45309] tabular-nums">
                            • {formatTRY(s.paidAmount)} ödendi, {formatTRY(s.remainingAmount)} kaldı
                          </span>
                        )}
                        {s.totalDebtUpToMonth > s.remainingAmount + 1 && (
                          <span className="font-bold text-[#B91C1C] tabular-nums">
                            • Geçmiş dahil toplam {formatTRY(s.totalDebtUpToMonth)}
                          </span>
                        )}
                        {s.advanceCredit > 0 && (
                          <span className="font-bold text-[#15803D] tabular-nums">
                            • +{formatTRY(s.advanceCredit)} peşin
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <StatusBadge status={s.status} />
                    {s.hasPendingReceipt && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        <Clock className="h-3 w-3" />
                        Onay Bekliyor
                      </span>
                    )}
                  </div>
                </div>

                {role === 'admin' && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#F0EDE6] pt-2.5">
                    <button
                      type="button"
                      onClick={() => openQuickPay(s)}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#15803D]/10 px-3.5 text-xs font-extrabold text-[#15803D] hover:bg-[#15803D]/20"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Nakit / Ödeme Ekle</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedSummary(s)}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#F8F7F4] px-3.5 text-xs font-bold text-[#182230] border border-[#E2DFD7] hover:bg-[#EFECE5]"
                    >
                      Detay & Geçmiş
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Daire Detay Modalı */}
      {activeModalSummary && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setSelectedSummary(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2DFD7] px-5 py-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#182230]">
                  {formatApartmentLabel(activeModalSummary.apartment)}
                </h3>
                <p className="text-sm font-medium text-[#526071]">
                  {role === 'admin'
                    ? activeModalSummary.apartment.residentName || 'İsim girilmedi'
                    : `Sakin: ${activeModalSummary.apartment.residentInitials}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSummary(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4] text-[#182230]"
                aria-label="Kapat"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Benim Dairem Butonu */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onPinApartment(
                      pinnedApartmentId === activeModalSummary.apartment.id
                        ? null
                        : activeModalSummary.apartment.id
                    )
                  }
                  className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold ${
                    pinnedApartmentId === activeModalSummary.apartment.id
                      ? 'border-amber-400 bg-amber-50 text-amber-900'
                      : 'border-[#0F4C5C] bg-[#0F4C5C]/5 text-[#0F4C5C]'
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${
                      pinnedApartmentId === activeModalSummary.apartment.id ? 'fill-amber-400' : ''
                    }`}
                  />
                  <span>
                    {pinnedApartmentId === activeModalSummary.apartment.id
                      ? 'Benim Dairem (Sabitli)'
                      : 'Benim Dairem Yap'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = activeModalSummary.apartment.id;
                    setSelectedSummary(null);
                    onGoToUpload(id);
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 text-sm font-bold text-white"
                >
                  <Upload className="h-4 w-4" />
                  <span>Dekont Yükle</span>
                </button>
              </div>

              {/* Aylık Döküm */}
              <div>
                <h4 className="mb-2 text-sm font-extrabold text-[#182230]">Ay Bazlı Aidat Durumu</h4>
                <div className="space-y-1.5">
                  {[...activeModalSummary.monthlyBreakdown].reverse().map((b) => (
                    <div
                      key={b.monthKey}
                      className="flex items-center justify-between rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-3.5 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-bold text-[#182230]">
                          {formatShortMonthLabel(b.monthKey)}
                        </span>
                        <span className="ml-2 text-xs text-[#526071] tabular-nums">
                          ({formatTRY(b.paidAmount)} / {formatTRY(b.dueAmount)})
                        </span>
                      </div>
                      <StatusBadge status={b.status} compact />
                    </div>
                  ))}
                </div>
              </div>

              {/* Ödeme Geçmişi */}
              <div>
                <h4 className="mb-2 text-sm font-extrabold text-[#182230]">Kayıtlı Ödemeler</h4>
                {selectedAptPayments.length === 0 ? (
                  <p className="text-sm text-[#526071]">Henüz kayıtlı ödeme yok.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedAptPayments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E2DFD7] bg-white px-3.5 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-[#15803D] tabular-nums">
                            {formatTRY(p.amount)}
                            <span className="ml-2 rounded-md bg-[#F8F7F4] px-1.5 py-0.5 text-[10px] font-bold text-[#526071]">
                              {p.method === 'nakit'
                                ? 'Nakit'
                                : p.method === 'ekstre'
                                ? 'Ekstre'
                                : 'Havale'}
                            </span>
                          </div>
                          <div className="text-xs text-[#526071]">
                            {formatDateTR(p.paymentDate)}
                            {p.note ? ` • ${p.note}` : ''}
                          </div>
                        </div>
                        {role === 'admin' && (
                          <div className="flex shrink-0 items-center gap-1">
                            {p.receiptBlobId && (
                              <button
                                type="button"
                                onClick={() =>
                                  onViewReceipt(
                                    p.receiptBlobId!,
                                    `${formatApartmentLabel(activeModalSummary.apartment)} Dekont`
                                  )
                                }
                                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8F7F4] text-[#0F4C5C] border border-[#E2DFD7]"
                                title="Dekontu gör"
                              >
                                <FileImage className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Bu ödeme kaydını silmek istediğinize emin misiniz?')) {
                                  void onDeletePayment(p.id);
                                }
                              }}
                              className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#B91C1C]"
                              title="Ödemeyi sil"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Yönetici Hızlı Nakit / Ödeme Ekleme Modalı */}
      {quickPayTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setQuickPayTarget(null)}
        >
          <form
            onSubmit={submitQuickPay}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#182230]">Ödeme Kaydet</h3>
                <p className="text-sm text-[#526071]">
                  {formatApartmentLabel(quickPayTarget.apartment)} •{' '}
                  {quickPayTarget.apartment.residentName || quickPayTarget.apartment.residentInitials}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickPayTarget(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">Tutar (₺)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-base font-bold text-[#182230]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">Tarih</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold text-[#182230]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">Ödeme Şekli</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold text-[#182230]"
                >
                  <option value="nakit">Nakit (Elden)</option>
                  <option value="havale">Havale / EFT / FAST</option>
                  <option value="ekstre">Banka Ekstresi</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">Hangi Ay İçin?</label>
                <select
                  value={payTargetMonth}
                  onChange={(e) => setPayTargetMonth(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold text-[#182230]"
                >
                  <option value={calc.selectedMonthKey}>
                    {formatShortMonthLabel(calc.selectedMonthKey)}
                  </option>
                  <option value="AUTO">Otomatik (Eski Borçtan)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#526071]">Not (İsteğe Bağlı)</label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Örn: Elden teslim alındı"
                className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm text-[#182230]"
              />
            </div>

            <button
              type="submit"
              disabled={savingPay}
              className="min-h-[52px] w-full rounded-2xl bg-[#15803D] text-base font-bold text-white shadow-xs hover:bg-[#116831] disabled:opacity-50"
            >
              {savingPay ? 'Kaydediliyor...' : 'Ödemeyi Kaydet'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export const StatusBadge: React.FC<{ status: 'paid' | 'partial' | 'unpaid'; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  if (status === 'paid') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full bg-[#15803D] font-extrabold text-white ${
          compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        ÖDENDİ
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full bg-[#B45309] font-extrabold text-white ${
          compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
        }`}
      >
        <Clock className="h-3.5 w-3.5" />
        KISMİ
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-[#B91C1C] font-extrabold text-white ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
    >
      <AlertCircle className="h-3.5 w-3.5" />
      ÖDENMEDİ
    </span>
  );
};
