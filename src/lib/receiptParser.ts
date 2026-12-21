import { Apartment, ReceiptParseResult } from '../types';
import {
  formatApartmentLabel,
  lookupTurkishMonthNumber,
  normalizeTurkish,
} from './turkish';
import { compressImageFile, renderPdfPageToDataUrl } from './imageCompress';

const FEE_KEYWORDS = [
  'masraf',
  'ucret',
  'komisyon',
  'bsmv',
  'kkdf',
  'vergi',
  'islem ucreti',
  'havale ucreti',
  'eft ucreti',
  'fast ucreti',
  'bakiye',
  'kalan',
];

const AMOUNT_KEYWORDS = [
  'islem tutari',
  'gonderilen tutar',
  'transfer tutari',
  'havale tutari',
  'eft tutari',
  'fast tutari',
  'toplam tutar',
  'odenen tutar',
  'tutar',
  'miktar',
  'meblag',
];

const SENDER_LABELS = [
  'gonderen adi',
  'gonderen ad soyad',
  'gonderen',
  'havale gonderen',
  'ad soyad',
  'hesap sahibi',
  'musteri adi',
  'borclu',
  'emir veren',
];

function parseTurkishNumber(raw: string): number | null {
  let s = raw.trim().replace(/\s+/g, '');
  if (!s) return null;
  // Hem nokta hem virgül varsa: hangisi sondaysa o ondalık ayraçtır
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    const after = s.length - lastComma - 1;
    if (after === 1 || after === 2) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastDot > -1) {
    const after = s.length - lastDot - 1;
    if (after === 3 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    }
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

export function extractBestAmount(
  rawText: string,
  expectedDues: number
): { amount: number | null; score: number; reason: string | null } {
  const lines = rawText.split(/\r?\n/);
  const candidates: Array<{ value: number; score: number; reason: string }> = [];

  const amountRegex =
    /(?:(?:TRY|TL|₺)\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{2,6}(?:[.,]\d{1,2})?)(?:\s*(?:TL|TRY|₺))?/gi;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const norm = normalizeTurkish(line);

    const isFeeLine = FEE_KEYWORDS.some((kw) => norm.includes(kw));
    const isAmountLine = AMOUNT_KEYWORDS.some((kw) => norm.includes(kw));
    const hasCurrency = /\b(tl|try)\b|₺/i.test(line);

    let match: RegExpExecArray | null;
    amountRegex.lastIndex = 0;
    while ((match = amountRegex.exec(line)) !== null) {
      const token = match[0];
      const numRaw = match[1];
      // Tarih veya IBAN parçası veya yıl eleme
      const before = line.slice(Math.max(0, match.index - 4), match.index);
      const after = line.slice(match.index + token.length, match.index + token.length + 4);
      if (/\d[./-]$/.test(before) || /^[./-]\d/.test(after)) continue;
      if (/^tr\d/i.test(line.slice(Math.max(0, match.index - 2), match.index + 6))) continue;
      if (/\d{10,}/.test(numRaw.replace(/[.,]/g, ''))) continue;

      const value = parseTurkishNumber(numRaw);
      if (value === null) continue;
      if (value < 50 || value > 500_000) continue;

      // Düz 2020-2035 arası sayı ve para birimi/etiket yoksa yıl olabilir
      if (!hasCurrency && !isAmountLine && value >= 2020 && value <= 2035 && Number.isInteger(value)) {
        continue;
      }

      let score = 0;
      const reasons: string[] = [];

      if (hasCurrency) {
        score += 30;
      }
      if (isAmountLine) {
        score += 38;
        reasons.push('Tutar satırından okundu');
      }
      if (isFeeLine) {
        score -= 55;
      }
      if (value < 100 && !isAmountLine) {
        score -= 20;
      }
      if (expectedDues > 0) {
        if (Math.abs(value - expectedDues) < 0.5) {
          score += 45;
          reasons.push('Aylık aidat tutarıyla birebir eşleşiyor');
        } else {
          const ratio = value / expectedDues;
          if (ratio >= 2 && ratio <= 12 && Math.abs(ratio - Math.round(ratio)) < 0.01) {
            score += 30;
            reasons.push(`${Math.round(ratio)} aylık aidat katı`);
          }
        }
      }

      candidates.push({
        value,
        score,
        reason: reasons[0] || (hasCurrency ? 'Para birimiyle bulundu' : 'Metinden çıkarıldı'),
      });
    }
  }

  if (candidates.length === 0) {
    return { amount: null, score: 0, reason: null };
  }

  candidates.sort((a, b) => b.score - a.score || b.value - a.value);
  const best = candidates[0];
  return {
    amount: best.value,
    score: Math.max(0, Math.min(100, best.score)),
    reason: best.reason,
  };
}

