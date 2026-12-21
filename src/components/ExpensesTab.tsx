import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Zap,
  Droplets,
  ArrowUpDown,
  Sparkles,
  Flame,
  Wrench,
  ClipboardList,
  Receipt,
  CheckCircle2,
  AlertCircle,
  FileImage,
  Plus,
  Trash2,
  Pencil,
  X,
  Upload,
  Repeat,
} from 'lucide-react';
import {
  CalculatedDuesState,
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseCategory,
  ExpenseTemplate,
  SessionRole,
} from '../types';
import { formatDateTR, formatMonthLabel, formatTRY, getCurrentMonthKey, getTodayISO } from '../lib/turkish';
import { compressImageFile } from '../lib/imageCompress';

interface ExpensesTabProps {
  role: SessionRole;
  calc: CalculatedDuesState;
  expenses: Expense[];
  templates: ExpenseTemplate[];
  onGoToCurrentMonth: () => void;
  onChangeMonth: (delta: number) => void;
  onViewInvoice: (blobId: string, title: string) => void;
  onTogglePaid: (expenseId: string) => Promise<void>;
  onSaveExpense: (
    expense: Partial<Expense> & {
      monthKey: string;
      title: string;
      category: ExpenseCategory;
      amount: number;
      dueDate: string;
      isPaid: boolean;
    },
    blob?: { dataUrl: string; mimeType: string; fileName: string } | null,
    alsoCreateTemplate?: boolean
  ) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onSaveTemplate: (
    tpl: Partial<ExpenseTemplate> & {
      title: string;
      category: ExpenseCategory;
      defaultAmount: number;
      dueDayOfMonth: number;
    },
    applyToMonthKey?: string
  ) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
}

const CategoryIcon: React.FC<{ category: ExpenseCategory; className?: string }> = ({
  category,
  className = 'h-5 w-5',
}) => {
  switch (category) {
    case 'elektrik':
      return <Zap className={className} />;
    case 'su':
      return <Droplets className={className} />;
    case 'asansor':
      return <ArrowUpDown className={className} />;
    case 'temizlik':
      return <Sparkles className={className} />;
    case 'dogalgaz':
      return <Flame className={className} />;
    case 'bakim':
      return <Wrench className={className} />;
    case 'yonetim':
      return <ClipboardList className={className} />;
    default:
      return <Receipt className={className} />;
  }
};

