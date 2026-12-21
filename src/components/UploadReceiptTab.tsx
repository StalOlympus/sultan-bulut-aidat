import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileSearch,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Apartment, ExtraCharge, ReceiptParseResult, SessionRole } from '../types';
import { analyzeReceiptFile } from '../lib/receiptParser';
import {
  formatApartmentLabel,
  formatMonthLabel,
  formatTRY,
  getTodayISO,
} from '../lib/turkish';

interface UploadReceiptTabProps {
  role: SessionRole;
  apartments: Apartment[];
  extraCharges: ExtraCharge[];
  selectedMonthKey: string;
  expectedDues: number;
  defaultApartmentId: string | null;
  defaultExtraChargeId?: string | null;
  onSubmitReceipt: (payload: {
    apartmentId: string | null;
    declaredAmount: number | null;
    paymentDate: string | null;
    targetMonthKey: string | null;
    extraChargeId: string | null;
    payerName: string;
    note: string;
    analysis: ReceiptParseResult | null;
    blob: { dataUrl: string; mimeType: string; fileName: string } | null;
  }) => Promise<void>;
}

export const UploadReceiptTab: React.FC<UploadReceiptTabProps> = ({
  role,
  apartments,
  extraCharges,
  selectedMonthKey,
  expectedDues,
  defaultApartmentId,
  defaultExtraChargeId = null,
  onSubmitReceipt,
}) => {
  const [apartmentId, setApartmentId] = useState<string>(defaultApartmentId || '');
  const [extraChargeId, setExtraChargeId] = useState<string>(defaultExtraChargeId || '');
  const [amount, setAmount] = useState<string>(expectedDues > 0 ? String(expectedDues) : '');
  const [paymentDate, setPaymentDate] = useState<string>(getTodayISO());
  const [payerName, setPayerName] = useState('');
  const [note, setNote] = useState('');
  const [fileName, setFileName] = useState('');
  const [compressedBlob, setCompressedBlob] = useState<{
    dataUrl: string;
    mimeType: string;
    fileName: string;
    approxKB: number;
  } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [analysis, setAnalysis] = useState<ReceiptParseResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (defaultApartmentId && !apartmentId) {
      setApartmentId(defaultApartmentId);
    }
  }, [defaultApartmentId, apartmentId]);

  useEffect(() => {
    if (defaultExtraChargeId) {
      setExtraChargeId(defaultExtraChargeId);
      const found = extraCharges.find((x) => x.id === defaultExtraChargeId);
      if (found) setAmount(String(found.amountPerApartment));
    }
  }, [defaultExtraChargeId, extraCharges]);

  const activeExtras = extraCharges.filter((x) => x.isActive !== false);
  const selectedExtra = activeExtras.find((x) => x.id === extraChargeId) || null;
  const effectiveExpected = selectedExtra ? selectedExtra.amountPerApartment : expectedDues;

  const handleFilePick = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setSubmittedOk(false);
    setFileName(file.name);
    setAnalyzing(true);
    setAnalysis(null);
    setProgressLabel('Dekont hazırlanıyor...');
    setProgressPct(10);

    try {
      const result = await analyzeReceiptFile(
        file,
        apartments,
        effectiveExpected,
        (label, pct) => {
          setProgressLabel(label);
          setProgressPct(pct);
        }
      );

      setCompressedBlob({
        dataUrl: result.compressedDataUrl,
        mimeType: result.mimeType,
        fileName: file.name,
        approxKB: result.approxKB,
      });
      setAnalysis(result.analysis);

      if (result.analysis.amount !== null) {
        setAmount(String(result.analysis.amount));
      }
      if (result.analysis.paymentDate) {
        setPaymentDate(result.analysis.paymentDate);
      }
      if (result.analysis.senderName) {
        setPayerName(result.analysis.senderName);
      }
      if (result.analysis.detectedApartmentId) {
        setApartmentId(result.analysis.detectedApartmentId);
      }
    } catch (err) {
      setProgressLabel(
        'Otomatik okuma yapılamadı, dekontu yine de yöneticiye gönderebilirsiniz.'
      );
      setProgressPct(100);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSubmitting(true);
    try {
      const numAmount = amount ? Number(amount.replace(',', '.')) : null;
      await onSubmitReceipt({
        apartmentId: apartmentId || null,
        declaredAmount: numAmount && Number.isFinite(numAmount) ? numAmount : null,
        paymentDate: paymentDate || null,
        targetMonthKey: extraChargeId ? null : selectedMonthKey,
        extraChargeId: extraChargeId || null,
        payerName: payerName.trim(),
        note: note.trim(),
        analysis,
        blob: compressedBlob
          ? {
              dataUrl: compressedBlob.dataUrl,
              mimeType: compressedBlob.mimeType,
              fileName: compressedBlob.fileName,
            }
          : null,
      });
      setSubmittedOk(true);
      setCompressedBlob(null);
      setFileName('');
      setAnalysis(null);
      setNote('');
      setPayerName('');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedOk) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#15803D]/12 text-[#15803D]">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h2 className="text-xl font-extrabold text-[#182230]">
          Dekontunuz Yöneticiye İletildi!
        </h2>
        <p className="text-base text-[#526071]">
          Yönetici kontrol edip onayladığında daireniz listede otomatik olarak{' '}
          <strong className="text-[#15803D]">ÖDENDİ</strong> görünecektir.
        </p>
        <button
          type="button"
          onClick={() => setSubmittedOk(false)}
          className="min-h-[52px] rounded-2xl bg-[#0F4C5C] px-6 text-base font-bold text-white"
        >
          Yeni Dekont Gönder
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-2">
        <h2 className="text-xl font-extrabold text-[#182230]">Dekont Gönder</h2>
        <p className="text-sm text-[#526071]">
          Havale / EFT dekontunuzun fotoğrafını veya PDF dosyasını seçin. Sistem tutar ve tarihi
          telefonunuzda otomatik okur, yönetici tek tıkla onaylar.
        </p>
        <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Gizlilik: Gönderdiğiniz dekont yalnızca yöneticiye görünür.</span>
        </div>
      </div>

      {/* Adım 1: Daire Seçimi */}
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-2">
        <label htmlFor="upload-apt" className="block text-base font-extrabold text-[#182230]">
          1. Hangi Daire İçin?
        </label>
        <select
          id="upload-apt"
          value={apartmentId}
          onChange={(e) => setApartmentId(e.target.value)}
          className="min-h-[54px] w-full rounded-2xl border-2 border-[#D6D3C8] bg-[#F8F7F4] px-4 text-base font-bold text-[#182230] focus:border-[#0F4C5C]"
        >
          <option value="">Daire seçin (isterseniz boş bırakın)</option>
          {apartments
            .filter((a) => a.isActive)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {formatApartmentLabel(a)} —{' '}
                {role === 'admin' ? a.residentName || a.residentInitials : a.residentInitials}
              </option>
            ))}
        </select>
        {activeExtras.length > 0 && (
          <div className="pt-2">
            <label htmlFor="upload-type" className="mb-1 block text-xs font-bold text-[#526071]">
              Ödeme Türü
            </label>
            <select
              id="upload-type"
              value={extraChargeId}
              onChange={(e) => {
                const nextId = e.target.value;
                setExtraChargeId(nextId);
                const found = activeExtras.find((x) => x.id === nextId);
                if (found) setAmount(String(found.amountPerApartment));
                else if (expectedDues > 0) setAmount(String(expectedDues));
              }}
              className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-bold text-[#182230]"
            >
              <option value="">Aylık Aidat ({formatTRY(expectedDues)})</option>
              {activeExtras.map((ec) => (
                <option key={ec.id} value={ec.id}>
                  Ekstra: {ec.title} ({formatTRY(ec.amountPerApartment)})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Adım 2: Dosya Yükle & Yerel Analiz */}
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-3">
        <div className="text-base font-extrabold text-[#182230]">
          2. Dekont Fotoğrafı veya PDF Seçin
        </div>

        <label className="flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#0F4C5C]/50 bg-[#0F4C5C]/5 p-5 text-center transition hover:bg-[#0F4C5C]/10">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F4C5C] text-white">
            <Camera className="h-6 w-6" />
          </div>
          <div className="text-base font-extrabold text-[#0F4C5C]">
            {fileName ? 'Farklı Dosya Seç' : 'Fotoğraf Çek / Dosya Seç'}
          </div>
          <div className="text-xs font-medium text-[#526071]">
            {fileName || 'Banka PDF dekontu veya ekran görüntüsü (JPG/PNG)'}
          </div>
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={handleFilePick}
            className="hidden"
          />
        </label>

        {analyzing && (
          <div className="space-y-2 rounded-2xl bg-[#F8F7F4] p-4 border border-[#E2DFD7]">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F4C5C]">
              <FileSearch className="h-4 w-4 animate-pulse" />
              <span>{progressLabel}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2DFD7]">
              <div
                className="h-full rounded-full bg-[#0F4C5C] transition-all"
                style={{ width: `${Math.max(8, progressPct)}%` }}
              />
            </div>
            <p className="text-[11px] text-[#526071]">
              Analiz telefonunuzda yapılır (internet API kullanılmaz).
            </p>
          </div>
        )}

        {compressedBlob && (
          <div className="flex items-center gap-3 rounded-2xl border border-[#E2DFD7] bg-[#F8F7F4] p-3">
            <img
              src={compressedBlob.dataUrl}
              alt="Dekont önizleme"
              className="h-20 w-16 shrink-0 rounded-lg border border-[#E2DFD7] bg-white object-cover"
            />
            <div className="min-w-0 flex-1 text-xs">
              <div className="truncate font-bold text-[#182230]">{compressedBlob.fileName}</div>
              <div className="mt-0.5 text-[#526071]">
                Otomatik sıkıştırıldı: <strong>~{compressedBlob.approxKB} KB</strong>
              </div>
              {analysis && (
                <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#0F4C5C]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0F4C5C]">
                  <Sparkles className="h-3 w-3" />
                  Yerel Analiz Güveni: %{analysis.confidence}
                </div>
              )}
            </div>
          </div>
        )}

        {analysis && analysis.matchReasons.length > 0 && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 space-y-1">
            <div className="font-extrabold">Dekontta Bulunan İpuçları:</div>
            {analysis.matchReasons.map((r, i) => (
              <div key={i}>• {r}</div>
            ))}
          </div>
        )}
      </div>

      {/* Adım 3: Bilgileri Kontrol Et ve Gönder */}
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-5 shadow-2xs space-y-3.5">
        <div className="text-base font-extrabold text-[#182230]">
          3. Kontrol Et ve Gönder
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">
              Tutar (₺)
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              placeholder={expectedDues ? String(expectedDues) : '1500'}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="min-h-[50px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-base font-bold text-[#182230]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#526071]">
              Ödeme Tarihi
            </label>
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="min-h-[50px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm font-semibold text-[#182230]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#526071]">
            Gönderen Adı (Farklı hesaptan atıldıysa yazın)
          </label>
          <input
            type="text"
            placeholder="Örn: Oğlum / Eşim üzerinden gönderildi"
            value={payerName}
            onChange={(e) => setPayerName(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm text-[#182230]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#526071]">
            Kısa Not ({formatMonthLabel(selectedMonthKey)} • {formatTRY(expectedDues)})
          </label>
          <input
            type="text"
            placeholder="İsteğe bağlı açıklama"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-[#D6D3C8] bg-[#F8F7F4] px-3 text-sm text-[#182230]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || analyzing || (!compressedBlob && !amount)}
          className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#15803D] px-5 text-lg font-extrabold text-white shadow-sm hover:bg-[#116831] disabled:opacity-50"
        >
          <Send className="h-5 w-5" />
          <span>{submitting ? 'Gönderiliyor...' : 'Yöneticiye Gönder'}</span>
        </button>
      </div>
    </form>
  );
};
