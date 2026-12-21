import {
  Apartment,
  AppState,
  Expense,
  ExpenseTemplate,
  ExtraCharge,
  MediaBlob,
  MonthlyPeriod,
  Payment,
  PendingReceipt,
} from '../types';
import { getCurrentMonthKey, shiftMonthKey, toInitials } from '../lib/turkish';

export const DEMO_SITE_PIN = '1234';
export const DEMO_ADMIN_PASSWORD = 'yonetici123';

function svgDataUrl(title: string, subtitle: string, amount: string, footer: string, accent = '#0F4C5C'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="480" viewBox="0 0 760 480">
  <rect width="760" height="480" fill="#FFFFFF"/>
  <rect x="24" y="24" width="712" height="432" rx="16" fill="#F8F7F4" stroke="#E2DFD7" stroke-width="3"/>
  <rect x="24" y="24" width="712" height="84" rx="16" fill="${accent}"/>
  <rect x="24" y="76" width="712" height="32" fill="${accent}"/>
  <text x="56" y="76" font-family="Arial, sans-serif" font-size="30" font-weight="bold" fill="#FFFFFF">${title}</text>
  <text x="56" y="160" font-family="Arial, sans-serif" font-size="22" fill="#526071">${subtitle}</text>
  <line x1="56" y1="190" x2="704" y2="190" stroke="#D6D3C8" stroke-width="2" stroke-dasharray="6,6"/>
  <text x="56" y="255" font-family="Arial, sans-serif" font-size="20" fill="#526071">TUTAR</text>
  <text x="56" y="312" font-family="Arial, sans-serif" font-size="48" font-weight="bold" fill="#182230">${amount}</text>
  <line x1="56" y1="356" x2="704" y2="356" stroke="#D6D3C8" stroke-width="2"/>
  <text x="56" y="405" font-family="Arial, sans-serif" font-size="18" fill="#526071">${footer}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildSeedData(): { state: AppState; blobs: MediaBlob[] } {
  const currentMonth = getCurrentMonthKey();
  const m3 = shiftMonthKey(currentMonth, -3);
  const m2 = shiftMonthKey(currentMonth, -2);
  const m1 = shiftMonthKey(currentMonth, -1);
  const m0 = currentMonth;

  const rawApts: Array<{ id: string; block: string; num: string; name: string; alt?: string[]; phone?: string }> = [
    { id: 'apt-1', block: '', num: '1', name: 'Ahmet Yılmaz', phone: '0532 000 01 01' },
    { id: 'apt-2', block: '', num: '2', name: 'Fatma Kaya', alt: ['Mehmet Kaya'], phone: '0532 000 01 02' },
    { id: 'apt-3', block: '', num: '3', name: 'İbrahim Öztürk', phone: '0532 000 01 03' },
    { id: 'apt-4', block: '', num: '4', name: 'Ayşe Demir', alt: ['Zeynep Demir'], phone: '0532 000 01 04' },
    { id: 'apt-5', block: '', num: '5', name: 'Hasan Çelik', phone: '0532 000 01 05' },
    { id: 'apt-6', block: '', num: '6', name: 'Emine Şahin', phone: '0532 000 01 06' },
    { id: 'apt-7', block: '', num: '7', name: 'Mustafa Arslan', alt: ['Kerem Arslan'], phone: '0532 000 01 07' },
    { id: 'apt-8', block: '', num: '8', name: 'Hatice Aydın', phone: '0532 000 01 08' },
    { id: 'apt-9', block: '', num: '9', name: 'Hüseyin Yıldız', phone: '0532 000 01 09' },
    { id: 'apt-10', block: '', num: '10', name: 'Zeliha Kurt', phone: '0532 000 01 10' },
    { id: 'apt-11', block: '', num: '11', name: 'Osman Özdemir', phone: '0532 000 01 11' },
    { id: 'apt-12', block: '', num: '12', name: 'Meryem Koç', alt: ['Ali Koç'], phone: '0532 000 01 12' },
  ];

  const apartments: Apartment[] = rawApts.map((a, idx) => ({
    id: a.id,
    block: a.block,
    number: a.num,
    sortOrder: idx + 1,
    residentName: a.name,
    residentInitials: toInitials(a.name),
    altPayers: a.alt || [],
    phone: a.phone || '',
    isActive: true,
  }));

  // 3 ay önce 1.250 TL, son 3 ayda zamla 1.500 TL sabit aidat örneği
  const periods: MonthlyPeriod[] = [
    { monthKey: m3, duesAmount: 1250, notes: 'Dönem aidatı' },
    { monthKey: m2, duesAmount: 1500, notes: 'Güncel aidat tarifesi' },
    { monthKey: m1, duesAmount: 1500, notes: '' },
    { monthKey: m0, duesAmount: 1500, notes: '' },
  ];

  const payments: Payment[] = [];
  let pIdx = 1;
  const pushPay = (
    apartmentId: string,
    amount: number,
    date: string,
    method: 'havale' | 'nakit' | 'ekstre',
    targetMonthKey: string | null,
    payerName?: string,
    note?: string
  ) => {
    payments.push({
      id: `pay-${pIdx++}`,
      apartmentId,
      amount,
      paymentDate: date,
      method,
      targetMonthKey,
      payerName,
      note,
      receiptBlobId: null,
      createdAt: `${date}T10:00:00.000Z`,
    });
  };

  // Geçmiş 3 ay: çoğu daire ödemiş, 5 ve 11'de geçmişten kısmi/eksik borç olsun
  for (const apt of apartments) {
    pushPay(apt.id, 1250, `${m3}-08`, apt.id === 'apt-6' ? 'nakit' : 'havale', m3, apt.residentName);
    if (apt.id !== 'apt-11') {
      pushPay(apt.id, 1500, `${m2}-09`, apt.id === 'apt-8' ? 'nakit' : 'havale', m2, apt.residentName);
    }
    if (apt.id !== 'apt-5' && apt.id !== 'apt-11') {
      pushPay(apt.id, 1500, `${m1}-11`, apt.id === 'apt-6' ? 'nakit' : 'havale', m1, apt.residentName);
    }
  }
  // Daire 5 geçen ay 800 TL kısmi ödemiş olsun
  pushPay('apt-5', 800, `${m1}-14`, 'nakit', m1, 'Hasan Çelik', 'Kalanı gelecek hafta');

  // Bu ay (m0): 1,2,3,4,6,8,9 ödedi; 10 kısmi ödedi; 5,7,11,12 bekliyor (7'nin onay bekleyen dekontu var)
  pushPay('apt-1', 1500, `${m0}-03`, 'havale', m0, 'Ahmet Yılmaz');
  pushPay('apt-2', 1500, `${m0}-04`, 'havale', m0, 'Mehmet Kaya', 'Eşi üzerinden havale');
  pushPay('apt-3', 1500, `${m0}-05`, 'havale', m0, 'İbrahim Öztürk');
  pushPay('apt-4', 1500, `${m0}-06`, 'havale', m0, 'Zeynep Demir');
  pushPay('apt-6', 1500, `${m0}-07`, 'nakit', m0, 'Emine Şahin', 'Elden teslim alındı');
  pushPay('apt-8', 1500, `${m0}-08`, 'nakit', m0, 'Hatice Aydın', 'Elden teslim');
  pushPay('apt-9', 1500, `${m0}-09`, 'ekstre', m0, 'Hüseyin Yıldız');
  pushPay('apt-10', 1000, `${m0}-10`, 'havale', m0, 'Zeliha Kurt', 'Kısmi ödeme (500 ₺ kaldı)');

  const expenseTemplates: ExpenseTemplate[] = [
    { id: 'tpl-1', title: 'Ortak Alan Elektrik', category: 'elektrik', defaultAmount: 2450, dueDayOfMonth: 18, isActive: true },
    { id: 'tpl-2', title: 'Apartman Su Faturası', category: 'su', defaultAmount: 1100, dueDayOfMonth: 20, isActive: true },
    { id: 'tpl-3', title: 'Asansör Periyodik Bakım', category: 'asansor', defaultAmount: 1800, dueDayOfMonth: 15, isActive: true },
    { id: 'tpl-4', title: 'Merdiven & Bina Temizliği', category: 'temizlik', defaultAmount: 3500, dueDayOfMonth: 28, isActive: true },
    { id: 'tpl-5', title: 'Bahçe ve Ortak Giderler', category: 'bakim', defaultAmount: 650, dueDayOfMonth: 25, isActive: true },
  ];

  const invoiceBlob1: MediaBlob = {
    id: 'blob-inv-demo-1',
    kind: 'invoice',
    mimeType: 'image/svg+xml',
    fileName: `elektrik-faturasi-${m0}.svg`,
    createdAt: `${m0}-05T09:00:00.000Z`,
    dataUrl: svgDataUrl(
      'ÖRNEK ELEKTRİK FATURASI',
      `Çınar Apartmanı Ortak Alan • ${m0}`,
      '2.450,00 ₺',
      'Bu görsel demo modunda örnek fatura önizlemesidir.',
      '#0F4C5C'
    ),
  };

  const receiptBlob1: MediaBlob = {
    id: 'blob-rec-demo-1',
    kind: 'receipt',
    mimeType: 'image/svg+xml',
    fileName: `dekont-daire-7-${m0}.svg`,
    createdAt: `${m0}-12T14:20:00.000Z`,
    dataUrl: svgDataUrl(
      'ÖRNEK HAVALE / FAST DEKONTU',
      `Gönderen: Kerem Arslan • Açıklama: Daire 7 aidat`,
      '1.500,00 ₺',
      `İşlem Tarihi: ${m0}-12 • Alıcı: Çınar Apartmanı Yönetimi`,
      '#15803D'
    ),
  };

  const expenses: Expense[] = [
    // Geçmiş ay ödenmiş giderler
    { id: 'exp-prev-1', monthKey: m1, title: 'Ortak Alan Elektrik', category: 'elektrik', amount: 2300, dueDate: `${m1}-18`, isPaid: true, paidDate: `${m1}-16`, templateId: 'tpl-1', createdAt: `${m1}-01T08:00:00.000Z` },
    { id: 'exp-prev-2', monthKey: m1, title: 'Apartman Su Faturası', category: 'su', amount: 1050, dueDate: `${m1}-20`, isPaid: true, paidDate: `${m1}-19`, templateId: 'tpl-2', createdAt: `${m1}-01T08:00:00.000Z` },
    { id: 'exp-prev-3', monthKey: m1, title: 'Asansör Periyodik Bakım', category: 'asansor', amount: 1800, dueDate: `${m1}-15`, isPaid: true, paidDate: `${m1}-15`, templateId: 'tpl-3', createdAt: `${m1}-01T08:00:00.000Z` },
    { id: 'exp-prev-4', monthKey: m1, title: 'Merdiven & Bina Temizliği', category: 'temizlik', amount: 3500, dueDate: `${m1}-28`, isPaid: true, paidDate: `${m1}-28`, templateId: 'tpl-4', createdAt: `${m1}-01T08:00:00.000Z` },
    // Bu ay: 3 ödenmiş, 2 ödenmemiş
    { id: 'exp-1', monthKey: m0, title: 'Ortak Alan Elektrik', category: 'elektrik', amount: 2450, dueDate: `${m0}-18`, isPaid: true, paidDate: `${m0}-10`, templateId: 'tpl-1', invoiceBlobId: invoiceBlob1.id, note: 'Otomatik ödeme ile ödendi', createdAt: `${m0}-02T08:00:00.000Z` },
    { id: 'exp-2', monthKey: m0, title: 'Asansör Periyodik Bakım', category: 'asansor', amount: 1800, dueDate: `${m0}-15`, isPaid: true, paidDate: `${m0}-11`, templateId: 'tpl-3', note: 'Aylık bakım fişi alındı', createdAt: `${m0}-02T08:00:00.000Z` },
    { id: 'exp-3', monthKey: m0, title: 'Otomatik Kapı Kumanda Tamiri', category: 'bakim', amount: 950, dueDate: `${m0}-14`, isPaid: true, paidDate: `${m0}-09`, note: 'Tek seferlik arıza gideri', createdAt: `${m0}-09T08:00:00.000Z` },
    { id: 'exp-4', monthKey: m0, title: 'Apartman Su Faturası', category: 'su', amount: 1120, dueDate: `${m0}-20`, isPaid: false, templateId: 'tpl-2', createdAt: `${m0}-03T08:00:00.000Z` },
    { id: 'exp-5', monthKey: m0, title: 'Merdiven & Bina Temizliği', category: 'temizlik', amount: 3500, dueDate: `${m0}-28`, isPaid: false, templateId: 'tpl-4', createdAt: `${m0}-03T08:00:00.000Z` },
  ];

  const pendingReceipts: PendingReceipt[] = [
    {
      id: 'rec-demo-1',
      apartmentId: 'apt-7',
      declaredAmount: 1500,
      paymentDate: `${m0}-12`,
      targetMonthKey: m0,
      payerName: 'Kerem Arslan',
      note: 'Babamın aidatı (Daire 7)',
      receiptBlobId: receiptBlob1.id,
      status: 'pending',
      createdAt: `${m0}-12T14:20:00.000Z`,
      analysis: {
        amount: 1500,
        paymentDate: `${m0}-12`,
        senderName: 'Kerem Arslan',
        detectedApartmentId: 'apt-7',
        detectedApartmentLabel: 'Daire 7',
        confidence: 95,
        matchReasons: [
          'Tutar: Aylık aidat tutarıyla birebir eşleşiyor',
          'İşlem tarihi bulundu',
          'Daire no (7) açıklamada geçiyor',
          'Alternatif ödeyen eşleşmesi (Kerem Arslan)',
        ],
        rawTextExcerpt: 'Gönderen: Kerem Arslan\nTutar: 1.500,00 TL\nAçıklama: Daire 7 aidat',
        usedOcr: false,
      },
    },
  ];

  const extraCharges: ExtraCharge[] = [
    {
      id: 'ec-demo-1',
      title: 'Kuyu Motor ve Asansör Ekstra Gider',
      amountPerApartment: 900,
      dueDate: `${m0}-25`,
      note: 'Kuyu motor değişimi ve asansör ek bakım payı',
      isActive: true,
      createdAt: `${m0}-01T08:00:00.000Z`,
    },
  ];

  // Ekstra ödeme örnekleri: tam (900), kısmi (150/550), ödenmemiş
  const pushExtraPay = (apartmentId: string, amount: number, date: string, payerName?: string) => {
    payments.push({
      id: `pay-${pIdx++}`,
      apartmentId,
      amount,
      paymentDate: date,
      method: 'havale',
      targetMonthKey: null,
      extraChargeId: 'ec-demo-1',
      payerName,
      note: 'Ekstra ödeme',
      receiptBlobId: null,
      createdAt: `${date}T11:00:00.000Z`,
    });
  };
  pushExtraPay('apt-1', 900, `${m0}-05`, 'Ahmet Yılmaz');
  pushExtraPay('apt-2', 900, `${m0}-06`, 'Mehmet Kaya');
  pushExtraPay('apt-3', 150, `${m0}-07`, 'İbrahim Öztürk');
  pushExtraPay('apt-4', 900, `${m0}-08`, 'Zeynep Demir');
  pushExtraPay('apt-6', 550, `${m0}-09`, 'Emine Şahin');
  pushExtraPay('apt-8', 900, `${m0}-10`, 'Hatice Aydın');

  const state: AppState = {
    settings: {
      siteName: 'Çınar Apartmanı',
      bankName: 'Ziraat Bankası',
      iban: 'TR120001000234567890123456',
      accountHolder: 'Çınar Apartmanı Yönetimi',
      defaultDuesAmount: 1500,
      dueDayOfMonth: 15,
      openingCashBalance: 14500,
      sitePin: DEMO_SITE_PIN,
      adminPassword: DEMO_ADMIN_PASSWORD,
      siteShareUrl: '',
    },
    apartments,
    periods,
    payments,
    pendingReceipts,
    expenseTemplates,
    expenses,
    extraCharges,
  };

  return { state, blobs: [invoiceBlob1, receiptBlob1] };
}
