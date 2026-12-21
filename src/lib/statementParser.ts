import { Apartment, ParsedStatementRow, Payment } from '../types';
import {
  extractDateISO,
  extractSenderName,
  matchApartmentFromText,
} from './receiptParser';
import { createId, getTodayISO, monthKeyFromDate, normalizeTurkish } from './turkish';

function parseAnyAmount(val: unknown): number | null {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return Math.round(val * 100) / 100;
  }
  if (typeof val !== 'string') return null;
  const cleaned = val
    .replace(/TL|TRY|₺|\s/gi, '')
    .trim();
  if (!cleaned) return null;

  const isNeg = cleaned.startsWith('-') || (cleaned.startsWith('(') && cleaned.endsWith(')'));
  const unsigned = cleaned.replace(/[()-]/g, '').replace(/^\+/, '');
  const lastComma = unsigned.lastIndexOf(',');
  const lastDot = unsigned.lastIndexOf('.');
  let normalized = unsigned;

  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      normalized = unsigned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = unsigned.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    const after = unsigned.length - lastComma - 1;
    normalized = after <= 2 ? unsigned.replace(',', '.') : unsigned.replace(/,/g, '');
  } else if (lastDot > -1) {
    const after = unsigned.length - lastDot - 1;
    if (after === 3 && /^\d{1,3}(\.\d{3})+$/.test(unsigned)) {
      normalized = unsigned.replace(/\./g, '');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return Math.round((isNeg ? -num : num) * 100) / 100;
}

function parseExcelDate(val: unknown): string | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    // Excel seri tarih
    const utcDays = Math.floor(val - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'string') {
    return extractDateISO(val);
  }
  return null;
}

function findColumnKey(headers: string[], candidates: string[]): string | null {
  const normHeaders = headers.map((h) => ({ raw: h, norm: normalizeTurkish(h) }));
  for (const cand of candidates) {
    const exact = normHeaders.find((h) => h.norm === cand);
    if (exact) return exact.raw;
  }
  for (const cand of candidates) {
    const partial = normHeaders.find((h) => h.norm.includes(cand));
    if (partial) return partial.raw;
  }
  return null;
}

export function parseStatementRows(
  rows: Record<string, unknown>[],
  apartments: Apartment[],
  expectedDues: number,
  existingPayments: Payment[] = [],
  defaultMonthKey?: string
): ParsedStatementRow[] {
  if (rows.length === 0) return [];

  const headerSet = new Set<string>();
  for (const r of rows) {
    Object.keys(r).forEach((k) => headerSet.add(k));
  }
  const headers = [...headerSet];

  const dateKey = findColumnKey(headers, ['islem tarihi', 'tarih', 'valor']);
  const descKey = findColumnKey(headers, [
    'islem aciklamasi',
    'aciklama',
    'detay',
    'gonderen',
    'hareket aciklamasi',
  ]);
  const senderKey = findColumnKey(headers, ['gonderen adi', 'gonderen', 'karsi taraf', 'ad soyad']);
  const creditKey = findColumnKey(headers, ['alacak', 'gelen', 'yatan', 'giris']);
  const debitKey = findColumnKey(headers, ['borc', 'giden', 'cekilen', 'cikis']);
  const amountKey = findColumnKey(headers, ['islem tutari', 'tutar', 'miktar', 'hareket tutari']);
  const dcTypeKey = findColumnKey(headers, ['borc/alacak', 'islem yonu', 'tur', 'yon']);

  const parsed: ParsedStatementRow[] = [];

  for (const row of rows) {
    let amount: number | null = null;

    if (creditKey) {
      const creditVal = parseAnyAmount(row[creditKey]);
      if (creditVal !== null && creditVal > 0) {
        amount = creditVal;
      }
    }
    if (amount === null && amountKey) {
      const rawAmt = parseAnyAmount(row[amountKey]);
      if (rawAmt !== null && rawAmt > 0) {
        // Yön kolonu varsa giden/borç satırlarını atla
        if (dcTypeKey) {
          const dir = normalizeTurkish(String(row[dcTypeKey] || ''));
          if (dir === 'b' || dir.includes('borc') || dir.includes('giden') || dir.includes('cikis')) {
            continue;
          }
        }
        amount = rawAmt;
      } else {
        continue; // Negatif / sıfır tutar (giden işlem)
      }
    }
    if (amount === null && debitKey && !creditKey) {
      continue;
    }
    if (amount === null || amount <= 0) continue;

    const paymentDate = (dateKey ? parseExcelDate(row[dateKey]) : null) || getTodayISO();
    const rawDesc = descKey ? String(row[descKey] ?? '').trim() : '';
    const rawSender = senderKey && senderKey !== descKey ? String(row[senderKey] ?? '').trim() : '';
    const combinedText = [rawSender, rawDesc].filter(Boolean).join(' - ');
    if (!combinedText) continue;

    const match = matchApartmentFromText(combinedText, apartments);
    const extractedSender = rawSender || extractSenderName(rawDesc);

    const reasons = [...match.reasons];
    let confidence = match.score;

    if (expectedDues > 0) {
      if (Math.abs(amount - expectedDues) < 0.5) {
        confidence += 20;
        reasons.push('Aidat tutarıyla birebir eşleşiyor');
      } else {
        const ratio = amount / expectedDues;
        if (ratio >= 2 && ratio <= 12 && Math.abs(ratio - Math.round(ratio)) < 0.01) {
          confidence += 12;
          reasons.push(`${Math.round(ratio)} aylık aidat katı`);
        }
      }
    }

    const isPossibleDuplicate = Boolean(
      match.apartment &&
        existingPayments.some(
          (p) =>
            p.apartmentId === match.apartment!.id &&
            Math.abs(p.amount - amount!) < 0.5 &&
            p.paymentDate === paymentDate
        )
    );

    const finalConfidence = Math.min(100, Math.round(confidence));

    parsed.push({
      rowId: createId('stmt'),
      selected: Boolean(match.apartment && !isPossibleDuplicate && finalConfidence >= 45),
      paymentDate,
      amount,
      description: combinedText,
      senderName: extractedSender || null,
      matchedApartmentId: match.apartment?.id || null,
      confidence: finalConfidence,
      matchReasons: reasons,
      isPossibleDuplicate,
      targetMonthKey: defaultMonthKey || monthKeyFromDate(paymentDate),
    });
  }

  return parsed;
}

