-- =====================================================================
-- Site Aidat ve Gider Takibi — Supabase Ücretsiz Plan Şeması
-- Kredi kartsız, e-postasız PIN + Yönetici Şifresi doğrulamalı RPC katmanı
-- Tüm tablolarda RLS açık; anon rolü tablolara doğrudan erişemez.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1) Site Ayarları (tek satır: id = 1)
CREATE TABLE IF NOT EXISTS public.site_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  site_name TEXT NOT NULL DEFAULT 'Sitemiz',
  bank_name TEXT NOT NULL DEFAULT '',
  iban TEXT NOT NULL DEFAULT '',
  account_holder TEXT NOT NULL DEFAULT '',
  default_dues_amount NUMERIC(12,2) NOT NULL DEFAULT 1500,
  due_day_of_month INTEGER NOT NULL DEFAULT 15,
  opening_cash_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  site_share_url TEXT NOT NULL DEFAULT ''
);

-- 2) Gizli Şifreler (hash'li)
CREATE TABLE IF NOT EXISTS public.site_secrets (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  site_pin_hash TEXT NOT NULL,
  admin_password_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3) Sıkıştırılmış Görseller (Dekontlar ve Faturalar)
CREATE TABLE IF NOT EXISTS public.media_blobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('receipt', 'invoice')),
  data_url TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4) Daireler
CREATE TABLE IF NOT EXISTS public.apartments (
  id TEXT PRIMARY KEY,
  block TEXT NOT NULL DEFAULT '',
  number TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  resident_name TEXT NOT NULL DEFAULT '',
  resident_initials TEXT NOT NULL DEFAULT '-',
  alt_payers JSONB NOT NULL DEFAULT '[]'::jsonb,
  phone TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 5) Aylık Sabit Aidat Dönemleri
CREATE TABLE IF NOT EXISTS public.monthly_periods (
  month_key TEXT PRIMARY KEY CHECK (month_key ~ '^\d{4}-\d{2}$'),
  dues_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  templates_applied BOOLEAN NOT NULL DEFAULT FALSE
);

-- 6) Onaylı Ödemeler
CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  apartment_id TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_date TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('havale', 'nakit', 'ekstre')),
  target_month_key TEXT,
  extra_charge_id TEXT,
  allocations JSONB,
  payer_name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  receipt_blob_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7) Onay Bekleyen Sakin Dekontları
CREATE TABLE IF NOT EXISTS public.pending_receipts (
  id TEXT PRIMARY KEY,
  apartment_id TEXT,
  declared_amount NUMERIC(12,2),
  payment_date TEXT,
  target_month_key TEXT,
  extra_charge_id TEXT,
  allocations JSONB,
  payer_name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  receipt_blob_id TEXT,
  analysis JSONB,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

-- 10) Daire Bazlı Ekstra Ödemeler / Demirbaş Toplamaları
CREATE TABLE IF NOT EXISTS public.extra_charges (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  amount_per_apartment NUMERIC(12,2) NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8) Tekrarlayan Gider Şablonları
CREATE TABLE IF NOT EXISTS public.expense_templates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  default_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  due_day_of_month INTEGER NOT NULL DEFAULT 15,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 9) Giderler
CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  month_key TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  paid_date TEXT,
  template_id TEXT,
  invoice_blob_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Başlangıç satırları (ilk girişte Yönetici Panelinden değiştiriniz!)
