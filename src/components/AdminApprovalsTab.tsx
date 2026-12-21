import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  FileImage,
  FileSpreadsheet,
  AlertTriangle,
  Sparkles,
  CheckSquare,
  Square,
} from 'lucide-react';
import {
  Apartment,
  ExtraCharge,
  ParsedStatementRow,
  Payment,
  PaymentSplitItem,
  PendingReceipt,
} from '../types';
import {
  formatApartmentLabel,
  formatDateTR,
  formatShortMonthLabel,
  formatTRY,
  getTodayISO,
} from '../lib/turkish';
import { parseBankStatementFile } from '../lib/statementParser';

interface AdminApprovalsTabProps {
  apartments: Apartment[];
  extraCharges: ExtraCharge[];
  pendingReceipts: PendingReceipt[];
  existingPayments: Payment[];
  selectedMonthKey: string;
  expectedDues: number;
  onViewReceipt: (blobId: string, title: string) => void;
  onApproveReceipt: (payload: {
    receiptId: string;
    apartmentId: string;
    amount: number;
    paymentDate: string;
    targetMonthKey: string | null;
    extraChargeId: string | null;
    splits?: PaymentSplitItem[] | null;
    payerName: string;
    note: string;
  }) => Promise<void>;
  onRejectReceipt: (receiptId: string) => Promise<void>;
  onBulkAddPayments: (
    payments: Array<{
      apartmentId: string;
      amount: number;
      paymentDate: string;
      method: 'ekstre';
      targetMonthKey: string | null;
      extraChargeId: string | null;
      payerName: string;
      note: string;
    }>
  ) => Promise<void>;
}

interface ReceiptDraft {
  apartmentId: string;
  amount: string;
  paymentDate: string;
  targetMonthKey: string;
  extraChargeId: string;
  splitMode: boolean;
  splitDues: string;
  splitExtras: Record<string, string>;
}