export async function parseBankStatementFile(
  file: File,
  apartments: Apartment[],
  expectedDues: number,
  existingPayments: Payment[],
  defaultMonthKey?: string
): Promise<ParsedStatementRow[]> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
    const XLSX = await import('xlsx');
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) return [];
    const sheet = workbook.Sheets[firstSheetName];

    // Banka ekstrelerinin ilk satırlarında hesap özeti/başlık olabileceğinden doğru başlık satırını bul
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    let headerRowIdx = 0;
    for (let i = 0; i < Math.min(matrix.length, 25); i++) {
      const rowStr = normalizeTurkish((matrix[i] || []).map((c) => String(c || '')).join(' '));
      if (rowStr.includes('tarih') && (rowStr.includes('tutar') || rowStr.includes('alacak') || rowStr.includes('aciklama'))) {
        headerRowIdx = i;
        break;
      }
    }

    const headerCells = (matrix[headerRowIdx] || []).map((c, idx) =>
      String(c || '').trim() || `col_${idx}`
    );
    const records: Record<string, unknown>[] = [];
    for (let i = headerRowIdx + 1; i < matrix.length; i++) {
      const row = matrix[i] || [];
      const hasAny = row.some((c) => String(c ?? '').trim() !== '');
      if (!hasAny) continue;
      const rec: Record<string, unknown> = {};
      headerCells.forEach((h, idx) => {
        rec[h] = row[idx];
      });
      records.push(rec);
    }

    return parseStatementRows(records, apartments, expectedDues, existingPayments, defaultMonthKey);
  }

  if (lower.endsWith('.pdf')) {
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const rows: Record<string, unknown>[] = [];

    for (let p = 1; p <= Math.min(pdf.numPages || 1, 10); p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let lastY: number | null = null;
      let current = '';

      for (const item of content.items as Array<{ str?: string; transform?: number[] }>) {
        if (!item.str) continue;
        const y = item.transform ? Math.round(item.transform[5]) : 0;
        if (lastY !== null && Math.abs(y - lastY) > 4) {
          if (current.trim()) lines.push(current.trim());
          current = item.str;
        } else {
          current = current ? `${current} ${item.str}` : item.str;
        }
        lastY = y;
      }
      if (current.trim()) lines.push(current.trim());

      for (const line of lines) {
        const dateMatch = /\b(0?[1-9]|[12]\d|3[01])[./-](0?[1-9]|1[0-2])[./-](20\d{2})\b/.exec(line);
        const amtMatch = /([+-]?\s?\d{1,3}(?:\.\d{3})*,\d{2})\s*(?:TL|TRY|₺)?/i.exec(line);
        if (!dateMatch || !amtMatch) continue;
        const amount = parseAnyAmount(amtMatch[1]);
        if (amount === null || amount <= 0) continue;
        const desc = line.replace(dateMatch[0], '').replace(amtMatch[0], '').trim();
        if (desc.length < 3) continue;
        rows.push({
          Tarih: dateMatch[0],
          Açıklama: desc,
          Tutar: amount,
        });
      }
    }

    return parseStatementRows(rows, apartments, expectedDues, existingPayments, defaultMonthKey);
  }

  throw new Error('Lütfen Excel (.xlsx/.xls), CSV (.csv) veya PDF dosyası seçin.');
}