export const ExpensesTab: React.FC<ExpensesTabProps> = ({
  role,
  calc,
  expenses,
  templates,
  onGoToCurrentMonth,
  onChangeMonth,
  onViewInvoice,
  onTogglePaid,
  onSaveExpense,
  onDeleteExpense,
  onSaveTemplate,
  onDeleteTemplate,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);

  // Gider form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('elektrik');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [isPaid, setIsPaid] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [note, setNote] = useState('');
  const [blob, setBlob] = useState<{ dataUrl: string; mimeType: string; fileName: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Şablon form state (hem ekleme hem düzenleme)
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCategory, setTplCategory] = useState<ExpenseCategory>('elektrik');
  const [tplAmount, setTplAmount] = useState('');
  const [tplDay, setTplDay] = useState('15');

  const monthExpenses = useMemo(() => {
    return expenses
      .filter((e) => e.monthKey === calc.selectedMonthKey)
      .sort((a, b) => Number(a.isPaid) - Number(b.isPaid) || a.dueDate.localeCompare(b.dueDate));
  }, [expenses, calc.selectedMonthKey]);

  const catLabels = useMemo(
    () => new Map(EXPENSE_CATEGORIES.map((c) => [c.key, c.label])),
    []
  );

  const openNewExpense = () => {
    setEditing(null);
    setTitle('');
    setCategory('elektrik');
    setAmount('');
    setDueDate(`${calc.selectedMonthKey}-15`);
    setIsPaid(false);
    setIsRecurring(false);
    setNote('');
    setBlob(null);
    setFormOpen(true);
  };

  const openEditExpense = (e: Expense) => {
    setEditing(e);
    setTitle(e.title);
    setCategory(e.category);
    setAmount(String(e.amount));
    setDueDate(e.dueDate);
    setIsPaid(e.isPaid);
    setIsRecurring(false);
    setNote(e.note || '');
    setBlob(null);
    setFormOpen(true);
  };

  const handleFileChange = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1100, 0.72);
      setBlob({
        dataUrl: compressed.dataUrl,
        mimeType: compressed.mimeType,
        fileName: file.name,
      });
    } catch {
      alert('Görsel okunamadı. Lütfen fotoğraf (JPG/PNG) seçin.');
    }
  };

  const handleSubmitExpense = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const numAmt = Number(amount.replace(',', '.'));
    if (!title.trim() || !Number.isFinite(numAmt) || numAmt <= 0) return;
    setSaving(true);
    try {
      await onSaveExpense(
        {
          id: editing?.id,
          monthKey: editing?.monthKey || calc.selectedMonthKey,
          title: title.trim(),
          category,
          amount: numAmt,
          dueDate,
          isPaid,
          paidDate: isPaid ? editing?.paidDate || getTodayISO() : null,
          templateId: editing?.templateId || null,
          invoiceBlobId: editing?.invoiceBlobId || null,
          note: note.trim(),
          createdAt: editing?.createdAt,
        },
        blob,
        !editing && isRecurring
      );
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const resetTplForm = () => {
    setEditingTplId(null);
    setTplTitle('');
    setTplCategory('elektrik');
    setTplAmount('');
    setTplDay('15');
  };

  const startEditTpl = (t: ExpenseTemplate) => {
    setEditingTplId(t.id);
    setTplTitle(t.title);
    setTplCategory(t.category);
    setTplAmount(String(t.defaultAmount));
    setTplDay(String(t.dueDayOfMonth));
  };

  const handleSaveTemplate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const amt = Number(tplAmount.replace(',', '.'));
    if (!tplTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    await onSaveTemplate(
      {
        id: editingTplId || undefined,
        title: tplTitle.trim(),
        category: tplCategory,
        defaultAmount: amt,
        dueDayOfMonth: Math.min(28, Math.max(1, Number(tplDay) || 15)),
        isActive: true,
      },
      editingTplId ? undefined : calc.selectedMonthKey
    );
    resetTplForm();
  };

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
            {formatMonthLabel(calc.selectedMonthKey)} Giderleri
          </div>
          <div className="text-xs font-medium text-[#526071]">
            Sabit giderler her ay otomatik yenilenir; gerekirse tutarı düzenleyebilirsiniz.
          </div>
          {calc.selectedMonthKey !== getCurrentMonthKey() && (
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

      {/* Özet Şeridi */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-[#526071]">Ödenen Gider</div>
          <div className="mt-1 text-base font-extrabold text-[#15803D] tabular-nums">
            {formatTRY(calc.cash.monthPaidExpenses)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-[#526071]">Ödenmemiş</div>
          <div className="mt-1 text-base font-extrabold text-[#B91C1C] tabular-nums">
            {formatTRY(calc.cash.monthUnpaidExpenses)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2DFD7] bg-[#0F4C5C] p-3.5 text-white shadow-xs">
          <div className="text-[11px] font-semibold text-white/80">Güncel Kasa</div>
          <div className="mt-1 text-base font-extrabold tabular-nums">
            {formatTRY(calc.cash.currentCashBalance)}
          </div>
        </div>
      </div>

      {/* Yönetici Aksiyon Çubuğu */}
      {role === 'admin' && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openNewExpense}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#0F4C5C] px-4 text-sm font-bold text-white hover:bg-[#0B3A46]"
          >
            <Plus className="h-5 w-5" />
            <span>Yeni Gider Ekle</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetTplForm();
              setTplOpen(true);
            }}
            className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#E2DFD7] bg-white px-4 text-xs font-extrabold text-[#182230] hover:bg-[#F8F7F4]"
          >
            <Repeat className="h-4 w-4 text-[#0F4C5C]" />
            <span>Sabit Şablonlar ({templates.length})</span>
          </button>
        </div>
      )}

      {/* Gider Kartları */}
      <div className="space-y-2.5">
        {monthExpenses.length === 0 ? (
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-[#526071]">
            Bu ay için henüz gider kaydı eklenmemiş.
          </div>
        ) : (
          monthExpenses.map((exp) => (
            <div
              key={exp.id}
              className="rounded-2xl border border-[#E2DFD7] bg-white p-4 shadow-2xs space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      exp.isPaid
                        ? 'bg-[#15803D]/12 text-[#15803D]'
                        : 'bg-[#B91C1C]/12 text-[#B91C1C]'
                    }`}
                  >
                    <CategoryIcon category={exp.category} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-base font-extrabold text-[#182230]">{exp.title}</h3>
                      {exp.templateId && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0F4C5C]/10 px-2 py-0.5 text-[10px] font-bold text-[#0F4C5C]">
                          <Repeat className="h-2.5 w-2.5" />
                          Sabit
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#526071]">
                      <span>{catLabels.get(exp.category) || exp.category}</span>
                      <span>•</span>
                      <span>
                        {exp.isPaid && exp.paidDate
                          ? `Ödendi: ${formatDateTR(exp.paidDate)}`
                          : `Son ödeme: ${formatDateTR(exp.dueDate)}`}
                      </span>
                    </div>
                    {exp.note && (
                      <p className="mt-1 text-xs text-[#526071] italic">{exp.note}</p>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-base font-extrabold text-[#182230] tabular-nums">
                    {formatTRY(exp.amount)}
                  </div>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white ${
                      exp.isPaid ? 'bg-[#15803D]' : 'bg-[#B91C1C]'
                    }`}
                  >
                    {exp.isPaid ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        ÖDENDİ
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-3.5 w-3.5" />
                        ÖDENMEDİ
                      </>
                    )}
                  </span>
                </div>
              </div>

              {(exp.invoiceBlobId || role === 'admin') && (
                <div className="flex flex-wrap gap-2 border-t border-[#F0EDE6] pt-2.5">
                  {exp.invoiceBlobId && (
                    <button
                      type="button"
                      onClick={() => onViewInvoice(exp.invoiceBlobId!, `${exp.title} Faturası`)}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F4C5C]/10 px-3.5 text-xs font-extrabold text-[#0F4C5C] hover:bg-[#0F4C5C]/20"
                    >
                      <FileImage className="h-4 w-4" />
                      <span>Faturayı Gör</span>
                    </button>
                  )}

                  {role === 'admin' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void onTogglePaid(exp.id)}
                        className={`flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold ${
                          exp.isPaid
                            ? 'bg-amber-50 text-amber-900 border border-amber-200'
                            : 'bg-[#15803D] text-white'
                        }`}
                      >
                        {exp.isPaid ? 'Ödenmedi Yap' : 'Ödendi İşaretle'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditExpense(exp)}
                        className="flex min-h-[42px] items-center gap-1 rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-3 text-xs font-bold text-[#182230]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Düzenle</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`"${exp.title}" giderini silmek istiyor musunuz?`)) {
                            void onDeleteExpense(exp.id);
                          }
                        }}
                        className="flex min-h-[42px] items-center justify-center rounded-xl bg-red-50 px-3 text-[#B91C1C]"
                        aria-label="Sil"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Gider Ekle / Düzenle Modalı */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSubmitExpense}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md space-y-3.5 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#182230]">
                {editing ? 'Gideri Düzenle' : 'Yeni Gider Ekle'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#526071]">Gider Adı</label>
              <input
                type="text"
                required
                placeholder="Örn: Ortak Alan Elektrik"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">Tutar (₺)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#526071]">Son Ödeme Tarihi</label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 min-h-[48px]">
                <input
                  type="checkbox"
                  checked={isPaid}
                  onChange={(e) => setIsPaid(e.target.checked)}
                  className="h-5 w-5 accent-[#15803D]"
                />
                <span className="text-sm font-bold text-[#182230]">Ödendi</span>
              </label>
            </div>

            {!editing && (
              <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#0F4C5C]/30 bg-[#0F4C5C]/5 px-3.5 py-2">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="h-5 w-5 accent-[#0F4C5C]"
                />
                <span className="text-xs font-bold text-[#182230]">
                  Her ay otomatik tekrarlansın (Sabit Gider olarak kaydet)
                </span>
              </label>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-[#526071]">Not (İsteğe Bağlı)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn: Fiş teslim alındı"
                className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#526071]">
                Fatura / Fiş Fotoğrafı (Sakinler de görebilir)
              </label>
              <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#0F4C5C]/40 bg-[#0F4C5C]/5 px-4 text-sm font-bold text-[#0F4C5C]">
                <Upload className="h-4 w-4" />
                <span>{blob ? `Seçildi: ${blob.fileName}` : 'Fatura Fotoğrafı Yükle'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[52px] w-full rounded-2xl bg-[#0F4C5C] text-base font-bold text-white disabled:opacity-50"
            >
              {saving ? 'Kaydediliyor...' : 'Gideri Kaydet'}
            </button>
          </form>
        </div>
      )}

      {/* Sabit Gider Şablonları Modalı */}
      {tplOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setTplOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#182230]">Sabit Gider Şablonları</h3>
                <p className="text-xs text-[#526071]">
                  Buradaki giderler her ay otomatik oluşur; tutarları aydan aya düzenleyebilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTplOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              {templates.length === 0 ? (
                <p className="rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] p-4 text-center text-xs text-[#526071]">
                  Henüz sabit gider şablonu yok. Aşağıdan ekleyebilirsiniz.
                </p>
              ) : (
                templates.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[#182230]">{t.title}</div>
                      <div className="text-xs text-[#526071] tabular-nums">
                        {formatTRY(t.defaultAmount)} • Her ayın {t.dueDayOfMonth}. günü
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => startEditTpl(t)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#182230]"
                        aria-label="Şablonu düzenle"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`"${t.title}" şablonunu silmek istiyor musunuz?`)) {
                            void onDeleteTemplate(t.id);
                          }
                        }}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#B91C1C]"
                        aria-label="Şablonu sil"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-2.5 border-t border-[#E2DFD7] pt-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-[#182230]">
                  {editingTplId ? 'Şablonu Düzenle' : 'Yeni Sabit Gider Şablonu'}
                </h4>
                {editingTplId && (
                  <button
                    type="button"
                    onClick={resetTplForm}
                    className="text-xs font-bold text-[#526071] underline"
                  >
                    Vazgeç
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                placeholder="Örn: Doğalgaz / Elektrik / Temizlik"
                value={tplTitle}
                onChange={(e) => setTplTitle(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value as ExpenseCategory)}
                  className="min-h-[46px] rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-2 text-xs font-semibold"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="Tutar ₺"
                  value={tplAmount}
                  onChange={(e) => setTplAmount(e.target.value)}
                  className="min-h-[46px] rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-2.5 text-sm font-bold"
                />
                <input
                  type="number"
                  min="1"
                  max="28"
                  placeholder="Gün"
                  value={tplDay}
                  onChange={(e) => setTplDay(e.target.value)}
                  className="min-h-[46px] rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="min-h-[48px] w-full rounded-xl bg-[#0F4C5C] text-sm font-bold text-white"
              >
                {editingTplId ? 'Şablonu Güncelle' : 'Şablon Ekle ve Bu Aya Uygula'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