-- Varsayılan Site PIN: 1234
-- Varsayılan Yönetici Şifresi: yonetici123
INSERT INTO public.site_settings (id, site_name, default_dues_amount, due_day_of_month, opening_cash_balance)
VALUES (1, 'Sitemiz', 1500, 15, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.site_secrets (id, site_pin_hash, admin_password_hash)
VALUES (
  1,
  crypt('1234', gen_salt('bf')),
  crypt('yonetici123', gen_salt('bf'))
)
ON CONFLICT (id) DO NOTHING;

-- RLS'i tüm tablolarda aç (anon doğrudan okuyamaz/yazamaz)
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_blobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apartments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extra_charges ENABLE ROW LEVEL SECURITY;

-- Yardımcı: Türkçe baş harf maskeleme (SQL)
CREATE OR REPLACE FUNCTION public._tr_initials(p_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_parts TEXT[];
  v_part TEXT;
  v_out TEXT := '';
  v_first TEXT;
BEGIN
  IF p_name IS NULL OR btrim(p_name) = '' THEN
    RETURN '-';
  END IF;
  v_parts := regexp_split_to_array(btrim(p_name), '\s+');
  FOREACH v_part IN ARRAY v_parts LOOP
    IF length(v_part) > 0 THEN
      v_first := left(v_part, 1);
      IF v_first = 'i' THEN v_first := 'İ';
      ELSIF v_first = 'ı' THEN v_first := 'I';
      ELSE v_first := upper(v_first);
      END IF;
      v_out := CASE WHEN v_out = '' THEN v_first || '.' ELSE v_out || ' ' || v_first || '.' END;
    END IF;
  END LOOP;
  RETURN COALESCE(NULLIF(v_out, ''), '-');
END;
$$;

-- Yardımcı: PIN / Yönetici şifre doğrulama
CREATE OR REPLACE FUNCTION public._check_pin(p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  SELECT site_pin_hash INTO v_hash FROM public.site_secrets WHERE id = 1;
  IF v_hash IS NULL OR p_pin IS NULL THEN RETURN FALSE; END IF;
  RETURN crypt(btrim(p_pin), v_hash) = v_hash;
END;
$$;

CREATE OR REPLACE FUNCTION public._check_admin(p_password TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  SELECT admin_password_hash INTO v_hash FROM public.site_secrets WHERE id = 1;
  IF v_hash IS NULL OR p_password IS NULL THEN RETURN FALSE; END IF;
  RETURN crypt(p_password, v_hash) = v_hash;
END;
$$;

-- Yardımcı: Bir ay için aktif sabit gider şablonlarını tek sefer otomatik oluştur
CREATE OR REPLACE FUNCTION public._ensure_templates_for_month(p_month_key TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_applied BOOLEAN := FALSE;
  v_default_dues NUMERIC(12,2) := 0;
  v_tpl RECORD;
  v_has_active BOOLEAN := FALSE;
BEGIN
  IF p_month_key IS NULL OR p_month_key !~ '^\d{4}-\d{2}$' THEN
    RETURN;
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.expense_templates WHERE is_active = TRUE) INTO v_has_active;
  IF NOT v_has_active THEN RETURN; END IF;
  SELECT templates_applied INTO v_applied FROM public.monthly_periods WHERE month_key = p_month_key;
  IF COALESCE(v_applied, FALSE) THEN RETURN; END IF;

  FOR v_tpl IN SELECT * FROM public.expense_templates WHERE is_active = TRUE LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.expenses
      WHERE month_key = p_month_key
        AND (template_id = v_tpl.id OR lower(title) = lower(v_tpl.title))
    ) THEN
      INSERT INTO public.expenses (id, month_key, title, category, amount, due_date, is_paid, template_id)
      VALUES (
        'exp-' || replace(gen_random_uuid()::text, '-', ''),
        p_month_key, v_tpl.title, v_tpl.category, v_tpl.default_amount,
        p_month_key || '-' || lpad(LEAST(28, GREATEST(1, v_tpl.due_day_of_month))::text, 2, '0'),
        FALSE, v_tpl.id
      );
    END IF;
  END LOOP;

  SELECT default_dues_amount INTO v_default_dues FROM public.site_settings WHERE id = 1;
  INSERT INTO public.monthly_periods (month_key, dues_amount, notes, templates_applied)
  VALUES (p_month_key, COALESCE(v_default_dues, 0), '', TRUE)
  ON CONFLICT (month_key) DO UPDATE SET templates_applied = TRUE;
END;
$$;

-- Yardımcı: Yönetici için tam state JSON
CREATE OR REPLACE FUNCTION public._build_admin_state()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'settings', (
      SELECT jsonb_build_object(
        'siteName', site_name,
        'bankName', bank_name,
        'iban', iban,
        'accountHolder', account_holder,
        'defaultDuesAmount', default_dues_amount,
        'dueDayOfMonth', due_day_of_month,
        'openingCashBalance', opening_cash_balance,
        'siteShareUrl', site_share_url
      ) FROM public.site_settings WHERE id = 1
    ),
    'apartments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'block', block, 'number', number, 'sortOrder', sort_order,
        'residentName', resident_name, 'residentInitials', resident_initials,
        'altPayers', alt_payers, 'phone', phone, 'isActive', is_active
      ) ORDER BY sort_order, block, number)
      FROM public.apartments
    ), '[]'::jsonb),
    'periods', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'monthKey', month_key, 'duesAmount', dues_amount, 'notes', notes,
        'templatesApplied', templates_applied
      ) ORDER BY month_key)
      FROM public.monthly_periods
    ), '[]'::jsonb),
    'payments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'apartmentId', apartment_id, 'amount', amount,
        'paymentDate', payment_date, 'method', method, 'targetMonthKey', target_month_key,
        'extraChargeId', extra_charge_id, 'allocations', allocations,
        'payerName', payer_name, 'note', note, 'receiptBlobId', receipt_blob_id,
        'createdAt', created_at
      ) ORDER BY payment_date, created_at)
      FROM public.payments
    ), '[]'::jsonb),
    'pendingReceipts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'apartmentId', apartment_id, 'declaredAmount', declared_amount,
        'paymentDate', payment_date, 'targetMonthKey', target_month_key,
        'extraChargeId', extra_charge_id, 'allocations', allocations,
        'payerName', payer_name, 'note', note, 'receiptBlobId', receipt_blob_id,
        'analysis', analysis, 'status', status, 'createdAt', created_at,
        'reviewedAt', reviewed_at
      ) ORDER BY created_at DESC)
      FROM public.pending_receipts
    ), '[]'::jsonb),
    'expenseTemplates', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'category', category,
        'defaultAmount', default_amount, 'dueDayOfMonth', due_day_of_month,
        'isActive', is_active
      ) ORDER BY title)
      FROM public.expense_templates
    ), '[]'::jsonb),
    'expenses', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'monthKey', month_key, 'title', title, 'category', category,
        'amount', amount, 'dueDate', due_date, 'isPaid', is_paid,
        'paidDate', paid_date, 'templateId', template_id,
        'invoiceBlobId', invoice_blob_id, 'note', note, 'createdAt', created_at
      ) ORDER BY month_key DESC, due_date)
      FROM public.expenses
    ), '[]'::jsonb),
    'extraCharges', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'amountPerApartment', amount_per_apartment,
        'dueDate', due_date, 'note', note, 'isActive', is_active,
        'createdAt', created_at
      ) ORDER BY due_date, created_at)
      FROM public.extra_charges
    ), '[]'::jsonb)
  );
