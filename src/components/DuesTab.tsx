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
  Pencil,
} from 'lucide-react';
import {
  ApartmentDuesSummary,
  CalculatedDuesState,
  ExtraCharge,
  ExtraChargeApartmentStatus,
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
  getCurrentMonthKey,
  getTodayISO,
} from '../lib/turkish';

interface DuesTabProps {
  role: SessionRole;
  settings: SiteSettings;
  calc: CalculatedDuesState;
  payments: Payment[];
  extraCharges: ExtraCharge[];
  pinnedApartmentId: string | null;
  onPinApartment: (id: string | null) => void;
  onGoToCurrentMonth: () => void;
  onChangeMonth: (delta: number) => void;
  onGoToUpload: (apartmentId: string, extraChargeId?: string | null) => void;
  onCopyText: (text: string, label: string) => void;
  onAddPayment: (payment: {
    apartmentId: string;
    amount: number;
    paymentDate: string;
    method: PaymentMethod;
    targetMonthKey: string | null;
    extraChargeId: string | null;
    payerName: string;
    note: string;
  }) => Promise<void>;
  onBulkAddPayments: (
    payments: Array<{
      apartmentId: string;
      amount: number;
      paymentDate: string;
      method: PaymentMethod;
      targetMonthKey: string | null;
      extraChargeId: string | null;
      payerName: string;
      note: string;
    }>
  ) => Promise<void>;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onSaveExtraCharge: (extraCharge: {
    id?: string;
    title: string;
    amountPerApartment: number;
    dueDate: string;
    note: string;
    isActive: boolean;
  }) => Promise<void>;
  onDeleteExtraCharge: (extraChargeId: string) => Promise<void>;
  onViewReceipt: (blobId: string, title: string) => void;
}