export function extractDateISO(rawText: string): string | null {
  // 1) DD.MM.YYYY veya DD/MM/YYYY veya DD-MM-YYYY
  const dmy = /\b(0?[1-9]|[12]\d|3[01])[./-](0?[1-9]|1[0-2])[./-](20\d{2})\b/.exec(rawText);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }

  // 2) YYYY-MM-DD
  const ymd = /\b(20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/.exec(rawText);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }

  // 3) "15 Aralık 2026" gibi Türkçe ay ismi
  const norm = normalizeTurkish(rawText);
  const textDate = /\b(0?[1-9]|[12]\d|3[01])\s+([a-z]{3,10})\s+(20\d{2})\b/.exec(norm);
  if (textDate) {
    const mm = lookupTurkishMonthNumber(textDate[2]);
    if (mm) {
      return `${textDate[3]}-${mm}-${textDate[1].padStart(2, '0')}`;
    }
  }

  return null;
}

export function extractSenderName(rawText: string): string | null {
  const lines = rawText.split(/\r?\n/);
  for (const line of lines) {
    const norm = normalizeTurkish(line);
    for (const label of SENDER_LABELS) {
      const idx = norm.indexOf(label);
      if (idx === -1) continue;
      const parts = line.split(/[:\t]+/);
      if (parts.length >= 2) {
        const candidate = parts.slice(1).join(' ').trim();
        const cleaned = candidate.replace(/\b(TR\d{2}.*|IBAN.*|\d{6,}.*)$/i, '').trim();
        if (cleaned.length >= 4 && cleaned.length <= 60 && /[a-zA-ZçğıöşüÇĞİÖŞÜ]{2,}/.test(cleaned)) {
          return cleaned;
        }
      }
    }
  }
  return null;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function tokenSimilar(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4) {
    const maxDist = Math.max(a.length, b.length) >= 7 ? 2 : 1;
    return levenshtein(a, b) <= maxDist;
  }
  return false;
}

function nameMatchScore(haystackTokens: string[], fullName: string): number {
  const norm = normalizeTurkish(fullName).replace(/[^a-z\s]/g, ' ');
  const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return 0;

  let matched = 0;
  for (const target of tokens) {
    if (haystackTokens.some((h) => tokenSimilar(h, target))) {
      matched += 1;
    }
  }

  if (matched === tokens.length && tokens.length >= 2) return 55;
  if (matched >= 2) return 42;
  if (matched === 1 && tokens.length === 1 && tokens[0].length >= 4) return 35;
  return 0;
}

