import React, { useState } from 'react';
import {
  MessageCircle,
  Copy,
  Save,
  Plus,
  Trash2,
  Pencil,
  Download,
  Upload,
  RotateCcw,
  KeyRound,
  Building2,
  Users,
  X,
} from 'lucide-react';
import {
  Apartment,
  AppState,
  CalculatedDuesState,
  Expense,
  SiteSettings,
} from '../types';
import { formatApartmentLabel, formatMonthLabel } from '../lib/turkish';
import {
  buildMonthlySummaryMessage,
  buildReminderMessage,
  openWhatsAppShare,
} from '../lib/whatsappTemplates';
import {
  exportJsonBackup,
  exportSiteToExcel,
  parseJsonBackup,
} from '../lib/excelExport';

interface AdminSettingsTabProps {
  state: AppState;
  calc: CalculatedDuesState;
  isDemo: boolean;
  onCopyText: (text: string, label: string) => void;
  onSaveSettings: (settings: Partial<SiteSettings>) => Promise<void>;
  onUpdatePeriodDues: (monthKey: string, duesAmount: number) => Promise<void>;
  onUpdateCredentials: (newPin?: string, newAdminPassword?: string) => Promise<void>;
  onSaveApartment: (apt: Partial<Apartment> & { block: string; number: string; sortOrder: number; residentName: string; altPayers: string[]; phone: string; isActive: boolean }) => Promise<void>;
  onBulkCreateApartments: (block: string, startNumber: number, endNumber: number) => Promise<void>;
  onDeleteApartment: (apartmentId: string) => Promise<void>;
  onRestoreBackup: (backup: AppState) => Promise<void>;
  onResetDemo?: () => Promise<void>;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  state,
  calc,
  isDemo,
  onCopyText,
  onSaveSettings,
  onUpdatePeriodDues,
  onUpdateCredentials,
  onSaveApartment,
  onBulkCreateApartments,
  onDeleteApartment,
  onRestoreBackup,
  onResetDemo,
}) => {
  const currentPeriodAmount =
    state.periods.find((p) => p.monthKey === calc.selectedMonthKey)?.duesAmount ??
    state.settings.defaultDuesAmount;

  const [siteName, setSiteName] = useState(state.settings.siteName);
  const [bankName, setBankName] = useState(state.settings.bankName);
  const [iban, setIban] = useState(state.settings.iban);
  const [accountHolder, setAccountHolder] = useState(state.settings.accountHolder);
  const [defaultDues, setDefaultDues] = useState(String(state.settings.defaultDuesAmount));
  const [monthDues, setMonthDues] = useState(String(currentPeriodAmount));
  const [dueDay, setDueDay] = useState(String(state.settings.dueDayOfMonth));
  const [openingCash, setOpeningCash] = useState(String(state.settings.openingCashBalance));
  const [shareUrl, setShareUrl] = useState(state.settings.siteShareUrl || '');

  // Şifreler
  const [newPin, setNewPin] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');

  // Toplu daire oluşturma
  const [bulkBlock, setBulkBlock] = useState('');
  const [bulkStart, setBulkStart] = useState('1');
  const [bulkEnd, setBulkEnd] = useState('12');

  // Daire düzenleme modalı
  const [aptModal, setAptModal] = useState(false);
  const [editApt, setEditApt] = useState<Apartment | null>(null);
  const [aptBlock, setAptBlock] = useState('');
  const [aptNum, setAptNum] = useState('');
  const [aptName, setAptName] = useState('');
  const [aptAlt, setAptAlt] = useState('');
  const [aptPhone, setAptPhone] = useState('');

  const monthExpenses: Expense[] = state.expenses.filter(
    (e) => e.monthKey === calc.selectedMonthKey
  );
  const summaryText = buildMonthlySummaryMessage(state.settings, calc, monthExpenses);
  const reminderText = buildReminderMessage(
    state.settings,
    calc.selectedMonthKey,
    currentPeriodAmount
  );

  const openNewApt = () => {
    setEditApt(null);
    setAptBlock('');
    setAptNum(String(state.apartments.length + 1));
    setAptName('');
    setAptAlt('');
    setAptPhone('');
    setAptModal(true);
  };

  const openEditApt = (a: Apartment) => {
    setEditApt(a);
    setAptBlock(a.block || '');
    setAptNum(a.number);
    setAptName(a.residentName || '');
    setAptAlt((a.altPayers || []).join(', '));
    setAptPhone(a.phone || '');
    setAptModal(true);
  };

  const handleSaveAptForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aptNum.trim()) return;
    await onSaveApartment({
      id: editApt?.id,
      block: aptBlock.trim().toUpperCase(),
      number: aptNum.trim(),
      sortOrder: editApt?.sortOrder ?? state.apartments.length + 1,
      residentName: aptName.trim(),
      altPayers: aptAlt
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      phone: aptPhone.trim(),
      isActive: true,
    });
    setAptModal(false);
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      siteName: siteName.trim() || state.settings.siteName,
      bankName: bankName.trim(),
      iban: iban.replace(/\s+/g, '').toUpperCase(),
      accountHolder: accountHolder.trim(),
      defaultDuesAmount: Math.max(0, Number(defaultDues) || 0),
      dueDayOfMonth: Math.min(28, Math.max(1, Number(dueDay) || 15)),
      openingCashBalance: Number(openingCash) || 0,
      siteShareUrl: shareUrl.trim(),
    });
    const mAmt = Number(monthDues);
    if (Number.isFinite(mAmt) && mAmt >= 0) {
      await onUpdatePeriodDues(calc.selectedMonthKey, mAmt);
    }
  };

  const handleBackupImport = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const backup = parseJsonBackup(text);
      if (window.confirm('Mevcut veriler bu yedekle değiştirilsin mi?')) {
        await onRestoreBackup(backup);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Yedek dosyası okunamadı.');
    }
    ev.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* 1. WhatsApp Paylaşım Merkezi */}
      <section className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-3.5">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-[#15803D]" />
          <h2 className="text-lg font-extrabold text-[#182230]">
            WhatsApp Paylaşım Merkezi
          </h2>
        </div>
        <p className="text-xs text-[#526071]">
          Sıfır maliyetle site grubunda aylık özet veya aidat hatırlatması paylaşın.
        </p>

        <div className="space-y-2 rounded-2xl border border-[#E2DFD7] bg-[#F8F7F4] p-3.5">
          <div className="text-xs font-extrabold text-[#182230]">Aylık Durum Özeti</div>
          <pre className="whitespace-pre-wrap font-sans text-xs text-[#526071] leading-relaxed">
            {summaryText}
          </pre>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => openWhatsAppShare(summaryText)}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#15803D] px-3 text-xs font-extrabold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp&apos;ta Paylaş</span>
            </button>
            <button
              type="button"
              onClick={() => onCopyText(summaryText, 'Aylık özet metni')}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#E2DFD7] bg-white px-3.5 text-xs font-bold text-[#182230]"
            >
              <Copy className="h-4 w-4" />
              <span>Kopyala</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 rounded-2xl border border-[#E2DFD7] bg-[#F8F7F4] p-3.5">
          <div className="text-xs font-extrabold text-[#182230]">Aidat Hatırlatma Mesajı</div>
          <pre className="whitespace-pre-wrap font-sans text-xs text-[#526071] leading-relaxed">
            {reminderText}
          </pre>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => openWhatsAppShare(reminderText)}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3 text-xs font-extrabold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp&apos;ta Paylaş</span>
            </button>
            <button
              type="button"
              onClick={() => onCopyText(reminderText, 'Hatırlatma metni')}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#E2DFD7] bg-white px-3.5 text-xs font-bold text-[#182230]"
            >
              <Copy className="h-4 w-4" />
              <span>Kopyala</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Site & Aidat Ayarları */}
      <form
        onSubmit={handleSaveGeneral}
        className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-3"
      >
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[#0F4C5C]" />
          <h2 className="text-lg font-extrabold text-[#182230]">Site ve Aidat Ayarları</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">Site / Apartman Adı</label>
            <input
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">Banka Adı</label>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#526071]">Site IBAN</label>
            <input
              type="text"
              value={iban}
              onChange={(e) => setIban(e.target.value)}
              placeholder="TR..."
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold tracking-wide"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">Hesap Sahibi</label>
            <input
              type="text"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">Son Ödeme Günü</label>
            <input
              type="number"
              min="1"
              max="28"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">
              {formatMonthLabel(calc.selectedMonthKey)} Sabit Aidatı (₺)
            </label>
            <input
              type="number"
              value={monthDues}
              onChange={(e) => setMonthDues(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">
              Varsayılan Aidat (Yeni Aylar)
            </label>
            <input
              type="number"
              value={defaultDues}
              onChange={(e) => setDefaultDues(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">
              Başlangıç Kasa Devri (₺)
            </label>
            <input
              type="number"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">
              Paylaşım Linki (GitHub Pages URL)
            </label>
            <input
              type="text"
              placeholder="https://..."
              value={shareUrl}
              onChange={(e) => setShareUrl(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F4C5C] text-sm font-extrabold text-white"
        >
          <Save className="h-4 w-4" />
          <span>Ayarları Kaydet</span>
        </button>
      </form>

      {/* 3. Daire Yönetimi */}
      <section className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#0F4C5C]" />
            <h2 className="text-lg font-extrabold text-[#182230]">
              Daireler ({state.apartments.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={openNewApt}
            className="flex min-h-[42px] items-center gap-1 rounded-xl bg-[#0F4C5C] px-3 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Daire Ekle</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[#F8F7F4] p-3 border border-[#E2DFD7] space-y-2">
          <div className="text-xs font-bold text-[#526071]">Hızlı Toplu Daire Oluştur</div>
          <div className="grid grid-cols-4 gap-2">
            <input
              type="text"
              placeholder="Blok (A)"
              value={bulkBlock}
              onChange={(e) => setBulkBlock(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#D6D3C8] bg-white px-2 text-xs font-bold"
            />
            <input
              type="number"
              min="1"
              placeholder="İlk No"
              value={bulkStart}
              onChange={(e) => setBulkStart(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#D6D3C8] bg-white px-2 text-xs font-bold"
            />
            <input
              type="number"
              min="1"
              placeholder="Son No"
              value={bulkEnd}
              onChange={(e) => setBulkEnd(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#D6D3C8] bg-white px-2 text-xs font-bold"
            />
            <button
              type="button"
              onClick={() =>
                void onBulkCreateApartments(
                  bulkBlock,
                  Number(bulkStart) || 1,
                  Number(bulkEnd) || 12
                )
              }
              className="min-h-[42px] rounded-xl bg-[#0F4C5C]/15 text-xs font-extrabold text-[#0F4C5C]"
            >
              Oluştur
            </button>
          </div>
        </div>

        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {state.apartments.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <div className="truncate font-extrabold text-[#182230]">
                  {formatApartmentLabel(a)} — {a.residentName || 'İsimsiz'}
                </div>
                {a.altPayers && a.altPayers.length > 0 && (
                  <div className="truncate text-[11px] text-[#526071]">
                    Alt. ödeyen: {a.altPayers.join(', ')}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => openEditApt(a)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2DFD7] bg-white text-[#182230]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`${formatApartmentLabel(a)} silinsin mi?`)) {
                      void onDeleteApartment(a.id);
                    }
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Giriş Şifreleri */}
      <section className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[#0F4C5C]" />
          <h2 className="text-lg font-extrabold text-[#182230]">Giriş Şifreleri</h2>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            placeholder="Yeni Site Kodu (PIN, en az 4 hane)"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            className="min-h-[46px] rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
          />
          <input
            type="text"
            placeholder="Yeni Yönetici Şifresi"
            value={newAdminPass}
            onChange={(e) => setNewAdminPass(e.target.value)}
            className="min-h-[46px] rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
          />
        </div>
        <button
          type="button"
          disabled={!newPin.trim() && !newAdminPass}
          onClick={async () => {
            await onUpdateCredentials(newPin.trim() || undefined, newAdminPass || undefined);
            setNewPin('');
            setNewAdminPass('');
          }}
          className="min-h-[48px] w-full rounded-2xl border border-[#0F4C5C] bg-white text-sm font-extrabold text-[#0F4C5C] disabled:opacity-40"
        >
          Şifreleri Güncelle
        </button>
      </section>

      {/* 5. Yedekleme & Rapor */}
      <section className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-2.5">
        <h2 className="text-lg font-extrabold text-[#182230]">Yedekleme ve Raporlar</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void exportSiteToExcel(state, calc)}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 text-sm font-bold text-white"
          >
            <Download className="h-4 w-4" />
            <span>Excel (.xlsx) İndir</span>
          </button>
          <button
            type="button"
            onClick={() => exportJsonBackup(state)}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-4 text-sm font-bold text-[#182230]"
          >
            <Download className="h-4 w-4" />
            <span>JSON Yedek İndir</span>
          </button>
          <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E2DFD7] bg-white px-4 text-sm font-bold text-[#0F4C5C]">
            <Upload className="h-4 w-4" />
            <span>JSON Yedek Yükle</span>
            <input type="file" accept=".json" onChange={handleBackupImport} className="hidden" />
          </label>
          {isDemo && onResetDemo && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Tüm demo verileri başlangıç haline sıfırlansın mı?')) {
                  void onResetDemo();
                }
              }}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-50 px-4 text-sm font-bold text-amber-900 border border-amber-200"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Demo Verisini Sıfırla</span>
            </button>
          )}
        </div>
      </section>

      {/* Daire Düzenleme Modalı */}
      {aptModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setAptModal(false)}
        >
          <form
            onSubmit={handleSaveAptForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#182230]">
                {editApt ? 'Daire Düzenle' : 'Yeni Daire'}
              </h3>
              <button
                type="button"
                onClick={() => setAptModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Blok (boş olabilir)"
                value={aptBlock}
                onChange={(e) => setAptBlock(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Daire No"
                value={aptNum}
                onChange={(e) => setAptNum(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold"
              />
            </div>
            <input
              type="text"
              placeholder="Sakin Ad Soyad (yalnızca yönetici görür)"
              value={aptName}
              onChange={(e) => setAptName(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
            />
            <input
              type="text"
              placeholder="Alternatif ödeyenler (virgülle: Eşi, Oğlu)"
              value={aptAlt}
              onChange={(e) => setAptAlt(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
            />
            <input
              type="tel"
              placeholder="Telefon (isteğe bağlı, gizli)"
              value={aptPhone}
              onChange={(e) => setAptPhone(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[50px] w-full rounded-2xl bg-[#0F4C5C] text-sm font-extrabold text-white"
            >
              Kaydet
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