export const DuesTab: React.FC<DuesTabProps> = ({
  role,
  settings,
  calc,
  payments,
  extraCharges,
  pinnedApartmentId,
  onPinApartment,
  onGoToCurrentMonth,
  onChangeMonth,
  onGoToUpload,
  onCopyText,
  onAddPayment,
  onBulkAddPayments,
  onDeletePayment,
  onSaveExtraCharge,
  onDeleteExtraCharge,
  onViewReceipt,
}) => {
  const [section, setSection] = useState<'monthly' | 'extra'>('monthly');
  const [selectedExtraId, setSelectedExtraId] = useState<string>('');
  const [showCompletedExtras, setShowCompletedExtras] = useState(false);
  const [blockFilter, setBlockFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [selectedSummary, setSelectedSummary] = useState<ApartmentDuesSummary | null>(null);

  // Hızlı ödeme formu
  const [quickPayApt, setQuickPayApt] = useState<{
    apartmentId: string;
    label: string;
    residentLabel: string;
    payerName: string;
    suggestedAmount: number;
    extraChargeId: string | null;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payMethod, setPayMethod] = useState<PaymentMethod>('nakit');
  const [payTargetMonth, setPayTargetMonth] = useState<string>(calc.selectedMonthKey);
  const [payExtraChargeId, setPayExtraChargeId] = useState<string>('');
  const [payCombinedMode, setPayCombinedMode] = useState(false);
  const [splitDuesAmount, setSplitDuesAmount] = useState('');
  const [splitExtraAmounts, setSplitExtraAmounts] = useState<Record<string, string>>({});
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Ekstra ödeme ekle/düzenle formu
  const [ecModalOpen, setEcModalOpen] = useState(false);
  const [editingEc, setEditingEc] = useState<ExtraCharge | null>(null);
  const [ecTitle, setEcTitle] = useState('');
  const [ecAmount, setEcAmount] = useState('');
  const [ecDueDate, setEcDueDate] = useState(getTodayISO());
  const [ecNote, setEcNote] = useState('');
  const [savingEc, setSavingEc] = useState(false);

  const openExtraSummaries = useMemo(
    () => calc.extraSummaries.filter((es) => !es.isCompleted),
    [calc.extraSummaries]
  );
  const completedExtraSummaries = useMemo(
    () => calc.extraSummaries.filter((es) => es.isCompleted),
    [calc.extraSummaries]
  );
  const activeExtraSummaries = openExtraSummaries;
  const activeExtraSummary = useMemo(() => {
    if (activeExtraSummaries.length === 0) return null;
    return (
      activeExtraSummaries.find((s) => s.extraCharge.id === selectedExtraId) ||
      activeExtraSummaries[0]
    );
  }, [activeExtraSummaries, selectedExtraId]);
  const currentCalendarMonth = getCurrentMonthKey();
  const isNotCurrentMonth = calc.selectedMonthKey !== currentCalendarMonth;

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

  const filteredExtraApts = useMemo(() => {
    if (!activeExtraSummary) return [];
    return activeExtraSummary.apartments.filter((s) => {
      if (blockFilter !== 'ALL' && (s.apartment.block || '').toUpperCase() !== blockFilter) {
        return false;
      }
      if (statusFilter === 'unpaid' && s.status === 'paid') return false;
      if (statusFilter === 'paid' && s.status !== 'paid') return false;
      return true;
    });
  }, [activeExtraSummary, blockFilter, statusFilter]);

  const initCombinedFields = (aptId: string) => {
    const aptSum = calc.apartmentSummaries.find((s) => s.apartment.id === aptId);
    const duesRem = aptSum
      ? aptSum.remainingAmount > 0
        ? aptSum.remainingAmount
        : aptSum.dueAmount
      : settings.defaultDuesAmount;
    setSplitDuesAmount(String(duesRem));
    const map: Record<string, string> = {};
    for (const es of openExtraSummaries) {
      const found = es.apartments.find((a) => a.apartment.id === aptId);
      map[es.extraCharge.id] = String(
        found && found.remainingAmount > 0 ? found.remainingAmount : 0
      );
    }
    setSplitExtraAmounts(map);
  };

  const openQuickPay = (summary: ApartmentDuesSummary) => {
    const suggested =
      summary.remainingAmount > 0 ? summary.remainingAmount : summary.dueAmount || settings.defaultDuesAmount;
    setQuickPayApt({
      apartmentId: summary.apartment.id,
      label: formatApartmentLabel(summary.apartment),
      residentLabel: summary.apartment.residentName || summary.apartment.residentInitials,
      payerName: summary.apartment.residentName || '',
      suggestedAmount: suggested,
      extraChargeId: null,
    });
    setPayAmount(String(suggested));
    setPayDate(getTodayISO());
    setPayMethod('nakit');
    setPayTargetMonth(calc.selectedMonthKey);
    setPayExtraChargeId('');
    setPayCombinedMode(false);
    initCombinedFields(summary.apartment.id);
    setPayNote('Elden / nakit teslim');
  };

  const openExtraQuickPay = (item: ExtraChargeApartmentStatus, extraCharge: ExtraCharge) => {
    const suggested = item.remainingAmount > 0 ? item.remainingAmount : extraCharge.amountPerApartment;
    setQuickPayApt({
      apartmentId: item.apartment.id,
      label: formatApartmentLabel(item.apartment),
      residentLabel: item.apartment.residentName || item.apartment.residentInitials,
      payerName: item.apartment.residentName || '',
      suggestedAmount: suggested,
      extraChargeId: extraCharge.id,
    });
    setPayAmount(String(suggested));
    setPayDate(getTodayISO());
    setPayMethod('havale');
    setPayTargetMonth('AUTO');
    setPayExtraChargeId(extraCharge.id);
    setPayCombinedMode(false);
    initCombinedFields(item.apartment.id);
    setPayNote(extraCharge.title);
  };

  const submitQuickPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPayApt) return;
    setSavingPay(true);
    try {
      if (payCombinedMode) {
        const batch: Array<{
          apartmentId: string;
          amount: number;
          paymentDate: string;
          method: PaymentMethod;
          targetMonthKey: string | null;
          extraChargeId: string | null;
          payerName: string;
          note: string;
        }> = [];
        const dAmt = Number(splitDuesAmount.replace(',', '.'));
        if (Number.isFinite(dAmt) && dAmt > 0) {
          batch.push({
            apartmentId: quickPayApt.apartmentId,
            amount: dAmt,
            paymentDate: payDate,
            method: payMethod,
            targetMonthKey: payTargetMonth === 'AUTO' ? null : payTargetMonth,
            extraChargeId: null,
            payerName: quickPayApt.payerName,
            note: payNote.trim() || 'Birleşik ödeme (Aidat)',
          });
        }
        for (const es of openExtraSummaries) {
          const eAmt = Number((splitExtraAmounts[es.extraCharge.id] || '').replace(',', '.'));
          if (Number.isFinite(eAmt) && eAmt > 0) {
            batch.push({
              apartmentId: quickPayApt.apartmentId,
              amount: eAmt,
              paymentDate: payDate,
              method: payMethod,
              targetMonthKey: null,
              extraChargeId: es.extraCharge.id,
              payerName: quickPayApt.payerName,
              note: payNote.trim() || `Birleşik ödeme (${es.extraCharge.title})`,
            });
          }
        }
        if (batch.length === 0) return;
        await onBulkAddPayments(batch);
        setQuickPayApt(null);
        return;
      }

      const amt = Number(payAmount.replace(',', '.'));
      if (!Number.isFinite(amt) || amt <= 0) return;
      const isExtra = Boolean(payExtraChargeId);
      await onAddPayment({
        apartmentId: quickPayApt.apartmentId,
        amount: amt,
        paymentDate: payDate,
        method: payMethod,
        targetMonthKey: isExtra || payTargetMonth === 'AUTO' ? null : payTargetMonth,
        extraChargeId: isExtra ? payExtraChargeId : null,
        payerName: quickPayApt.payerName,
        note: payNote.trim(),
      });
      setQuickPayApt(null);
    } finally {
      setSavingPay(false);
    }
  };

  const openNewExtra = () => {
    setEditingEc(null);
    setEcTitle('');
    setEcAmount('');
    setEcDueDate(getTodayISO());
    setEcNote('');
    setEcModalOpen(true);
  };

  const openEditExtra = (ec: ExtraCharge) => {
    setEditingEc(ec);
    setEcTitle(ec.title);
    setEcAmount(String(ec.amountPerApartment));
    setEcDueDate(ec.dueDate);
    setEcNote(ec.note || '');
    setEcModalOpen(true);
  };

  const submitExtraCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(ecAmount.replace(',', '.'));
    if (!ecTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setSavingEc(true);
    try {
      await onSaveExtraCharge({
        id: editingEc?.id,
        title: ecTitle.trim(),
        amountPerApartment: amt,
        dueDate: ecDueDate || getTodayISO(),
        note: ecNote.trim(),
        isActive: true,
      });
      setEcModalOpen(false);
    } finally {
      setSavingEc(false);
    }
  };

  const selectedAptPayments = useMemo(() => {
    if (!selectedSummary) return [];
    return payments
      .filter((p) => p.apartmentId === selectedSummary.apartment.id)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [payments, selectedSummary]);

  const extraChargeMap = useMemo(
    () => new Map(extraCharges.map((ec) => [ec.id, ec])),
    [extraCharges]
  );

  const activeModalSummary = selectedSummary
    ? calc.apartmentSummaries.find((s) => s.apartment.id === selectedSummary.apartment.id) ||
      selectedSummary
    : null;

  const ibanPretty = formatIbanPretty(settings.iban);

  return (
    <div className="space-y-4">
      {/* Aylık Aidatlar / Ekstra Ödemeler Alt Sekmesi */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E2DFD7] bg-white p-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setSection('monthly')}
          className={`min-h-[46px] rounded-xl text-sm font-extrabold transition ${
            section === 'monthly'
              ? 'bg-[#0F4C5C] text-white'
              : 'text-[#526071] hover:bg-[#F8F7F4]'
          }`}
        >
          Aylık Aidatlar
        </button>
        <button
          type="button"
          onClick={() => setSection('extra')}
          className={`min-h-[46px] rounded-xl text-sm font-extrabold transition ${
            section === 'extra'
              ? 'bg-[#0F4C5C] text-white'
              : 'text-[#526071] hover:bg-[#F8F7F4]'
          }`}
        >
          Ekstra Ödemeler
          {activeExtraSummaries.length > 0 ? ` (${activeExtraSummaries.length})` : ''}
        </button>
      </div>

      {section === 'monthly' ? (
        <>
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
                {calc.isBeforeTrackingStart ? (
                  <span>Takip başlangıcı öncesi</span>
                ) : (
                  <>
                    Aylık Sabit Aidat:{' '}
                    <strong className="text-[#0F4C5C] tabular-nums">
                      {formatTRY(calc.apartmentSummaries[0]?.dueAmount ?? settings.defaultDuesAmount)}
                    </strong>
                  </>
                )}
              </div>
              {isNotCurrentMonth && (
                <button
                  type="button"
                  onClick={onGoToCurrentMonth}
                  className="mt-1 inline-flex items-center rounded-full bg-[#0F4C5C]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0F4C5C] hover:bg-[#0F4C5C]/20"
                >
                  Bugüne Dön
                </button>
              )}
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
                <div className="space-y-0.5">
                  <div>
                    <span className="text-[#526071]">Aidat Borcu: </span>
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
                  {pinnedSummary.extraDebtTotal > 0 && (
                    <div className="text-xs font-bold text-[#B45309] tabular-nums">
                      Ekstra Ödeme Borcu: {formatTRY(pinnedSummary.extraDebtTotal)}
                    </div>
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
                  onClick={() => onGoToUpload(pinnedSummary.apartment.id, null)}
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

          {/* Site IBAN Kartı */}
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
            {calc.isBeforeTrackingStart ? (
              <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6 text-center space-y-2">
                <div className="text-base font-extrabold text-[#182230]">
                  Bu ay için aidat kaydı yok
                </div>
                <p className="text-sm text-[#526071]">
                  Aidat takibi{' '}
                  <strong>{formatMonthLabel(calc.trackingStartMonthKey)}</strong> döneminde
                  başladı. Önceki aylarda borç gösterilmez ve ödemeler geçmişe kaymaz.
                </p>
                <button
                  type="button"
                  onClick={onGoToCurrentMonth}
                  className="mt-1 inline-flex min-h-[44px] items-center rounded-xl bg-[#0F4C5C] px-4 text-xs font-extrabold text-white"
                >
                  Bu Aya Dön ({formatMonthLabel(currentCalendarMonth)})
                </button>
              </div>
            ) : filteredList.length === 0 ? (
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
                                • Geçmiş dahil {formatTRY(s.totalDebtUpToMonth)}
                              </span>
                            )}
                            {s.extraDebtTotal > 0 && (
                              <span className="font-bold text-[#B45309] tabular-nums">
                                • Ekstra borç: {formatTRY(s.extraDebtTotal)}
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
        </>
      ) : (
        /* EKSTRA ÖDEMELER BÖLÜMÜ */
        <div className="space-y-4">
          {role === 'admin' && (
            <button
              type="button"
              onClick={openNewExtra}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F4C5C] px-4 text-sm font-extrabold text-white shadow-xs hover:bg-[#0B3A46]"
            >
              <Plus className="h-5 w-5" />
              <span>Yeni Ekstra Ödeme Ekle</span>
            </button>
          )}

          {activeExtraSummaries.length === 0 ? (
            <div className="rounded-3xl border border-[#E2DFD7] bg-white p-8 text-center space-y-2">
              <div className="text-base font-extrabold text-[#182230]">
                {completedExtraSummaries.length > 0
                  ? 'Açık ekstra ödeme kalmadı'
                  : 'Henüz ekstra ödeme tanımlanmadı'}
              </div>
              <p className="text-sm text-[#526071]">
                {completedExtraSummaries.length > 0
                  ? 'Tüm ekstra ödemeler tamamlandığı için listeden otomatik kaldırıldı. Ödemeler güncel kasa bakiyesinde korunur.'
                  : 'Kuyu motoru, asansör tamiri veya demirbaş gibi tek seferlik ekstra toplamalar buradan daire bazlı takip edilir.'}
              </p>
            </div>
          ) : (
            <>
              {/* Ekstra Kalem Seçici */}
              <div className="flex flex-wrap gap-2">
                {activeExtraSummaries.map((es) => {
                  const active = activeExtraSummary?.extraCharge.id === es.extraCharge.id;
                  return (
                    <button
                      key={es.extraCharge.id}
                      type="button"
                      onClick={() => setSelectedExtraId(es.extraCharge.id)}
                      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs font-extrabold transition ${
                        active
                          ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white'
                          : 'border-[#E2DFD7] bg-white text-[#182230] hover:bg-[#F8F7F4]'
                      }`}
                    >
                      {es.extraCharge.title} • {formatTRY(es.extraCharge.amountPerApartment)}
                    </button>
                  );
                })}
              </div>

              {activeExtraSummary && (
                <>
                  {/* Seçili Ekstra Ödeme Kartı */}
                  <div className="rounded-2xl border border-[#E2DFD7] bg-white p-4 shadow-2xs space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-extrabold text-[#182230]">
                          {activeExtraSummary.extraCharge.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#526071]">
                          Daire başı:{' '}
                          <strong className="text-[#0F4C5C] tabular-nums">
                            {formatTRY(activeExtraSummary.extraCharge.amountPerApartment)}
                          </strong>{' '}
                          • Son ödeme: {formatDateTR(activeExtraSummary.extraCharge.dueDate)}
                        </p>
                        {activeExtraSummary.extraCharge.note && (
                          <p className="mt-1 text-xs text-[#526071] italic">
                            {activeExtraSummary.extraCharge.note}
                          </p>
                        )}
                      </div>
                      {role === 'admin' && (
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => openEditExtra(activeExtraSummary.extraCharge)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] text-[#182230]"
                            aria-label="Düzenle"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `"${activeExtraSummary.extraCharge.title}" kalemi tamamlandı olarak kapatılıp listeden kaldırılsın mı? (Kayıtlı ödemeler ve kasa bakiyesi korunur.)`
                                )
                              ) {
                                void onSaveExtraCharge({
                                  ...activeExtraSummary.extraCharge,
                                  note: activeExtraSummary.extraCharge.note || '',
                                  isActive: false,
                                });
                              }
                            }}
                            className="flex h-10 items-center justify-center rounded-xl bg-[#15803D]/12 px-2.5 text-[11px] font-extrabold text-[#15803D]"
                            title="Tamamla ve listeden kaldır"
                          >
                            Kapat
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `"${activeExtraSummary.extraCharge.title}" kalemini silmek istiyor musunuz? (Kayıtlı ödemeler silinmez.)`
                                )
                              ) {
                                void onDeleteExtraCharge(activeExtraSummary.extraCharge.id);
                              }
                            }}
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#B91C1C]"
                            aria-label="Sil"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-[#F8F7F4] p-3 border border-[#E2DFD7]">
                        <div className="text-[11px] font-semibold text-[#526071]">Toplanan</div>
                        <div className="mt-0.5 text-sm font-extrabold text-[#15803D] tabular-nums">
                          {formatTRY(activeExtraSummary.totalCollected)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8F7F4] p-3 border border-[#E2DFD7]">
                        <div className="text-[11px] font-semibold text-[#526071]">Bekleyen</div>
                        <div className="mt-0.5 text-sm font-extrabold text-[#B91C1C] tabular-nums">
                          {formatTRY(
                            Math.max(0, activeExtraSummary.totalExpected - activeExtraSummary.totalCollected)
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8F7F4] p-3 border border-[#E2DFD7]">
                        <div className="text-[11px] font-semibold text-[#526071]">Ödeyen</div>
                        <div className="mt-0.5 text-sm font-extrabold text-[#182230] tabular-nums">
                          {activeExtraSummary.paidCount} / {activeExtraSummary.apartments.length}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Filtre */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'all' as const, label: `Tümü (${activeExtraSummary.apartments.length})` },
                      {
                        key: 'unpaid' as const,
                        label: `Ödemeyenler (${
                          activeExtraSummary.unpaidCount + activeExtraSummary.partialCount
                        })`,
                      },
                      { key: 'paid' as const, label: `Ödeyenler (${activeExtraSummary.paidCount})` },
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

                  {/* Ekstra Ödeme Daire Listesi */}
                  <div className="space-y-2.5">
                    {filteredExtraApts.map((item) => {
                      const displayName =
                        role === 'admin'
                          ? item.apartment.residentName || 'İsim girilmedi'
                          : item.apartment.residentInitials;
                      return (
                        <div
                          key={item.apartment.id}
                          className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-3">
                              <div
                                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-extrabold tabular-nums ${
                                  item.status === 'paid'
                                    ? 'bg-[#15803D]/12 text-[#15803D]'
                                    : item.status === 'partial'
                                    ? 'bg-[#B45309]/12 text-[#B45309]'
                                    : 'bg-[#B91C1C]/12 text-[#B91C1C]'
                                }`}
                              >
                                {item.apartment.block
                                  ? `${item.apartment.block}${item.apartment.number}`
                                  : item.apartment.number}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-base font-extrabold text-[#182230]">
                                  {formatApartmentLabel(item.apartment)}
                                </div>
                                <div className="mt-0.5 text-sm text-[#526071]">
                                  <span className="font-semibold text-[#182230]/80">
                                    {displayName}
                                  </span>
                                  {item.status === 'partial' && (
                                    <span className="ml-1.5 font-bold text-[#B45309] tabular-nums">
                                      • {formatTRY(item.paidAmount)} ödendi, {formatTRY(item.remainingAmount)} kaldı
                                    </span>
                                  )}
                                  {item.status === 'unpaid' && (
                                    <span className="ml-1.5 font-bold text-[#B91C1C] tabular-nums">
                                      • {formatTRY(item.remainingAmount)} bekliyor
                                    </span>
                                  )}
                                  {item.status === 'paid' && (
                                    <span className="ml-1.5 font-bold text-[#15803D] tabular-nums">
                                      • {formatTRY(item.paidAmount)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1">
                              <StatusBadge status={item.status} />
                              {item.hasPendingReceipt && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                  <Clock className="h-3 w-3" />
                                  Onay Bekliyor
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#F0EDE6] pt-2.5">
                            {role === 'admin' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openExtraQuickPay(item, activeExtraSummary.extraCharge)
                                }
                                className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#15803D]/10 px-3.5 text-xs font-extrabold text-[#15803D] hover:bg-[#15803D]/20"
                              >
                                <Plus className="h-4 w-4" />
                                <span>Ödeme Ekle</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onGoToUpload(item.apartment.id, activeExtraSummary.extraCharge.id)
                              }
                              className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F4C5C]/10 px-3.5 text-xs font-bold text-[#0F4C5C]"
                            >
                              <Upload className="h-4 w-4" />
                              <span>Dekont Gönder</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {completedExtraSummaries.length > 0 && (
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 shadow-2xs">
              <button
                type="button"
                onClick={() => setShowCompletedExtras((v) => !v)}
                className="flex min-h-[42px] w-full items-center justify-between text-xs font-extrabold text-[#526071]"
              >
                <span>
                  Tamamlanan Ekstra Ödemeler ({completedExtraSummaries.length})
                </span>
                <span>{showCompletedExtras ? 'Gizle' : 'Göster'}</span>
              </button>
              {showCompletedExtras && (
                <div className="mt-2 space-y-2 border-t border-[#F0EDE6] pt-2">
                  {completedExtraSummaries.map((cs) => (
                    <div
                      key={cs.extraCharge.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F7F4] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-[#182230]">
                          {cs.extraCharge.title}
                        </div>
                        <div className="text-[#526071] tabular-nums">
                          {formatTRY(cs.totalCollected)} toplandı ({cs.paidCount}/
                          {cs.apartments.length} daire)
                        </div>
                      </div>
                      <StatusBadge status="paid" compact />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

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
                    onGoToUpload(id, null);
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

              {/* Ekstra Ödeme Dökümü */}
              {activeModalSummary.extraBreakdown.length > 0 && (
                <div>
                  <h4 className="mb-2 text-sm font-extrabold text-[#182230]">Ekstra Ödemeler</h4>
                  <div className="space-y-1.5">
                    {activeModalSummary.extraBreakdown.map((eb) => (
                      <div
                        key={eb.extraChargeId}
                        className="flex items-center justify-between rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-3.5 py-2.5 text-sm"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-bold text-[#182230]">{eb.title}</div>
                          <div className="text-xs text-[#526071] tabular-nums">
                            {formatTRY(eb.paidAmount)} / {formatTRY(eb.dueAmount)}
                          </div>
                        </div>
                        <StatusBadge status={eb.status} compact />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Ödeme Geçmişi */}
              <div>
                <h4 className="mb-2 text-sm font-extrabold text-[#182230]">Kayıtlı Ödemeler</h4>
                {selectedAptPayments.length === 0 ? (
                  <p className="text-sm text-[#526071]">Henüz kayıtlı ödeme yok.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedAptPayments.map((p) => {
                      const ec = p.extraChargeId ? extraChargeMap.get(p.extraChargeId) : null;
                      return (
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
                              {ec && (
                                <span className="ml-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                  Ekstra: {ec.title}
                                </span>
                              )}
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
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Yönetici Hızlı Nakit / Ödeme Ekleme Modalı */}
      {quickPayApt && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setQuickPayApt(null)}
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
                  {quickPayApt.label} • {quickPayApt.residentLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickPayApt(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {openExtraSummaries.length > 0 && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F8F7F4] p-1 border border-[#E2DFD7]">
                  <button
                    type="button"
                    onClick={() => setPayCombinedMode(false)}
                    className={`min-h-[40px] rounded-lg text-xs font-extrabold transition ${
                      !payCombinedMode ? 'bg-[#0F4C5C] text-white' : 'text-[#526071]'
                    }`}
                  >
                    Tek Kalem
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayCombinedMode(true);
                      initCombinedFields(quickPayApt.apartmentId);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-extrabold transition ${
                      payCombinedMode ? 'bg-[#0F4C5C] text-white' : 'text-[#526071]'
                    }`}
                  >
                    Aidat + Ekstra Birlikte
                  </button>
                </div>

                {!payCombinedMode && (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#526071]">Ödeme Türü</label>
                    <select
                      value={payExtraChargeId}
                      onChange={(e) => setPayExtraChargeId(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold text-[#182230]"
                    >
                      <option value="">Aylık Aidat</option>
                      {openExtraSummaries.map((es) => (
                        <option key={es.extraCharge.id} value={es.extraCharge.id}>
                          Ekstra: {es.extraCharge.title} ({formatTRY(es.extraCharge.amountPerApartment)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {payCombinedMode ? (
              <div className="space-y-2.5 rounded-2xl border border-[#E2DFD7] bg-[#F8F7F4] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#182230]">
                    Aylık Aidat ({formatShortMonthLabel(calc.selectedMonthKey)})
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={splitDuesAmount}
                    onChange={(e) => setSplitDuesAmount(e.target.value)}
                    className="min-h-[42px] w-28 rounded-xl border border-[#D6D3C8] bg-white px-2.5 text-right text-sm font-bold"
                  />
                </div>
                {openExtraSummaries.map((es) => (
                  <div key={es.extraCharge.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#182230]">
                      Ekstra: {es.extraCharge.title}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={splitExtraAmounts[es.extraCharge.id] ?? '0'}
                      onChange={(e) =>
                        setSplitExtraAmounts((prev) => ({
                          ...prev,
                          [es.extraCharge.id]: e.target.value,
                        }))
                      }
                      className="min-h-[42px] w-28 rounded-xl border border-[#D6D3C8] bg-white px-2.5 text-right text-sm font-bold"
                    />
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-[#E2DFD7] pt-2 text-sm font-extrabold text-[#15803D] tabular-nums">
                  <span>Toplam:</span>
                  <span>
                    {formatTRY(
                      (Number(splitDuesAmount.replace(',', '.')) || 0) +
                        openExtraSummaries.reduce(
                          (sum, es) =>
                            sum +
                            (Number((splitExtraAmounts[es.extraCharge.id] || '0').replace(',', '.')) ||
                              0),
                          0
                        )
                    )}
                  </span>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#526071]">Tarih</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D6D3C8] bg-white px-3 text-sm font-semibold"
                  />
                </div>
              </div>
            ) : (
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
            )}

            <div className={`grid gap-3 ${payExtraChargeId && !payCombinedMode ? 'grid-cols-1' : 'grid-cols-2'}`}>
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
              {(!payExtraChargeId || payCombinedMode) && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#526071]">Aidat İçin Ay</label>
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
              )}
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

      {/* Ekstra Ödeme Tanımla / Düzenle Modalı */}
      {ecModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setEcModalOpen(false)}
        >
          <form
            onSubmit={submitExtraCharge}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3.5 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#182230]">
                {editingEc ? 'Ekstra Ödemeyi Düzenle' : 'Yeni Ekstra Ödeme'}
              </h3>
              <button
                type="button"
                onClick={() => setEcModalOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#526071]">Başlık</label>
              <input
                type="text"
                required
                placeholder="Örn: Kuyu Motor ve Asansör Ekstra Gider"
                value={ecTitle}
                onChange={(e) => setEcTitle(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">
                  Daire Başı Tutar (₺)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="900"
                  value={ecAmount}
                  onChange={(e) => setEcAmount(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-base font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">
                  Son Ödeme Tarihi
                </label>
                <input
                  type="date"
                  required
                  value={ecDueDate}
                  onChange={(e) => setEcDueDate(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#526071]">
                Açıklama (İsteğe Bağlı)
              </label>
              <input
                type="text"
                placeholder="Örn: Karar defteri onaylı tamir payı"
                value={ecNote}
                onChange={(e) => setEcNote(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingEc}
              className="min-h-[52px] w-full rounded-2xl bg-[#0F4C5C] text-base font-extrabold text-white disabled:opacity-50"
            >
              {savingEc ? 'Kaydediliyor...' : 'Kaydet'}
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
