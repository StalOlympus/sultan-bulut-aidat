import {
  Apartment,
  AppState,
  Expense,
  ExpenseTemplate,
  ExtraCharge,
  MediaBlob,
  MonthlyPeriod,
  Payment,
  PaymentSplitItem,
  PendingReceipt,
  SiteSettings,
} from '../types';
import { createId, getCurrentMonthKey, toInitials } from '../lib/turkish';
import { clearAllBlobs, deleteBlob, getBlob, saveBlob } from './blobStore';
import { buildSeedData, DEMO_ADMIN_PASSWORD, DEMO_SITE_PIN } from './seedData';

const STORAGE_KEY = 'site_aidat_demo_state_v1';

export interface SubmitReceiptPayload {
  apartmentId: string | null;
  declaredAmount: number | null;
  paymentDate: string | null;
  targetMonthKey?: string | null;
  extraChargeId?: string | null;
  allocations?: PaymentSplitItem[] | null;
  payerName?: string;
  note?: string;
  analysis?: PendingReceipt['analysis'];
  blob?: {
    dataUrl: string;
    mimeType: string;
    fileName: string;
  } | null;
}

export interface SiteRepository {
  mode: 'demo' | 'supabase';
  getPublicSiteName(): Promise<string>;
  residentBootstrap(pin: string): Promise<AppState>;
  getInvoiceBlob(pin: string, blobId: string): Promise<MediaBlob | null>;
  submitReceipt(pin: string, payload: SubmitReceiptPayload): Promise<void>;
  adminBootstrap(password: string): Promise<AppState>;
  adminGetBlob(password: string, blobId: string): Promise<MediaBlob | null>;
  adminMutate(password: string, action: string, payload: Record<string, unknown>): Promise<AppState>;
  resetDemoData?(): Promise<AppState>;
}

function loadRawState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed?.settings && Array.isArray(parsed.apartments)) {
        return {
          ...parsed,
          extraCharges: Array.isArray(parsed.extraCharges) ? parsed.extraCharges : [],
        };
      }
    }
  } catch {
    // ignore
  }
  const { state, blobs } = buildSeedData();
  saveRawState(state);
  void Promise.all(blobs.map((b) => saveBlob(b)));
  return state;
}

function saveRawState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function ensureTemplatesForMonth(state: AppState, monthKey: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return false;
  const activeTemplates = (state.expenseTemplates || []).filter((t) => t.isActive !== false);
  if (activeTemplates.length === 0) return false;

  const existingPeriod = state.periods.find((p) => p.monthKey === monthKey);
  if (existingPeriod?.templatesApplied) return false;

  let changed = false;
  for (const tpl of activeTemplates) {
    const already = state.expenses.some(
      (e) =>
        e.monthKey === monthKey &&
        (e.templateId === tpl.id || e.title.toLowerCase() === tpl.title.toLowerCase())
    );
    if (already) continue;
    const day = String(Math.min(28, Math.max(1, tpl.dueDayOfMonth || 15))).padStart(2, '0');
    state.expenses.push({
      id: createId('exp'),
      monthKey,
      title: tpl.title,
      category: tpl.category,
      amount: tpl.defaultAmount,
      dueDate: `${monthKey}-${day}`,
      isPaid: false,
      paidDate: null,
      templateId: tpl.id,
      invoiceBlobId: null,
      note: '',
      createdAt: new Date().toISOString(),
    });
    changed = true;
  }

  if (existingPeriod) {
    existingPeriod.templatesApplied = true;
  } else {
    state.periods.push({
      monthKey,
      duesAmount: state.settings.defaultDuesAmount || 0,
      notes: '',
      templatesApplied: true,
    });
    state.periods.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  }
  return changed || !existingPeriod?.templatesApplied;
}