$$;

-- PUBLIC: Keep-alive & Giriş ekranı site adı
CREATE OR REPLACE FUNCTION public.rpc_healthcheck()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('ok', TRUE, 'ts', NOW());
$$;

CREATE OR REPLACE FUNCTION public.rpc_public_site_info()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('siteName', site_name) FROM public.site_settings WHERE id = 1;
$$;

-- RESIDENT: Maskelenmiş veri döndürür (tam isim, telefon, alt ödeyen, dekont blob ASLA dönmez)
CREATE OR REPLACE FUNCTION public.rpc_resident_bootstrap(p_pin TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public._check_pin(p_pin) THEN
    RAISE EXCEPTION 'Site kodu (PIN) hatalı.';
  END IF;

  PERFORM public._ensure_templates_for_month(to_char(NOW(), 'YYYY-MM'));

  RETURN jsonb_build_object(
    'settings', (
      SELECT jsonb_build_object(
        'siteName', site_name,
        'bankName', bank_name,
        'iban', iban,
        'accountHolder', account_holder,
        'defaultDuesAmount', default_dues_amount,
        'dueDayOfMonth', due_day_of_month,
        'openingCashBalance', opening_cash_balance,
        'siteShareUrl', site_share_url
      ) FROM public.site_settings WHERE id = 1
    ),
    'apartments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'block', block, 'number', number, 'sortOrder', sort_order,
        'residentInitials', resident_initials, 'isActive', is_active
      ) ORDER BY sort_order, block, number)
      FROM public.apartments
    ), '[]'::jsonb),
    'periods', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'monthKey', month_key, 'duesAmount', dues_amount, 'notes', notes,
        'templatesApplied', templates_applied
      ) ORDER BY month_key)
      FROM public.monthly_periods
    ), '[]'::jsonb),
    'payments', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'apartmentId', apartment_id, 'amount', amount,
        'paymentDate', payment_date, 'method', method, 'targetMonthKey', target_month_key,
        'extraChargeId', extra_charge_id,
        'note', note, 'receiptBlobId', NULL, 'createdAt', created_at
      ) ORDER BY payment_date, created_at)
      FROM public.payments
    ), '[]'::jsonb),
    'pendingReceipts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'apartmentId', apartment_id, 'declaredAmount', NULL,
        'paymentDate', payment_date, 'targetMonthKey', target_month_key,
        'extraChargeId', extra_charge_id,
        'receiptBlobId', NULL, 'status', status, 'createdAt', created_at
      ))
      FROM public.pending_receipts WHERE status = 'pending'
    ), '[]'::jsonb),
    'expenseTemplates', '[]'::jsonb,
    'expenses', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'monthKey', month_key, 'title', title, 'category', category,
        'amount', amount, 'dueDate', due_date, 'isPaid', is_paid,
        'paidDate', paid_date, 'templateId', template_id,
        'invoiceBlobId', invoice_blob_id, 'note', note, 'createdAt', created_at
      ) ORDER BY month_key DESC, due_date)
      FROM public.expenses
    ), '[]'::jsonb),
    'extraCharges', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'amountPerApartment', amount_per_apartment,
        'dueDate', due_date, 'note', note, 'isActive', is_active,
        'createdAt', created_at
      ) ORDER BY due_date, created_at)
      FROM public.extra_charges WHERE is_active = TRUE
    ), '[]'::jsonb)
  );