export const AdminApprovalsTab: React.FC<AdminApprovalsTabProps> = ({
  apartments,
  extraCharges,
  pendingReceipts,
  existingPayments,
  selectedMonthKey,
  expectedDues,
  onViewReceipt,
  onApproveReceipt,
  onRejectReceipt,
  onBulkAddPayments,
}) => {
  const activeExtras = useMemo(
    () => extraCharges.filter((x) => x.isActive !== false),
    [extraCharges]
  );
  const [subTab, setSubTab] = useState<'receipts' | 'statement'>('receipts');
  const [drafts, setDrafts] = useState<Record<string, ReceiptDraft>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Banka ekstresi state
  const [stmtLoading, setStmtLoading] = useState(false);
  const [stmtError, setStmtError] = useState<string | null>(null);
  const [stmtRows, setStmtRows] = useState<ParsedStatementRow[]>([]);
  const [stmtFileName, setStmtFileName] = useState('');
  const [savingBulk, setSavingBulk] = useState(false);

  const pendingList = useMemo(
    () => pendingReceipts.filter((r) => r.status === 'pending'),
    [pendingReceipts]
  );

  const getDraft = (r: PendingReceipt): ReceiptDraft => {
    if (drafts[r.id]) return drafts[r.id];
    const hasAlloc = Array.isArray(r.allocations) && r.allocations.length > 1;
    const duesAlloc = hasAlloc ? r.allocations!.find((a) => a.kind === 'dues') : undefined;
    const splitExtras: Record<string, string> = {};
    if (hasAlloc) {
      for (const a of r.allocations!) {
        if (a.kind === 'extra' && a.extraChargeId) {
          splitExtras[a.extraChargeId] = String(a.amount);
        }
      }
    }
    return {
      apartmentId: r.apartmentId || r.analysis?.detectedApartmentId || '',
      amount: String(r.declaredAmount ?? r.analysis?.amount ?? expectedDues ?? ''),
      paymentDate: r.paymentDate || r.analysis?.paymentDate || getTodayISO(),
      targetMonthKey: r.targetMonthKey || selectedMonthKey,
      extraChargeId: r.extraChargeId || '',
      splitMode: hasAlloc,
      splitDues: duesAlloc ? String(duesAlloc.amount) : '',
      splitExtras,
    };
  };

  const updateDraft = (id: string, r: PendingReceipt, patch: Partial<ReceiptDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...getDraft(r), ...patch },
    }));
  };

  const handleApprove = async (r: PendingReceipt) => {
    const d = getDraft(r);
    if (!d.apartmentId) {
      alert('Lütfen önce daire seçin.');
      return;
    }

    if (d.splitMode) {
      const splits: PaymentSplitItem[] = [];
      const duesVal = Number(d.splitDues.replace(',', '.'));
      if (Number.isFinite(duesVal) && duesVal > 0) {
        splits.push({
          kind: 'dues',
          amount: duesVal,
          targetMonthKey: d.targetMonthKey === 'AUTO' ? null : d.targetMonthKey,
        });
      }
      for (const ec of activeExtras) {
        const val = Number((d.splitExtras[ec.id] || '').replace(',', '.'));
        if (Number.isFinite(val) && val > 0) {
          splits.push({ kind: 'extra', amount: val, extraChargeId: ec.id });
        }
      }
      if (splits.length === 0) {
        alert('Lütfen en az bir kalem için tutar girin.');
        return;
      }
      const total = splits.reduce((sum, s) => sum + s.amount, 0);
      setBusyId(r.id);
      try {
        await onApproveReceipt({
          receiptId: r.id,
          apartmentId: d.apartmentId,
          amount: total,
          paymentDate: d.paymentDate || getTodayISO(),
          targetMonthKey: null,
          extraChargeId: null,
          splits,
          payerName: r.payerName || r.analysis?.senderName || '',
          note: r.note || 'Birleşik dekont onaylandı',
        });
      } finally {
        setBusyId(null);
      }
      return;
    }

    const numAmt = Number(d.amount.replace(',', '.'));
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      alert('Lütfen geçerli bir tutar girin.');
      return;
    }
    setBusyId(r.id);
    try {
      await onApproveReceipt({
        receiptId: r.id,
        apartmentId: d.apartmentId,
        amount: numAmt,
        paymentDate: d.paymentDate || getTodayISO(),
        targetMonthKey: d.extraChargeId || d.targetMonthKey === 'AUTO' ? null : d.targetMonthKey,
        extraChargeId: d.extraChargeId || null,
        payerName: r.payerName || r.analysis?.senderName || '',
        note: r.note || 'Dekont onaylandı',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatementFile = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setStmtFileName(file.name);
    setStmtError(null);
    setStmtLoading(true);
    try {
      const rows = await parseBankStatementFile(
        file,
        apartments,
        expectedDues,
        existingPayments,
        selectedMonthKey
      );
      setStmtRows(rows);
      if (rows.length === 0) {
        setStmtError('Dosyada gelen ödeme (pozitif tutarlı hareket) bulunamadı.');
      }
    } catch (err) {
      setStmtError(err instanceof Error ? err.message : 'Ekstre okunamadı.');
    } finally {
      setStmtLoading(false);
    }
  };

  const toggleStmtRow = (rowId: string) => {
    setStmtRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, selected: !row.selected } : row))
    );
  };

  const updateStmtApartment = (rowId: string, aptId: string) => {
    setStmtRows((prev) =>
      prev.map((row) =>
        row.rowId === rowId
          ? { ...row, matchedApartmentId: aptId || null, selected: Boolean(aptId) }
          : row
      )
    );
  };

  const selectedStmtRows = stmtRows.filter((r) => r.selected && r.matchedApartmentId);

  const handleBulkSave = async () => {
    if (selectedStmtRows.length === 0) return;
    setSavingBulk(true);
    try {
      const payload: Array<{
        apartmentId: string;
        amount: number;
        paymentDate: string;
        method: 'ekstre';
        targetMonthKey: string | null;
        extraChargeId: string | null;
        payerName: string;
        note: string;
      }> = [];

      for (const r of selectedStmtRows) {
        if (r.extraChargeId?.startsWith('SPLIT:') && activeExtras.length > 0) {
          const targetExtraId = r.extraChargeId.slice(6);
          const duesPart = Math.min(r.amount, expectedDues > 0 ? expectedDues : r.amount);
          const extraPart = Math.max(0, Math.round((r.amount - duesPart) * 100) / 100);
          if (duesPart > 0) {
            payload.push({
              apartmentId: r.matchedApartmentId!,
              amount: duesPart,
              paymentDate: r.paymentDate,
              method: 'ekstre',
              targetMonthKey: r.targetMonthKey || null,
              extraChargeId: null,
              payerName: r.senderName || '',
              note: r.description.slice(0, 120),
            });
          }
          if (extraPart > 0) {
            payload.push({
              apartmentId: r.matchedApartmentId!,
              amount: extraPart,
              paymentDate: r.paymentDate,
              method: 'ekstre',
              targetMonthKey: null,
              extraChargeId: targetExtraId,
              payerName: r.senderName || '',
              note: r.description.slice(0, 120),
            });
          }
        } else {
          payload.push({
            apartmentId: r.matchedApartmentId!,
            amount: r.amount,
            paymentDate: r.paymentDate,
            method: 'ekstre',
            targetMonthKey: r.extraChargeId ? null : r.targetMonthKey || null,
            extraChargeId: r.extraChargeId || null,
            payerName: r.senderName || '',
            note: r.description.slice(0, 120),
          });
        }
      }

      await onBulkAddPayments(payload);
      setStmtRows([]);
      setStmtFileName('');
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Alt Sekme Geçişi */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E2DFD7] bg-white p-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setSubTab('receipts')}
          className={`min-h-[48px] rounded-xl text-sm font-extrabold transition ${
            subTab === 'receipts'
              ? 'bg-[#0F4C5C] text-white'
              : 'text-[#526071] hover:bg-[#F8F7F4]'
          }`}
        >
          Dekont Onayları ({pendingList.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('statement')}
          className={`min-h-[48px] rounded-xl text-sm font-extrabold transition ${
            subTab === 'statement'
              ? 'bg-[#0F4C5C] text-white'
              : 'text-[#526071] hover:bg-[#F8F7F4]'
          }`}
        >
          Banka Ekstresi Yükle
        </button>
      </div>

      {subTab === 'receipts' ? (
        <div className="space-y-3">
          {pendingList.length === 0 ? (
            <div className="rounded-3xl border border-[#E2DFD7] bg-white p-8 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-[#15803D]" />
              <div className="text-base font-extrabold text-[#182230]">
                Onay bekleyen dekont yok
              </div>
              <p className="mt-1 text-sm text-[#526071]">
                Sakinler dekont gönderdiğinde burada otomatik analiz özetiyle listelenir.
              </p>
            </div>
          ) : (
            pendingList.map((r) => {
              const d = getDraft(r);
              return (
                <div
                  key={r.id}
                  className="rounded-3xl border border-[#E2DFD7] bg-white p-4 shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#526071]">
                        Gönderim: {formatDateTR(r.createdAt.slice(0, 10))}
                        {r.payerName ? ` • Gönderen: ${r.payerName}` : ''}
                      </div>
                      {r.note && (
                        <div className="mt-0.5 text-sm font-semibold text-[#182230]">
                          “{r.note}”
                        </div>
                      )}
                    </div>
                    {r.analysis && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          r.analysis.confidence >= 70
                            ? 'bg-emerald-100 text-emerald-900'
                            : r.analysis.confidence >= 40
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Analiz Güveni %{r.analysis.confidence}
                      </span>
                    )}
                  </div>

                  {r.analysis && r.analysis.matchReasons.length > 0 && (
                    <div className="rounded-2xl bg-[#F8F7F4] p-3 text-xs text-[#526071] border border-[#E2DFD7] space-y-0.5">
                      {r.analysis.matchReasons.map((reason, idx) => (
                        <div key={idx}>• {reason}</div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {r.receiptBlobId && (
                      <button
                        type="button"
                        onClick={() => onViewReceipt(r.receiptBlobId!, 'Sakin Dekont Önizleme')}
                        className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0F4C5C]/30 bg-[#0F4C5C]/5 px-4 text-sm font-bold text-[#0F4C5C]"
                      >
                        <FileImage className="h-4 w-4" />
                        <span>Dekont Görselini Büyüt</span>
                      </button>
                    )}
                    {activeExtras.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!d.splitMode) {
                            const totalNum = Number(d.amount.replace(',', '.')) || expectedDues;
                            const dShare = Math.min(totalNum, expectedDues > 0 ? expectedDues : totalNum);
                            const rem = Math.max(0, totalNum - dShare);
                            const firstExtra = activeExtras[0];
                            updateDraft(r.id, r, {
                              splitMode: true,
                              splitDues: String(dShare),
                              splitExtras: {
                                [firstExtra.id]: String(rem),
                              },
                            });
                          } else {
                            updateDraft(r.id, r, { splitMode: false });
                          }
                        }}
                        className="flex min-h-[44px] items-center rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-3.5 text-xs font-extrabold text-[#182230]"
                      >
                        {d.splitMode ? 'Tek Kaleme Dön' : 'Aidat + Ekstra Olarak Böl'}
                      </button>
                    )}
                  </div>

                  {d.splitMode && (
                    <div className="space-y-2 rounded-2xl border border-[#0F4C5C]/30 bg-[#0F4C5C]/5 p-3">
                      <div className="text-xs font-extrabold text-[#0F4C5C]">
                        Birleşik Ödeme Dağılımı (Tek Dekont)
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#182230]">
                          Aylık Aidat ({formatShortMonthLabel(selectedMonthKey)})
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={d.splitDues}
                          onChange={(e) => updateDraft(r.id, r, { splitDues: e.target.value })}
                          className="min-h-[40px] w-28 rounded-xl border border-[#D6D3C8] bg-white px-2.5 text-right text-sm font-bold"
                        />
                      </div>
                      {activeExtras.map((ec) => (
                        <div key={ec.id} className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-[#182230]">
                            Ekstra: {ec.title}
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={d.splitExtras[ec.id] ?? '0'}
                            onChange={(e) =>
                              updateDraft(r.id, r, {
                                splitExtras: { ...d.splitExtras, [ec.id]: e.target.value },
                              })
                            }
                            className="min-h-[40px] w-28 rounded-xl border border-[#D6D3C8] bg-white px-2.5 text-right text-sm font-bold"
                          />
                        </div>
                      ))}
                      <div className="flex items-center justify-between border-t border-[#E2DFD7] pt-1.5 text-xs font-extrabold text-[#15803D] tabular-nums">
                        <span>Toplam Onaylanacak:</span>
                        <span>
                          {formatTRY(
                            (Number(d.splitDues.replace(',', '.')) || 0) +
                              activeExtras.reduce(
                                (sum, ec) =>
                                  sum + (Number((d.splitExtras[ec.id] || '0').replace(',', '.')) || 0),
                                0
                              )
                          )}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#526071]">Daire</label>
                      <select
                        value={d.apartmentId}
                        onChange={(e) => updateDraft(r.id, r, { apartmentId: e.target.value })}
                        className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold text-[#182230]"
                      >
                        <option value="">Daire seçin...</option>
                        {apartments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatApartmentLabel(a)} — {a.residentName || a.residentInitials}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#526071]">
                        Tutar (₺)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={d.amount}
                        onChange={(e) => updateDraft(r.id, r, { amount: e.target.value })}
                        className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold text-[#182230]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#526071]">
                        Ödeme Tarihi
                      </label>
                      <input
                        type="date"
                        value={d.paymentDate}
                        onChange={(e) => updateDraft(r.id, r, { paymentDate: e.target.value })}
                        className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#526071]">
                        {activeExtras.length > 0 ? 'Ödeme Türü' : 'Hangi Ay İçin?'}
                      </label>
                      {activeExtras.length > 0 ? (
                        <select
                          value={d.extraChargeId ? `EXTRA:${d.extraChargeId}` : d.targetMonthKey}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val.startsWith('EXTRA:')) {
                              updateDraft(r.id, r, { extraChargeId: val.slice(6) });
                            } else {
                              updateDraft(r.id, r, { extraChargeId: '', targetMonthKey: val });
                            }
                          }}
                          className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold"
                        >
                          <option value={selectedMonthKey}>
                            Aidat: {formatShortMonthLabel(selectedMonthKey)}
                          </option>
                          <option value="AUTO">Aidat: Otomatik (Eski Borçtan)</option>
                          {activeExtras.map((ec) => (
                            <option key={ec.id} value={`EXTRA:${ec.id}`}>
                              Ekstra: {ec.title}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={d.targetMonthKey}
                          onChange={(e) => updateDraft(r.id, r, { targetMonthKey: e.target.value })}
                          className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold"
                        >
                          <option value={selectedMonthKey}>
                            {formatShortMonthLabel(selectedMonthKey)}
                          </option>
                          <option value="AUTO">Otomatik (Eski Borçtan)</option>
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleApprove(r)}
                      className="flex min-h-[50px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#15803D] text-sm font-extrabold text-white hover:bg-[#116831] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      <span>Onayla ve Kaydet</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => {
                        if (window.confirm('Bu dekontu reddetmek istediğinize emin misiniz?')) {
                          void onRejectReceipt(r.id);
                        }
                      }}
                      className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 px-4 text-sm font-bold text-[#B91C1C]"
                    >
                      <XCircle className="h-5 w-5" />
                      <span>Reddet</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-3">
            <h3 className="text-lg font-extrabold text-[#182230]">
              Toplu Banka Ekstresi Eşleştirme
            </h3>
            <p className="text-sm text-[#526071]">
              Bankanızdan indirdiğiniz <strong>Excel (.xlsx/.xls)</strong>, <strong>CSV</strong>{' '}
              veya <strong>PDF</strong> hesap hareketlerini yükleyin. Gelen aidat ödemeleri yerel
              algoritmayla otomatik eşleştirilir (API gerekmez).
            </p>
            <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#0F4C5C]/50 bg-[#0F4C5C]/5 p-4 text-center hover:bg-[#0F4C5C]/10">
              <FileSpreadsheet className="h-7 w-7 text-[#0F4C5C]" />
              <span className="text-sm font-extrabold text-[#0F4C5C]">
                {stmtLoading
                  ? 'Ekstre analiz ediliyor...'
                  : stmtFileName || 'Banka Ekstresi Dosyası Seç'}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.pdf"
                onChange={handleStatementFile}
                className="hidden"
              />
            </label>
            {stmtError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-[#B91C1C]">
                {stmtError}
              </div>
            )}
          </div>

          {stmtRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="text-sm font-extrabold text-[#182230]">
                  Bulunan Gelen Hareketler ({stmtRows.length})
                </div>
                <div className="text-xs font-bold text-[#0F4C5C]">
                  Seçili: {selectedStmtRows.length}
                </div>
              </div>

              {stmtRows.map((row) => (
                <div
                  key={row.rowId}
                  className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                    row.selected ? 'border-[#0F4C5C] bg-white shadow-2xs' : 'border-[#E2DFD7] bg-[#F8F7F4]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleStmtRow(row.rowId)}
                      className="mt-0.5 text-[#0F4C5C]"
                      aria-label="Satırı seç"
                    >
                      {row.selected ? (
                        <CheckSquare className="h-6 w-6" />
                      ) : (
                        <Square className="h-6 w-6 text-[#526071]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-base font-extrabold text-[#15803D] tabular-nums">
                          {formatTRY(row.amount)}
                        </span>
                        <span className="text-xs font-semibold text-[#526071]">
                          {formatDateTR(row.paymentDate)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[#182230] break-words">
                        {row.description}
                      </div>
                      {row.isPossibleDuplicate && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Aynı tarih/tutarlı kayıt zaten mevcut (mükerrer olabilir)
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pl-9">
                    <select
                      value={row.matchedApartmentId || ''}
                      onChange={(e) => updateStmtApartment(row.rowId, e.target.value)}
                      className="min-h-[42px] flex-1 rounded-xl border border-[#D6D3C8] bg-white px-2.5 text-xs font-bold"
                    >
                      <option value="">Daire eşleşmedi — seçin...</option>
                      {apartments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatApartmentLabel(a)} — {a.residentName || a.residentInitials}
                        </option>
                      ))}
                    </select>
                    <span className="rounded-full bg-[#0F4C5C]/10 px-2.5 py-1 text-[11px] font-bold text-[#0F4C5C]">
                      %{row.confidence}
                    </span>
                  </div>
                  {activeExtras.length > 0 && (
                    <div className="pl-9">
                      <select
                        value={row.extraChargeId || ''}
                        onChange={(e) =>
                          setStmtRows((prev) =>
                            prev.map((x) =>
                              x.rowId === row.rowId
                                ? { ...x, extraChargeId: e.target.value || null }
                                : x
                            )
                          )
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[#D6D3C8] bg-white px-2.5 text-xs font-semibold"
                      >
                        <option value="">Tür: Aylık Aidat</option>
                        {activeExtras.map((ec) => (
                          <option key={ec.id} value={ec.id}>
                            Tür: Ekstra — {ec.title}
                          </option>
                        ))}
                        {activeExtras.map((ec) => (
                          <option key={`split-${ec.id}`} value={`SPLIT:${ec.id}`}>
                            Birlikte Böl: Aidat ({formatTRY(expectedDues)}) + {ec.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ))}

              <button
                type="button"
                disabled={savingBulk || selectedStmtRows.length === 0}
                onClick={() => void handleBulkSave()}
                className="min-h-[54px] w-full rounded-2xl bg-[#15803D] text-base font-extrabold text-white shadow-sm disabled:opacity-50"
              >
                {savingBulk
                  ? 'Kaydediliyor...'
                  : `Seçilen ${selectedStmtRows.length} Ödemeyi Onayla ve Kaydet`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