function maskStateForResident(full: AppState): AppState {
  return {
    settings: {
      siteName: full.settings.siteName,
      bankName: full.settings.bankName,
      iban: full.settings.iban,
      accountHolder: full.settings.accountHolder,
      defaultDuesAmount: full.settings.defaultDuesAmount,
      dueDayOfMonth: full.settings.dueDayOfMonth,
      openingCashBalance: full.settings.openingCashBalance,
      siteShareUrl: full.settings.siteShareUrl,
    },
    apartments: full.apartments.map((a) => ({
      id: a.id,
      block: a.block,
      number: a.number,
      sortOrder: a.sortOrder,
      residentInitials: a.residentInitials || toInitials(a.residentName),
      isActive: a.isActive,
    })),
    periods: [...full.periods],
    payments: full.payments.map((p) => ({
      id: p.id,
      apartmentId: p.apartmentId,
      amount: p.amount,
      paymentDate: p.paymentDate,
      method: p.method,
      targetMonthKey: p.targetMonthKey,
      extraChargeId: p.extraChargeId || null,
      note: p.note,
      receiptBlobId: null, // Sakinler komşuların dekontlarını göremez
      createdAt: p.createdAt,
    })),
    pendingReceipts: full.pendingReceipts
      .filter((r) => r.status === 'pending')
      .map((r) => ({
        id: r.id,
        apartmentId: r.apartmentId,
        declaredAmount: null,
        paymentDate: r.paymentDate,
        targetMonthKey: r.targetMonthKey,
        extraChargeId: r.extraChargeId || null,
        receiptBlobId: null,
        status: r.status,
        createdAt: r.createdAt,
      })),
    expenseTemplates: [],
    expenses: [...full.expenses],
    extraCharges: [...(full.extraCharges || [])],
  };
}

export class LocalDemoRepository implements SiteRepository {
  mode: 'demo' = 'demo';

  async getPublicSiteName(): Promise<string> {
    return loadRawState().settings.siteName;
  }

  async residentBootstrap(pin: string): Promise<AppState> {
    const state = loadRawState();
    const expected = state.settings.sitePin || DEMO_SITE_PIN;
    if (pin.trim() !== expected) {
      throw new Error('Site kodu (PIN) hatalı. Lütfen tekrar deneyin.');
    }
    if (ensureTemplatesForMonth(state, getCurrentMonthKey())) {
      saveRawState(state);
    }
    return maskStateForResident(state);
  }

  async getInvoiceBlob(pin: string, blobId: string): Promise<MediaBlob | null> {
    const state = loadRawState();
    if (pin.trim() !== (state.settings.sitePin || DEMO_SITE_PIN)) {
      throw new Error('Site kodu doğrulanamadı.');
    }
    const blob = await getBlob(blobId);
    if (!blob || blob.kind !== 'invoice') return null;
    return blob;
  }