END;
$$;

-- RESIDENT: Yalnızca gider faturalarını görebilir
CREATE OR REPLACE FUNCTION public.rpc_get_invoice_blob(p_pin TEXT, p_blob_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public._check_pin(p_pin) THEN
    RAISE EXCEPTION 'Site kodu (PIN) hatalı.';
  END IF;

  PERFORM public._ensure_templates_for_month(to_char(NOW(), 'YYYY-MM'));
  RETURN (
    SELECT jsonb_build_object(
      'id', id, 'kind', kind, 'dataUrl', data_url,
      'mimeType', mime_type, 'fileName', file_name, 'createdAt', created_at
    )
    FROM public.media_blobs
    WHERE id = p_blob_id AND kind = 'invoice'
  );
END;
$$;

-- RESIDENT: Dekont gönderme (PIN doğrulamalı + boyut sınırı)
CREATE OR REPLACE FUNCTION public.rpc_submit_receipt(p_pin TEXT, p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_blob_id TEXT := NULL;
  v_blob JSONB;
  v_rec_id TEXT := 'rec-' || replace(gen_random_uuid()::text, '-', '');
BEGIN
  IF NOT public._check_pin(p_pin) THEN
    RAISE EXCEPTION 'Site kodu (PIN) hatalı.';
  END IF;

  PERFORM public._ensure_templates_for_month(to_char(NOW(), 'YYYY-MM'));

  v_blob := p_payload->'blob';
  IF v_blob IS NOT NULL AND jsonb_typeof(v_blob) = 'object' THEN
    IF length(COALESCE(v_blob->>'dataUrl', '')) > 1500000 THEN
      RAISE EXCEPTION 'Görsel boyutu çok büyük. Lütfen daha küçük bir dosya seçin.';
    END IF;
    v_blob_id := 'blob-rec-' || replace(gen_random_uuid()::text, '-', '');
    INSERT INTO public.media_blobs (id, kind, data_url, mime_type, file_name)
    VALUES (
      v_blob_id,
      'receipt',
      v_blob->>'dataUrl',
      COALESCE(v_blob->>'mimeType', 'image/jpeg'),
      COALESCE(v_blob->>'fileName', 'dekont')
    );
  END IF;

  INSERT INTO public.pending_receipts (
    id, apartment_id, declared_amount, payment_date, target_month_key, extra_charge_id, allocations,
    payer_name, note, receipt_blob_id, analysis, status
  ) VALUES (
    v_rec_id,
    NULLIF(p_payload->>'apartmentId', ''),
    CASE WHEN (p_payload->>'declaredAmount') IS NULL OR p_payload->>'declaredAmount' = '' THEN NULL ELSE (p_payload->>'declaredAmount')::numeric END,
    NULLIF(p_payload->>'paymentDate', ''),
    NULLIF(p_payload->>'targetMonthKey', ''),
    NULLIF(p_payload->>'extraChargeId', ''),
    CASE WHEN jsonb_typeof(p_payload->'allocations') = 'array' THEN p_payload->'allocations' ELSE NULL END,
    COALESCE(p_payload->>'payerName', ''),
    COALESCE(p_payload->>'note', ''),
    v_blob_id,
    p_payload->'analysis',
    'pending'
  );

  RETURN jsonb_build_object('ok', TRUE, 'id', v_rec_id);
END;
$$;

-- ADMIN: Tam veri erişimi
CREATE OR REPLACE FUNCTION public.rpc_admin_bootstrap(p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public._check_admin(p_password) THEN
    RAISE EXCEPTION 'Yönetici şifresi hatalı.';
  END IF;

  PERFORM public._ensure_templates_for_month(to_char(NOW(), 'YYYY-MM'));
  RETURN public._build_admin_state();
END;
$$;

-- ADMIN: Dekont ve Fatura görsellerini okur
CREATE OR REPLACE FUNCTION public.rpc_admin_get_blob(p_password TEXT, p_blob_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public._check_admin(p_password) THEN
    RAISE EXCEPTION 'Yönetici şifresi hatalı.';
  END IF;
  RETURN (
    SELECT jsonb_build_object(
      'id', id, 'kind', kind, 'dataUrl', data_url,
      'mimeType', mime_type, 'fileName', file_name, 'createdAt', created_at
    )
    FROM public.media_blobs
    WHERE id = p_blob_id
  );
END;
$$;

-- ADMIN: Tüm CRUD işlemleri
CREATE OR REPLACE FUNCTION public.rpc_admin_mutate(p_password TEXT, p_action TEXT, p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_item JSONB;
  v_split JSONB;
  v_id TEXT;
  v_blob JSONB;
  v_blob_id TEXT;
  v_rec RECORD;
  v_tpl RECORD;
  v_month TEXT;
  v_block TEXT;
  v_start INT;
  v_end INT;
  v_n INT;
  v_order INT;
  v_tpl_id TEXT;
  v_apply_month TEXT;
BEGIN
  IF NOT public._check_admin(p_password) THEN
    RAISE EXCEPTION 'Yönetici şifresi hatalı.';
  END IF;

  IF p_action = 'update_settings' THEN
    v_item := p_payload->'settings';
    UPDATE public.site_settings SET
      site_name = COALESCE(v_item->>'siteName', site_name),
      bank_name = COALESCE(v_item->>'bankName', bank_name),
      iban = COALESCE(v_item->>'iban', iban),
      account_holder = COALESCE(v_item->>'accountHolder', account_holder),
      default_dues_amount = COALESCE((v_item->>'defaultDuesAmount')::numeric, default_dues_amount),
      due_day_of_month = COALESCE((v_item->>'dueDayOfMonth')::int, due_day_of_month),
      opening_cash_balance = COALESCE((v_item->>'openingCashBalance')::numeric, opening_cash_balance),
      site_share_url = COALESCE(v_item->>'siteShareUrl', site_share_url)
    WHERE id = 1;

  ELSIF p_action = 'update_credentials' THEN
    IF length(btrim(COALESCE(p_payload->>'newPin', ''))) >= 4 THEN
      UPDATE public.site_secrets SET site_pin_hash = crypt(btrim(p_payload->>'newPin'), gen_salt('bf')), updated_at = NOW() WHERE id = 1;
    END IF;
    IF length(COALESCE(p_payload->>'newAdminPassword', '')) >= 4 THEN
      UPDATE public.site_secrets SET admin_password_hash = crypt(p_payload->>'newAdminPassword', gen_salt('bf')), updated_at = NOW() WHERE id = 1;
    END IF;

  ELSIF p_action = 'upsert_period' THEN
    v_item := p_payload->'period';
    INSERT INTO public.monthly_periods (month_key, dues_amount, notes)
    VALUES (v_item->>'monthKey', (v_item->>'duesAmount')::numeric, COALESCE(v_item->>'notes', ''))
    ON CONFLICT (month_key) DO UPDATE SET dues_amount = EXCLUDED.dues_amount, notes = EXCLUDED.notes;

  ELSIF p_action = 'upsert_apartment' THEN
    v_item := p_payload->'apartment';
    v_id := COALESCE(NULLIF(v_item->>'id', ''), 'apt-' || replace(gen_random_uuid()::text, '-', ''));
    INSERT INTO public.apartments (id, block, number, sort_order, resident_name, resident_initials, alt_payers, phone, is_active)
    VALUES (
      v_id,
      COALESCE(v_item->>'block', ''),
      v_item->>'number',
      COALESCE((v_item->>'sortOrder')::int, 1),
      COALESCE(v_item->>'residentName', ''),
      public._tr_initials(COALESCE(v_item->>'residentName', v_item->>'residentInitials')),
      COALESCE(v_item->'altPayers', '[]'::jsonb),
      COALESCE(v_item->>'phone', ''),
      COALESCE((v_item->>'isActive')::boolean, TRUE)
    )
    ON CONFLICT (id) DO UPDATE SET
      block = EXCLUDED.block,
      number = EXCLUDED.number,
      sort_order = EXCLUDED.sort_order,
      resident_name = EXCLUDED.resident_name,
      resident_initials = EXCLUDED.resident_initials,
      alt_payers = EXCLUDED.alt_payers,
      phone = EXCLUDED.phone,
      is_active = EXCLUDED.is_active;

  ELSIF p_action = 'bulk_create_apartments' THEN
    v_block := upper(btrim(COALESCE(p_payload->>'block', '')));
    v_start := GREATEST(1, COALESCE((p_payload->>'startNumber')::int, 1));
    v_end := LEAST(v_start + 199, GREATEST(v_start, COALESCE((p_payload->>'endNumber')::int, 12)));
    SELECT COALESCE(MAX(sort_order), 0) INTO v_order FROM public.apartments;
    FOR v_n IN v_start..v_end LOOP
      IF NOT EXISTS (SELECT 1 FROM public.apartments WHERE upper(block) = v_block AND number = v_n::text) THEN
        v_order := v_order + 1;
        INSERT INTO public.apartments (id, block, number, sort_order, resident_name, resident_initials, alt_payers, phone, is_active)
        VALUES ('apt-' || replace(gen_random_uuid()::text, '-', ''), v_block, v_n::text, v_order, '', '-', '[]'::jsonb, '', TRUE);
      END IF;
    END LOOP;

  ELSIF p_action = 'delete_apartment' THEN
    DELETE FROM public.apartments WHERE id = p_payload->>'apartmentId';

  ELSIF p_action = 'add_payment' THEN
    v_item := p_payload->'payment';
    INSERT INTO public.payments (id, apartment_id, amount, payment_date, method, target_month_key, extra_charge_id, payer_name, note, receipt_blob_id)
    VALUES (
      'pay-' || replace(gen_random_uuid()::text, '-', ''),
      v_item->>'apartmentId',
      (v_item->>'amount')::numeric,
      v_item->>'paymentDate',
      COALESCE(v_item->>'method', 'nakit'),
      NULLIF(v_item->>'targetMonthKey', ''),
      NULLIF(v_item->>'extraChargeId', ''),
      COALESCE(v_item->>'payerName', ''),
      COALESCE(v_item->>'note', ''),
      NULLIF(v_item->>'receiptBlobId', '')
    );

  ELSIF p_action = 'bulk_add_payments' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'payments', '[]'::jsonb)) LOOP
      INSERT INTO public.payments (id, apartment_id, amount, payment_date, method, target_month_key, extra_charge_id, payer_name, note)
      VALUES (
        'pay-' || replace(gen_random_uuid()::text, '-', ''),
        v_item->>'apartmentId',
        (v_item->>'amount')::numeric,
        v_item->>'paymentDate',
        COALESCE(v_item->>'method', 'ekstre'),
        NULLIF(v_item->>'targetMonthKey', ''),
        NULLIF(v_item->>'extraChargeId', ''),
        COALESCE(v_item->>'payerName', ''),
        COALESCE(v_item->>'note', '')
      );
    END LOOP;

  ELSIF p_action = 'delete_payment' THEN
    DELETE FROM public.payments WHERE id = p_payload->>'paymentId';

  ELSIF p_action = 'approve_receipt' THEN
    SELECT * INTO v_rec FROM public.pending_receipts WHERE id = p_payload->>'receiptId';
    IF FOUND THEN
      UPDATE public.pending_receipts SET status = 'approved', reviewed_at = NOW() WHERE id = v_rec.id;
      IF jsonb_typeof(p_payload->'splits') = 'array' AND jsonb_array_length(p_payload->'splits') > 0 THEN
        FOR v_split IN SELECT * FROM jsonb_array_elements(p_payload->'splits') LOOP
          IF COALESCE((v_split->>'amount')::numeric, 0) > 0 THEN
            INSERT INTO public.payments (id, apartment_id, amount, payment_date, method, target_month_key, extra_charge_id, payer_name, note, receipt_blob_id)
            VALUES (
              'pay-' || replace(gen_random_uuid()::text, '-', ''),
              COALESCE(NULLIF(p_payload->>'apartmentId', ''), v_rec.apartment_id),
              (v_split->>'amount')::numeric,
              COALESCE(NULLIF(p_payload->>'paymentDate', ''), v_rec.payment_date, to_char(NOW(), 'YYYY-MM-DD')),
              'havale',
              CASE WHEN v_split->>'kind' = 'extra' THEN NULL ELSE NULLIF(v_split->>'targetMonthKey', '') END,
              CASE WHEN v_split->>'kind' = 'extra' THEN NULLIF(v_split->>'extraChargeId', '') ELSE NULL END,
              COALESCE(p_payload->>'payerName', v_rec.payer_name, ''),
              COALESCE(p_payload->>'note', v_rec.note, 'Dekont onaylandı'),
              v_rec.receipt_blob_id
            );
          END IF;
        END LOOP;
      ELSE
        INSERT INTO public.payments (id, apartment_id, amount, payment_date, method, target_month_key, extra_charge_id, payer_name, note, receipt_blob_id)
        VALUES (
          'pay-' || replace(gen_random_uuid()::text, '-', ''),
          COALESCE(NULLIF(p_payload->>'apartmentId', ''), v_rec.apartment_id),
          COALESCE((p_payload->>'amount')::numeric, v_rec.declared_amount),
          COALESCE(NULLIF(p_payload->>'paymentDate', ''), v_rec.payment_date, to_char(NOW(), 'YYYY-MM-DD')),
          'havale',
          COALESCE(NULLIF(p_payload->>'targetMonthKey', ''), v_rec.target_month_key),
          CASE WHEN p_payload ? 'extraChargeId' THEN NULLIF(p_payload->>'extraChargeId', '') ELSE v_rec.extra_charge_id END,
          COALESCE(p_payload->>'payerName', v_rec.payer_name, ''),
          COALESCE(p_payload->>'note', v_rec.note, 'Dekont onaylandı'),
          v_rec.receipt_blob_id
        );
      END IF;
    END IF;

  ELSIF p_action = 'reject_receipt' THEN
    UPDATE public.pending_receipts SET status = 'rejected', reviewed_at = NOW() WHERE id = p_payload->>'receiptId';

  ELSIF p_action = 'upsert_extra_charge' THEN
    v_item := p_payload->'extraCharge';
    v_id := COALESCE(NULLIF(v_item->>'id', ''), 'ec-' || replace(gen_random_uuid()::text, '-', ''));
    INSERT INTO public.extra_charges (id, title, amount_per_apartment, due_date, note, is_active)
    VALUES (
      v_id,
      v_item->>'title',
      GREATEST(0, (v_item->>'amountPerApartment')::numeric),
      COALESCE(NULLIF(v_item->>'dueDate', ''), to_char(NOW(), 'YYYY-MM-DD')),
      COALESCE(v_item->>'note', ''),
      COALESCE((v_item->>'isActive')::boolean, TRUE)
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      amount_per_apartment = EXCLUDED.amount_per_apartment,
      due_date = EXCLUDED.due_date,
      note = EXCLUDED.note,
      is_active = EXCLUDED.is_active;

  ELSIF p_action = 'delete_extra_charge' THEN
    DELETE FROM public.extra_charges WHERE id = p_payload->>'extraChargeId';

  ELSIF p_action = 'upsert_expense' THEN
    v_item := p_payload->'expense';
    v_blob_id := NULLIF(v_item->>'invoiceBlobId', '');
    v_blob := p_payload->'blob';
    IF v_blob IS NOT NULL AND jsonb_typeof(v_blob) = 'object' THEN
      v_blob_id := 'blob-inv-' || replace(gen_random_uuid()::text, '-', '');
      INSERT INTO public.media_blobs (id, kind, data_url, mime_type, file_name)
      VALUES (v_blob_id, 'invoice', v_blob->>'dataUrl', COALESCE(v_blob->>'mimeType', 'image/jpeg'), COALESCE(v_blob->>'fileName', 'fatura'));
    END IF;
    v_id := COALESCE(NULLIF(v_item->>'id', ''), 'exp-' || replace(gen_random_uuid()::text, '-', ''));
    INSERT INTO public.expenses (id, month_key, title, category, amount, due_date, is_paid, paid_date, template_id, invoice_blob_id, note)
    VALUES (
      v_id,
      v_item->>'monthKey',
      v_item->>'title',
      v_item->>'category',
      (v_item->>'amount')::numeric,
      v_item->>'dueDate',
      COALESCE((v_item->>'isPaid')::boolean, FALSE),
      NULLIF(v_item->>'paidDate', ''),
      NULLIF(v_item->>'templateId', ''),
      v_blob_id,
      COALESCE(v_item->>'note', '')
    )
    ON CONFLICT (id) DO UPDATE SET
      month_key = EXCLUDED.month_key,
      title = EXCLUDED.title,
      category = EXCLUDED.category,
      amount = EXCLUDED.amount,
      due_date = EXCLUDED.due_date,
      is_paid = EXCLUDED.is_paid,
      paid_date = EXCLUDED.paid_date,
      template_id = EXCLUDED.template_id,
      invoice_blob_id = EXCLUDED.invoice_blob_id,
      note = EXCLUDED.note;

  ELSIF p_action = 'toggle_expense_paid' THEN
    UPDATE public.expenses SET
      is_paid = NOT is_paid,
      paid_date = CASE WHEN NOT is_paid THEN COALESCE(NULLIF(p_payload->>'paidDate', ''), to_char(NOW(), 'YYYY-MM-DD')) ELSE NULL END
    WHERE id = p_payload->>'expenseId';

  ELSIF p_action = 'delete_expense' THEN
    DELETE FROM public.media_blobs WHERE id = (SELECT invoice_blob_id FROM public.expenses WHERE id = p_payload->>'expenseId');
    DELETE FROM public.expenses WHERE id = p_payload->>'expenseId';

  ELSIF p_action = 'upsert_expense_template' THEN
    v_item := p_payload->'template';
    v_tpl_id := COALESCE(NULLIF(v_item->>'id', ''), 'tpl-' || replace(gen_random_uuid()::text, '-', ''));
    INSERT INTO public.expense_templates (id, title, category, default_amount, due_day_of_month, is_active)
    VALUES (v_tpl_id, v_item->>'title', v_item->>'category', (v_item->>'defaultAmount')::numeric, COALESCE((v_item->>'dueDayOfMonth')::int, 15), COALESCE((v_item->>'isActive')::boolean, TRUE))
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      category = EXCLUDED.category,
      default_amount = EXCLUDED.default_amount,
      due_day_of_month = EXCLUDED.due_day_of_month,
      is_active = EXCLUDED.is_active;

    v_apply_month := p_payload->>'applyToMonthKey';
    IF v_apply_month ~ '^\d{4}-\d{2}$' AND COALESCE((v_item->>'isActive')::boolean, TRUE) THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.expenses
        WHERE month_key = v_apply_month AND (template_id = v_tpl_id OR lower(title) = lower(v_item->>'title'))
      ) THEN
        INSERT INTO public.expenses (id, month_key, title, category, amount, due_date, is_paid, template_id)
        VALUES (
          'exp-' || replace(gen_random_uuid()::text, '-', ''),
          v_apply_month, v_item->>'title', v_item->>'category', (v_item->>'defaultAmount')::numeric,
          v_apply_month || '-' || lpad(LEAST(28, GREATEST(1, COALESCE((v_item->>'dueDayOfMonth')::int, 15)))::text, 2, '0'),
          FALSE, v_tpl_id
        );
      END IF;
    END IF;

  ELSIF p_action = 'delete_expense_template' THEN
    DELETE FROM public.expense_templates WHERE id = p_payload->>'templateId';

  ELSIF p_action = 'ensure_month_templates' THEN
    PERFORM public._ensure_templates_for_month(p_payload->>'monthKey');

  ELSIF p_action = 'copy_templates_to_month' THEN
    v_month := p_payload->>'monthKey';
    IF v_month ~ '^\d{4}-\d{2}$' THEN
      FOR v_tpl IN SELECT * FROM public.expense_templates WHERE is_active = TRUE LOOP
        IF NOT EXISTS (
          SELECT 1 FROM public.expenses
          WHERE month_key = v_month AND (template_id = v_tpl.id OR lower(title) = lower(v_tpl.title))
        ) THEN
          INSERT INTO public.expenses (id, month_key, title, category, amount, due_date, is_paid, template_id)
          VALUES (
            'exp-' || replace(gen_random_uuid()::text, '-', ''),
            v_month,
            v_tpl.title,
            v_tpl.category,
            v_tpl.default_amount,
            v_month || '-' || lpad(LEAST(28, GREATEST(1, v_tpl.due_day_of_month))::text, 2, '0'),
            FALSE,
            v_tpl.id
          );
        END IF;
      END LOOP;
    END IF;

  ELSIF p_action = 'restore_backup' THEN
    v_item := p_payload->'state';
    IF v_item->'settings' IS NOT NULL THEN
      UPDATE public.site_settings SET
        site_name = COALESCE(v_item->'settings'->>'siteName', site_name),
        bank_name = COALESCE(v_item->'settings'->>'bankName', bank_name),
        iban = COALESCE(v_item->'settings'->>'iban', iban),
        account_holder = COALESCE(v_item->'settings'->>'accountHolder', account_holder),
        default_dues_amount = COALESCE((v_item->'settings'->>'defaultDuesAmount')::numeric, default_dues_amount),
        due_day_of_month = COALESCE((v_item->'settings'->>'dueDayOfMonth')::int, due_day_of_month),
        opening_cash_balance = COALESCE((v_item->'settings'->>'openingCashBalance')::numeric, opening_cash_balance),
        site_share_url = COALESCE(v_item->'settings'->>'siteShareUrl', site_share_url)
      WHERE id = 1;
    END IF;
  END IF;

  RETURN public._build_admin_state();
END;
$$;

-- İç yardımcı fonksiyonları anon'dan gizle, yalnızca RPC'lere izin ver
REVOKE ALL ON FUNCTION public._ensure_templates_for_month(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._check_pin(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._check_admin(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._build_admin_state() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.rpc_healthcheck() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_public_site_info() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_resident_bootstrap(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_get_invoice_blob(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_submit_receipt(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_bootstrap(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_get_blob(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_mutate(TEXT, TEXT, JSONB) TO anon, authenticated;
