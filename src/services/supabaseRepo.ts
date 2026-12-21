import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AppState, MediaBlob } from '../types';
import { SiteRepository, SubmitReceiptPayload } from './localRepo';

function normalizeState(raw: AppState): AppState {
  return {
    ...raw,
    extraCharges: Array.isArray(raw?.extraCharges) ? raw.extraCharges : [],
    expenseTemplates: Array.isArray(raw?.expenseTemplates) ? raw.expenseTemplates : [],
    pendingReceipts: Array.isArray(raw?.pendingReceipts) ? raw.pendingReceipts : [],
  };
}

export class SupabaseRepository implements SiteRepository {
  mode: 'supabase' = 'supabase';
  private client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async getPublicSiteName(): Promise<string> {
    try {
      const { data } = await this.client.rpc('rpc_public_site_info');
      if (data && typeof data === 'object' && 'siteName' in data) {
        return String((data as { siteName?: string }).siteName || 'Site Aidat Takip');
      }
    } catch {
      // ignore
    }
    return 'Site Aidat Takip';
  }

  async residentBootstrap(pin: string): Promise<AppState> {
    const { data, error } = await this.client.rpc('rpc_resident_bootstrap', {
      p_pin: pin.trim(),
    });
    if (error) throw new Error(error.message || 'Site verileri alınamadı.');
    return normalizeState(data as AppState);
  }

  async getInvoiceBlob(pin: string, blobId: string): Promise<MediaBlob | null> {
    const { data, error } = await this.client.rpc('rpc_get_invoice_blob', {
      p_pin: pin.trim(),
      p_blob_id: blobId,
    });
    if (error) throw new Error(error.message || 'Fatura görseli alınamadı.');
    return (data as MediaBlob) || null;
  }

  async submitReceipt(pin: string, payload: SubmitReceiptPayload): Promise<void> {
    const { error } = await this.client.rpc('rpc_submit_receipt', {
      p_pin: pin.trim(),
      p_payload: payload,
    });
    if (error) throw new Error(error.message || 'Dekont gönderilemedi.');
  }

  async adminBootstrap(password: string): Promise<AppState> {
    const { data, error } = await this.client.rpc('rpc_admin_bootstrap', {
      p_password: password,
    });
    if (error) throw new Error(error.message || 'Yönetici girişi başarısız.');
    return normalizeState(data as AppState);
  }

  async adminGetBlob(password: string, blobId: string): Promise<MediaBlob | null> {
    const { data, error } = await this.client.rpc('rpc_admin_get_blob', {
      p_password: password,
      p_blob_id: blobId,
    });
    if (error) throw new Error(error.message || 'Görsel alınamadı.');
    return (data as MediaBlob) || null;
  }

  async adminMutate(
    password: string,
    action: string,
    payload: Record<string, unknown>
  ): Promise<AppState> {
    const { data, error } = await this.client.rpc('rpc_admin_mutate', {
      p_password: password,
      p_action: action,
      p_payload: payload,
    });
    if (error) throw new Error(error.message || 'İşlem kaydedilemedi.');
    return normalizeState(data as AppState);
  }
}