export function matchApartmentFromText(
  rawText: string,
  apartments: Apartment[]
): { apartment: Apartment | null; score: number; reasons: string[] } {
  const norm = normalizeTurkish(rawText);
  const haystackTokens = norm
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  // Daire numarası desenleri
  const aptNumMatches = new Set<string>();
  const blockAptMatches: Array<{ block: string; number: string }> = [];

  const blockPattern = /\b([a-z])\s*(?:blok|blk)?\s*[-/:]?\s*(?:daire|d\.?|no\.?)?\s*(\d{1,3})\b/g;
  let bm: RegExpExecArray | null;
  while ((bm = blockPattern.exec(norm)) !== null) {
    const full = bm[0];
    // Tarih veya TL gibi eşleşmeleri engelle
    if (/(?:blok|blk|daire|d\.?|no\.?|[-/])/.test(full)) {
      blockAptMatches.push({ block: bm[1].toUpperCase(), number: String(Number(bm[2])) });
    }
  }

  const dairePatterns = [
    /\bdaire\s*(?:no\.?|numarasi)?\s*[:#.-]?\s*(\d{1,3})\b/g,
    /\bd\s*[:.]\s*(\d{1,3})\b/g,
    /\bno\s*[:.]\s*(\d{1,3})\b/g,
  ];
  for (const re of dairePatterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(norm)) !== null) {
      aptNumMatches.add(String(Number(m[1])));
    }
  }

  let bestApt: Apartment | null = null;
  let bestScore = 0;
  let bestReasons: string[] = [];

  for (const apt of apartments) {
    if (!apt.isActive) continue;
    let score = 0;
    const reasons: string[] = [];
    const aptNum = String(Number(apt.number)) === 'NaN' ? apt.number.trim() : String(Number(apt.number));
    const aptBlock = (apt.block || '').trim().toUpperCase();

    // Blok + daire birebir eşleşmesi
    if (
      aptBlock &&
      blockAptMatches.some((x) => x.block === aptBlock && x.number === aptNum)
    ) {
      score += 55;
      reasons.push(`Blok ve daire (${formatApartmentLabel(apt)}) metinde bulundu`);
    } else if (aptNumMatches.has(aptNum)) {
      // Blok yoksa veya birden fazla blokta aynı numara olabilir
      const sameNumCount = apartments.filter(
        (a) => a.isActive && String(Number(a.number)) === aptNum
      ).length;
      score += sameNumCount === 1 ? 45 : 22;
      reasons.push(`Daire no (${apt.number}) açıklamada geçiyor`);
    }

    // Sakin tam adı eşleşmesi (yalnızca yönetici / local tam veri mevcutsa)
    if (apt.residentName) {
      const nScore = nameMatchScore(haystackTokens, apt.residentName);
      if (nScore > 0) {
        score += nScore;
        reasons.push('Gönderen adı sakin kaydıyla eşleşiyor');
      }
    }

    // Alternatif ödeyen isimleri (eş / çocuk / akraba)
    if (apt.altPayers && apt.altPayers.length > 0) {
      for (const alt of apt.altPayers) {
        const aScore = nameMatchScore(haystackTokens, alt);
        if (aScore > 0) {
          score += aScore;
          reasons.push(`Alternatif ödeyen eşleşmesi (${alt})`);
          break;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestApt = apt;
      bestReasons = reasons;
    }
  }

  return {
    apartment: bestApt,
    score: Math.min(100, bestScore),
    reasons: bestReasons,
  };
}

export function parseReceiptText(
  rawText: string,
  apartments: Apartment[],
  expectedDues: number,
  usedOcr = false
): ReceiptParseResult {
  const amountRes = extractBestAmount(rawText, expectedDues);
  const paymentDate = extractDateISO(rawText);
  const senderName = extractSenderName(rawText);
  const aptRes = matchApartmentFromText(rawText, apartments);

  const matchReasons: string[] = [];
  let confidence = 0;

  if (amountRes.amount !== null) {
    confidence += amountRes.score >= 50 ? 40 : 25;
    if (amountRes.reason) matchReasons.push(`Tutar: ${amountRes.reason}`);
  }
  if (paymentDate) {
    confidence += 15;
    matchReasons.push('İşlem tarihi bulundu');
  }
  if (aptRes.apartment) {
    confidence += Math.min(45, aptRes.score);
    matchReasons.push(...aptRes.reasons);
  }
  if (senderName && !matchReasons.some((r) => r.includes('Gönderen'))) {
    matchReasons.push(`Gönderen satırı okundu: ${senderName}`);
  }

  return {
    amount: amountRes.amount,
    paymentDate,
    senderName,
    detectedApartmentId: aptRes.apartment?.id || null,
    detectedApartmentLabel: aptRes.apartment
      ? formatApartmentLabel(aptRes.apartment)
      : null,
    confidence: Math.max(0, Math.min(100, Math.round(confidence))),
    matchReasons,
    rawTextExcerpt: rawText.trim().slice(0, 600),
    usedOcr,
  };
}

async function runTurkishOcr(
  imageSource: string | File | Blob,
  onProgress?: (label: string, pct: number) => void
): Promise<string> {
  onProgress?.('Yerel OCR motoru yükleniyor...', 35);
  const Tesseract = await import('tesseract.js');
  const result = await Tesseract.recognize(imageSource, 'tur', {
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.('Dekont yazıları okunuyor...', 45 + Math.round(m.progress * 45));
      } else if (m.status === 'loading language traineddata') {
        onProgress?.('Türkçe okuma sözlüğü hazırlanıyor...', 40);
      }
    },
  });
  return result?.data?.text || '';
}

