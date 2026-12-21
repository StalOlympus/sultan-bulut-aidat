const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_MONTH_LOOKUP: Record<string, string> = {
  ocak: '01',
  oca: '01',
  subat: '02',
  sub: '02',
  mart: '03',
  mar: '03',
  nisan: '04',
  nis: '04',
  mayis: '05',
  may: '05',
  haziran: '06',
  haz: '06',
  temmuz: '07',
  tem: '07',
  agustos: '08',
  agu: '08',
  eylul: '09',
  eyl: '09',
  ekim: '10',
  eki: '10',
  kasim: '11',
  kas: '11',
  aralik: '12',
  ara: '12',
};

export function toInitials(fullName?: string | null): string {
  if (!fullName) return '-';
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '-';
  return parts
    .map((p) => `${p.charAt(0).toLocaleUpperCase('tr-TR')}.`)
    .join(' ');
}

export function normalizeTurkish(text: string): string {
  return text
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 's')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'g')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/Ö/g, 'o')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'c')
    .replace(/ç/g, 'c')
    .replace(/Â|â/g, 'a')
    .replace(/Î|î/g, 'i')
    .replace(/Û|û/g, 'u')
    .toLowerCase()
    .replace(/[^a-z0-9\s./:-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatTRY(amount: number): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  const hasDecimals = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rounded);
  return `${formatted} ₺`;
}

export function formatMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${TURKISH_MONTHS[monthIdx]} ${year}`;
}

export function formatShortMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1].slice(2);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${TURKISH_MONTHS[monthIdx].slice(0, 3)} '${year}`;
}

export function formatDateTR(isoDate?: string | null): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function formatApartmentLabel(apt: { block?: string | null; number: string }): string {
  const block = (apt.block || '').trim();
  if (!block) return `Daire ${apt.number}`;
  return `${block} Blok • Daire ${apt.number}`;
}

export function formatApartmentShort(apt: { block?: string | null; number: string }): string {
  const block = (apt.block || '').trim();
  if (!block) return `D:${apt.number}`;
  return `${block}-${apt.number}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getCurrentMonthKey();
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + delta, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function monthKeyFromDate(isoDate?: string | null): string {
  if (!isoDate) return getCurrentMonthKey();
  const m = /^(\d{4}-\d{2})/.exec(isoDate);
  return m ? m[1] : getCurrentMonthKey();
}

export function lookupTurkishMonthNumber(name: string): string | null {
  const key = normalizeTurkish(name).replace(/[^a-z]/g, '');
  return TURKISH_MONTH_LOOKUP[key] || TURKISH_MONTH_LOOKUP[key.slice(0, 3)] || null;
}

export function sortApartments<T extends { sortOrder: number; block: string; number: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    const blockCmp = (a.block || '').localeCompare(b.block || '', 'tr-TR');
    if (blockCmp !== 0) return blockCmp;
    const numA = parseInt(a.number, 10);
    const numB = parseInt(b.number, 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
      return numA - numB;
    }
    return a.number.localeCompare(b.number, 'tr-TR');
  });
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatIbanPretty(iban?: string | null): string {
  const cleaned = (iban || '').replace(/\s+/g, '').toUpperCase();
  if (!cleaned) return '';
  return cleaned.replace(/(.{4})/g, '$1 ').trim();
}