  async submitReceipt(pin: string, payload: SubmitReceiptPayload): Promise<void> {
    const state = loadRawState();
    if (pin.trim() !== (state.settings.sitePin || DEMO_SITE_PIN)) {
      throw new Error('Site kodu doğrulanamadı.');
    }

    let blobId: string | null = null;
    if (payload.blob) {
      blobId = createId('blob-rec');
      await saveBlob({
        id: blobId,
        kind: 'receipt',
        dataUrl: payload.blob.dataUrl,
        mimeType: payload.blob.mimeType,
        fileName: payload.blob.fileName,
        createdAt: new Date().toISOString(),
      });
    }

    const receipt: PendingReceipt = {
      id: createId('rec'),
      apartmentId: payload.apartmentId,
      declaredAmount: payload.declaredAmount,
      paymentDate: payload.paymentDate,
      targetMonthKey: payload.targetMonthKey || null,
      extraChargeId: payload.extraChargeId || null,
      allocations: payload.allocations || null,
      payerName: payload.payerName,
      note: payload.note,
      receiptBlobId: blobId,
      analysis: payload.analysis || null,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    state.pendingReceipts.unshift(receipt);
    saveRawState(state);
  }

  async adminBootstrap(password: string): Promise<AppState> {
    const state = loadRawState();
    const expected = state.settings.adminPassword || DEMO_ADMIN_PASSWORD;
    if (password !== expected) {
      throw new Error('Yönetici şifresi hatalı. Lütfen tekrar deneyin.');
    }
    if (ensureTemplatesForMonth(state, getCurrentMonthKey())) {
      saveRawState(state);
    }
    return structuredClone(state);
  }

  async adminGetBlob(password: string, blobId: string): Promise<MediaBlob | null> {
    const state = loadRawState();
    if (password !== (state.settings.adminPassword || DEMO_ADMIN_PASSWORD)) {
      throw new Error('Yönetici yetkisi doğrulanamadı.');
    }
    return getBlob(blobId);
  }

  async adminMutate(
    password: string,
    action: string,
    payload: Record<string, unknown>
  ): Promise<AppState> {
    const state = loadRawState();
    if (password !== (state.settings.adminPassword || DEMO_ADMIN_PASSWORD)) {
      throw new Error('Yönetici yetkisi doğrulanamadı.');
    }

    switch (action) {
      case 'update_settings': {
        const s = payload.settings as Partial<SiteSettings>;
        state.settings = {
          ...state.settings,
          ...s,
        };
        break;
      }
      case 'update_credentials': {
        if (typeof payload.newPin === 'string' && payload.newPin.trim().length >= 4) {
          state.settings.sitePin = payload.newPin.trim();
        }
        if (typeof payload.newAdminPassword === 'string' && payload.newAdminPassword.length >= 4) {
          state.settings.adminPassword = payload.newAdminPassword;
        }
        break;
      }
      case 'upsert_period': {
        const p = payload.period as MonthlyPeriod;
        const idx = state.periods.findIndex((x) => x.monthKey === p.monthKey);
        if (idx >= 0) state.periods[idx] = { ...state.periods[idx], ...p };
        else state.periods.push(p);
        state.periods.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
        break;
      }
      case 'upsert_apartment': {
        const apt = payload.apartment as Apartment;
        const normalized: Apartment = {
          ...apt,
          id: apt.id || createId('apt'),
          residentInitials: toInitials(apt.residentName || apt.residentInitials),
          altPayers: Array.isArray(apt.altPayers)
            ? apt.altPayers.map((x) => x.trim()).filter(Boolean)
            : [],
          isActive: apt.isActive !== false,
        };
        const idx = state.apartments.findIndex((x) => x.id === normalized.id);
        if (idx >= 0) state.apartments[idx] = normalized;
        else state.apartments.push(normalized);
        break;
      }
      case 'bulk_create_apartments': {
        const block = String(payload.block || '').trim().toUpperCase();
        const start = Math.max(1, Number(payload.startNumber || 1));
        const end = Math.max(start, Math.min(start + 199, Number(payload.endNumber || 12)));
        let maxOrder = state.apartments.reduce((m, a) => Math.max(m, a.sortOrder), 0);
        for (let n = start; n <= end; n++) {
          const numStr = String(n);
          const exists = state.apartments.some(
            (a) => a.block.toUpperCase() === block && a.number === numStr
          );
          if (exists) continue;
          maxOrder += 1;
          state.apartments.push({
            id: createId('apt'),
            block,
            number: numStr,
            sortOrder: maxOrder,
            residentName: '',
            residentInitials: '-',
            altPayers: [],
            phone: '',
            isActive: true,
          });
        }
        break;
      }
      case 'delete_apartment': {
        const id = String(payload.apartmentId || '');
        state.apartments = state.apartments.filter((a) => a.id !== id);
        break;
      }
      case 'add_payment': {
        const pay = payload.payment as Omit<Payment, 'id' | 'createdAt'>;
        state.payments.push({
          ...pay,
          id: createId('pay'),
          createdAt: new Date().toISOString(),
        });
        break;
      }
      case 'bulk_add_payments': {
        const list = (payload.payments as Array<Omit<Payment, 'id' | 'createdAt'>>) || [];
        for (const item of list) {
          state.payments.push({
            ...item,
            id: createId('pay'),
            createdAt: new Date().toISOString(),
          });
        }
        break;
      }
      case 'delete_payment': {
        const id = String(payload.paymentId || '');
        state.payments = state.payments.filter((p) => p.id !== id);
        break;
      }
      case 'approve_receipt': {
        const receiptId = String(payload.receiptId || '');
        const rec = state.pendingReceipts.find((r) => r.id === receiptId);
        if (rec) {
          rec.status = 'approved';
          rec.reviewedAt = new Date().toISOString();
          const splits = Array.isArray(payload.splits)
            ? (payload.splits as PaymentSplitItem[]).filter((s) => Number(s.amount) > 0)
            : [];
          if (splits.length > 0) {
            for (const sp of splits) {
              state.payments.push({
                id: createId('pay'),
                apartmentId: String(payload.apartmentId || rec.apartmentId || ''),
                amount: Number(sp.amount),
                paymentDate: String(
                  payload.paymentDate || rec.paymentDate || new Date().toISOString().slice(0, 10)
                ),
                method: 'havale',
                targetMonthKey: sp.kind === 'extra' ? null : sp.targetMonthKey ?? null,
                extraChargeId: sp.kind === 'extra' ? sp.extraChargeId || null : null,
                payerName: String(payload.payerName || rec.payerName || ''),
                note: String(payload.note ?? rec.note ?? 'Dekont onaylandı'),
                receiptBlobId: rec.receiptBlobId || null,
                createdAt: new Date().toISOString(),
              });
            }
          } else {
            state.payments.push({
              id: createId('pay'),
              apartmentId: String(payload.apartmentId || rec.apartmentId || ''),
              amount: Number(payload.amount || rec.declaredAmount || 0),
              paymentDate: String(
                payload.paymentDate || rec.paymentDate || new Date().toISOString().slice(0, 10)
              ),
              method: 'havale',
              targetMonthKey: (payload.targetMonthKey as string | null) ?? rec.targetMonthKey ?? null,
              extraChargeId:
                payload.extraChargeId !== undefined
                  ? ((payload.extraChargeId as string | null) || null)
                  : rec.extraChargeId || null,
              payerName: String(payload.payerName || rec.payerName || ''),
              note: String(payload.note ?? rec.note ?? 'Dekont onaylandı'),
              receiptBlobId: rec.receiptBlobId || null,
              createdAt: new Date().toISOString(),
            });
          }
        }
        break;
      }
      case 'reject_receipt': {
        const receiptId = String(payload.receiptId || '');
        const rec = state.pendingReceipts.find((r) => r.id === receiptId);
        if (rec) {
          rec.status = 'rejected';
          rec.reviewedAt = new Date().toISOString();
        }
        break;
      }
      case 'upsert_expense': {
        const exp = payload.expense as Expense;
        const blobData = payload.blob as { dataUrl: string; mimeType: string; fileName: string } | null | undefined;
        let invoiceBlobId = exp.invoiceBlobId || null;
        if (blobData) {
          invoiceBlobId = createId('blob-inv');
          await saveBlob({
            id: invoiceBlobId,
            kind: 'invoice',
            dataUrl: blobData.dataUrl,
            mimeType: blobData.mimeType,
            fileName: blobData.fileName,
            createdAt: new Date().toISOString(),
          });
        }
        const normalized: Expense = {
          ...exp,
          id: exp.id || createId('exp'),
          invoiceBlobId,
          createdAt: exp.createdAt || new Date().toISOString(),
        };
        const idx = state.expenses.findIndex((x) => x.id === normalized.id);
        if (idx >= 0) state.expenses[idx] = normalized;
        else state.expenses.push(normalized);
        break;
      }
      case 'toggle_expense_paid': {
        const id = String(payload.expenseId || '');
        const exp = state.expenses.find((x) => x.id === id);
        if (exp) {
          exp.isPaid = !exp.isPaid;
          exp.paidDate = exp.isPaid
            ? String(payload.paidDate || new Date().toISOString().slice(0, 10))
            : null;
        }
        break;
      }
      case 'delete_expense': {
        const id = String(payload.expenseId || '');
        const existing = state.expenses.find((x) => x.id === id);
        if (existing?.invoiceBlobId) {
          await deleteBlob(existing.invoiceBlobId);
        }
        state.expenses = state.expenses.filter((x) => x.id !== id);
        break;
      }
      case 'upsert_expense_template': {
        const tpl = payload.template as ExpenseTemplate;
        const normalized: ExpenseTemplate = {
          ...tpl,
          id: tpl.id || createId('tpl'),
          isActive: tpl.isActive !== false,
        };
        const idx = state.expenseTemplates.findIndex((x) => x.id === normalized.id);
        if (idx >= 0) state.expenseTemplates[idx] = normalized;
        else state.expenseTemplates.push(normalized);

        const applyMonth = typeof payload.applyToMonthKey === 'string' ? payload.applyToMonthKey : '';
        if (/^\d{4}-\d{2}$/.test(applyMonth) && normalized.isActive) {
          const exists = state.expenses.some(
            (e) =>
              e.monthKey === applyMonth &&
              (e.templateId === normalized.id ||
                e.title.toLowerCase() === normalized.title.toLowerCase())
          );
          if (!exists) {
            const day = String(Math.min(28, Math.max(1, normalized.dueDayOfMonth || 15))).padStart(
              2,
              '0'
            );
            state.expenses.push({
              id: createId('exp'),
              monthKey: applyMonth,
              title: normalized.title,
              category: normalized.category,
              amount: normalized.defaultAmount,
              dueDate: `${applyMonth}-${day}`,
              isPaid: false,
              paidDate: null,
              templateId: normalized.id,
              invoiceBlobId: null,
              note: '',
              createdAt: new Date().toISOString(),
            });
          }
        }
        break;
      }
      case 'delete_expense_template': {
        const id = String(payload.templateId || '');
        state.expenseTemplates = state.expenseTemplates.filter((x) => x.id !== id);
        break;
      }
      case 'ensure_month_templates': {
        const monthKey = String(payload.monthKey || '');
        ensureTemplatesForMonth(state, monthKey);
        break;
      }
      case 'copy_templates_to_month': {
        const monthKey = String(payload.monthKey || '');
        if (/^\d{4}-\d{2}$/.test(monthKey)) {
          for (const tpl of state.expenseTemplates) {
            if (!tpl.isActive) continue;
            const already = state.expenses.some(
              (e) =>
                e.monthKey === monthKey &&
                (e.templateId === tpl.id || e.title.toLowerCase() === tpl.title.toLowerCase())
            );
            if (already) continue;
            const day = String(Math.min(28, Math.max(1, tpl.dueDayOfMonth || 15))).padStart(2, '0');
            state.expenses.push({
              id: createId('exp'),
              monthKey,
              title: tpl.title,
              category: tpl.category,
              amount: tpl.defaultAmount,
              dueDate: `${monthKey}-${day}`,
              isPaid: false,
              paidDate: null,
              templateId: tpl.id,
              invoiceBlobId: null,
              note: '',
              createdAt: new Date().toISOString(),
            });
          }
        }
        break;
      }
      case 'upsert_extra_charge': {
        const ec = payload.extraCharge as ExtraCharge;
        if (!Array.isArray(state.extraCharges)) state.extraCharges = [];
        const normalized: ExtraCharge = {
          ...ec,
          id: ec.id || createId('ec'),
          amountPerApartment: Math.max(0, Number(ec.amountPerApartment) || 0),
          isActive: ec.isActive !== false,
          createdAt: ec.createdAt || new Date().toISOString(),
        };
        const idx = state.extraCharges.findIndex((x) => x.id === normalized.id);
        if (idx >= 0) state.extraCharges[idx] = normalized;
        else state.extraCharges.push(normalized);
        break;
      }
      case 'delete_extra_charge': {
        const id = String(payload.extraChargeId || '');
        state.extraCharges = (state.extraCharges || []).filter((x) => x.id !== id);
        break;
      }
      case 'restore_backup': {
        const backup = payload.state as AppState;
        state.settings = { ...state.settings, ...backup.settings };
        state.apartments = backup.apartments;
        state.periods = backup.periods;
        state.payments = backup.payments;
        state.pendingReceipts = backup.pendingReceipts || [];
        state.expenseTemplates = backup.expenseTemplates || [];
        state.expenses = backup.expenses;
        state.extraCharges = backup.extraCharges || [];
        break;
      }
      default:
        throw new Error(`Bilinmeyen işlem: ${action}`);
    }

    saveRawState(state);
    return structuredClone(state);
  }

  async resetDemoData(): Promise<AppState> {
    await clearAllBlobs();
    const { state, blobs } = buildSeedData();
    saveRawState(state);
    await Promise.all(blobs.map((b) => saveBlob(b)));
    return structuredClone(state);
  }
}