export interface AnalyzedReceiptOutput {
  analysis: ReceiptParseResult;
  compressedDataUrl: string;
  mimeType: string;
  approxKB: number;
}

export async function analyzeReceiptFile(
  file: File,
  apartments: Apartment[],
  expectedDues: number,
  onProgress?: (label: string, pct: number) => void
): Promise<AnalyzedReceiptOutput> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    onProgress?.('PDF dekont okunuyor...', 15);
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

    let rawText = '';
    const pagesToRead = Math.min(pdf.numPages || 1, 2);
    for (let p = 1; p <= pagesToRead; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const pageLines: string[] = [];
      let lastY: number | null = null;
      let currentLine = '';

      for (const item of content.items as Array<{ str?: string; transform?: number[] }>) {
        if (!item.str) continue;
        const y = item.transform ? Math.round(item.transform[5]) : 0;
        if (lastY !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) pageLines.push(currentLine.trim());
          currentLine = item.str;
        } else {
          currentLine = currentLine ? `${currentLine} ${item.str}` : item.str;
        }
        lastY = y;
      }
      if (currentLine.trim()) pageLines.push(currentLine.trim());
      rawText += pageLines.join('\n') + '\n';
    }

    onProgress?.('Dekont önizlemesi sıkıştırılıyor...', 50);
    const preview = await renderPdfPageToDataUrl(pdf, 1, 1.5, 0.72);
    let usedOcr = false;

    // Taranmış PDF ise (metin çok kısa) yerel OCR dene
    if (rawText.replace(/\s+/g, '').length < 30) {
      usedOcr = true;
      try {
        rawText = await runTurkishOcr(preview.dataUrl, onProgress);
      } catch {
        // OCR başarısız olsa da yüklemeye izin ver
      }
    }

    onProgress?.('Tutar ve daire eşleştiriliyor...', 94);
    const analysis = parseReceiptText(rawText, apartments, expectedDues, usedOcr);
    onProgress?.('Analiz tamamlandı', 100);

    return {
      analysis,
      compressedDataUrl: preview.dataUrl,
      mimeType: preview.mimeType,
      approxKB: preview.approxKB,
    };
  }

  // Görsel dosyası
  onProgress?.('Görsel sıkıştırılıyor...', 15);
  const compressed = await compressImageFile(file, 1200, 0.72);
  let rawText = '';
  try {
    rawText = await runTurkishOcr(compressed.dataUrl, onProgress);
  } catch {
    rawText = '';
  }

  onProgress?.('Tutar ve daire eşleştiriliyor...', 94);
  const analysis = parseReceiptText(rawText, apartments, expectedDues, true);
  onProgress?.('Analiz tamamlandı', 100);

  return {
    analysis,
    compressedDataUrl: compressed.dataUrl,
    mimeType: compressed.mimeType,
    approxKB: compressed.approxKB,
  };
}
