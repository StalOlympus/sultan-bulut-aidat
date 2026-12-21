export type SessionRole = 'resident' | 'admin';

export type PaymentMethod = 'havale' | 'nakit' | 'ekstre';

export type DuesStatus = 'paid' | 'partial' | 'unpaid';

export type ExpenseCategory =
  | 'elektrik'
  | 'su'
  | 'asansor'
  | 'temizlik'
  | 'dogalgaz'
  | 'bakim'
  | 'yonetim'
  | 'diger';

export interface SiteSettings {
  siteName: string;
  bankName: string;
  iban: string;
  accountHolder: string;
  defaultDuesAmount: number;
  dueDayOfMonth: number;
  openingCashBalance: number;
  sitePin?: string; // Yalnızca yerel demo modunda tutulur; Supabase'te hash'li olarak site_secrets tablosundadır
  adminPassword?: string; // Yalnızca yerel demo modunda tutulur
  siteShareUrl: string;
}

export interface Apartment {
  id: string;
  block: string;
  number: string;
  sortOrder: number;
  residentName?: string; // Sakin görünümünde maskelenmiş / undefined
  residentInitials: string;
  altPayers?: string[]; // Yalnızca yöneticiye görünür
  phone?: string; // Yalnızca yöneticiye görünür
  isActive: boolean;
}

export interface MonthlyPeriod {
  monthKey: string; // 'YYYY-MM'
  duesAmount: number;
  notes?: string;
  templatesApplied?: boolean;
}

export interface PaymentSplitItem {
  kind: 'dues' | 'extra';
  amount: number;
  targetMonthKey?: string | null;
  extraChargeId?: string | null;
}

export interface ExtraCharge {
  id: string;
  title: string;
  amountPerApartment: number;
  dueDate: string; // 'YYYY-MM-DD'
  note?: string;
  isActive: boolean;
  createdAt: string;
}

export interface Payment {
  id: string;
  apartmentId: string;
  amount: number;
  paymentDate: string; // 'YYYY-MM-DD'
  method: PaymentMethod;
  targetMonthKey?: string | null;
  extraChargeId?: string | null;
  payerName?: string; // Yalnızca yöneticiye görünür
  note?: string;
  receiptBlobId?: string | null; // Yalnızca yöneticiye görünür
  createdAt: string;
}

export interface ReceiptParseResult {
  amount: number | null;
  paymentDate: string | null;
  senderName: string | null;
  detectedApartmentId: string | null;
  detectedApartmentLabel: string | null;
  confidence: number; // 0 - 100
  matchReasons: string[];
  rawTextExcerpt: string;
  usedOcr: boolean;
}

export interface PendingReceipt {
  id: string;
  apartmentId: string | null;
  declaredAmount: number | null;
  paymentDate: string | null;
  targetMonthKey?: string | null;
  extraChargeId?: string | null;
  allocations?: PaymentSplitItem[] | null;
  payerName?: string;
  note?: string;
  receiptBlobId?: string | null;
  analysis?: ReceiptParseResult | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string | null;
}

export interface ExpenseTemplate {
  id: string;
  title: string;
  category: ExpenseCategory;
  defaultAmount: number;
  dueDayOfMonth: number;
  isActive: boolean;
}

export interface Expense {
  id: string;
  monthKey: string; // 'YYYY-MM'
  title: string;
  category: ExpenseCategory;
  amount: number;
  dueDate: string; // 'YYYY-MM-DD'
  isPaid: boolean;
  paidDate?: string | null;
  templateId?: string | null;
  invoiceBlobId?: string | null;
  note?: string;
  createdAt: string;
}

export interface MediaBlob {
  id: string;
  kind: 'receipt' | 'invoice';
  dataUrl: string;
  mimeType: string;
  fileName: string;
  createdAt: string;
}

export interface AppState {
  settings: SiteSettings;
  apartments: Apartment[];
  periods: MonthlyPeriod[];
  payments: Payment[];
  pendingReceipts: PendingReceipt[];
  expenseTemplates: ExpenseTemplate[];
  expenses: Expense[];
  extraCharges: ExtraCharge[];
}

export interface ApartmentExtraBreakdown {
  extraChargeId: string;
  title: string;
  dueAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: DuesStatus;
  hasPendingReceipt: boolean;
}

export interface ExtraChargeApartmentStatus {
  apartment: Apartment;
  dueAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: DuesStatus;
  hasPendingReceipt: boolean;
}

export interface ExtraChargeSummary {
  extraCharge: ExtraCharge;
  totalExpected: number;
  totalCollected: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
  isCompleted: boolean;
  apartments: ExtraChargeApartmentStatus[];
}

export interface ApartmentMonthBreakdown {
  monthKey: string;
  dueAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: DuesStatus;
}

export interface ApartmentDuesSummary {
  apartment: Apartment;
  dueAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: DuesStatus;
  hasPendingReceipt: boolean;
  pendingCount: number;
  totalDebtUpToMonth: number;
  unpaidMonthsCount: number;
  advanceCredit: number;
  monthlyBreakdown: ApartmentMonthBreakdown[];
  extraDebtTotal: number;
  extraBreakdown: ApartmentExtraBreakdown[];
}

export interface CashSummary {
  openingCashBalance: number;
  totalCollected: number;
  totalPaidExpenses: number;
  totalUnpaidExpenses: number;
  currentCashBalance: number;
  projectedCashBalance: number;
  monthCollected: number;
  monthExpected: number;
  monthPaidExpenses: number;
  monthUnpaidExpenses: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
}

export interface CalculatedDuesState {
  selectedMonthKey: string;
  trackingStartMonthKey: string;
  isBeforeTrackingStart: boolean;
  apartmentSummaries: ApartmentDuesSummary[];
  extraSummaries: ExtraChargeSummary[];
  cash: CashSummary;
  totalPendingReceipts: number;
}

export interface ParsedStatementRow {
  rowId: string;
  selected: boolean;
  paymentDate: string;
  amount: number;
  description: string;
  senderName: string | null;
  matchedApartmentId: string | null;
  confidence: number;
  matchReasons: string[];
  isPossibleDuplicate: boolean;
  targetMonthKey: string;
  extraChargeId?: string | null;
}

export interface ExpenseCategoryMeta {
  key: ExpenseCategory;
  label: string;
}

export const EXPENSE_CATEGORIES: ExpenseCategoryMeta[] = [
  { key: 'elektrik', label: 'Elektrik' },
  { key: 'su', label: 'Su' },
  { key: 'asansor', label: 'Asansör' },
  { key: 'temizlik', label: 'Temizlik' },
  { key: 'dogalgaz', label: 'Doğalgaz / Isınma' },
  { key: 'bakim', label: 'Bakım / Onarım' },
  { key: 'yonetim', label: 'Yönetim / Aidat' },
  { key: 'diger', label: 'Diğer' },
];
