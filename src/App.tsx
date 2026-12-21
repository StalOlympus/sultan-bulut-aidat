import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, SessionRole } from './types';
import { dataService, isSupabaseConfigured } from './services/dataService';
import { calculateDuesState } from './lib/duesCalculator';
import { getCurrentMonthKey, shiftMonthKey } from './lib/turkish';
import { PinGate } from './components/PinGate';
import { HeaderBar } from './components/HeaderBar';
import { BottomNav, TabKey } from './components/BottomNav';
import { DuesTab } from './components/DuesTab';
import { ExpensesTab } from './components/ExpensesTab';
import { UploadReceiptTab } from './components/UploadReceiptTab';
import { AdminApprovalsTab } from './components/AdminApprovalsTab';
import { AdminSettingsTab } from './components/AdminSettingsTab';
import { LightboxModal } from './components/LightboxModal';
import { Toast, ToastMessage } from './components/Toast';

const LS_PIN = 'site_aidat_saved_pin';
const LS_ADMIN = 'site_aidat_saved_admin';
const LS_PINNED_APT = 'site_aidat_pinned_apt';
const LS_LARGE_TEXT = 'site_aidat_large_text';
const LS_THEME = 'site_aidat_theme';

export function App() {
  const [siteNameHint, setSiteNameHint] = useState('Çınar Apartmanı');
  const [role, setRole] = useState<SessionRole | null>(null);
  const [activePin, setActivePin] = useState<string | null>(null);
  const [activeAdminPass, setActiveAdminPass] = useState<string | null>(null);
  const [showAdminGate, setShowAdminGate] = useState(false);

  const [state, setState] = useState<AppState | null>(null);
  const [booting, setBooting] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('dues');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(getCurrentMonthKey());
  const [uploadPrefillAptId, setUploadPrefillAptId] = useState<string | null>(null);
  const [uploadPrefillExtraId, setUploadPrefillExtraId] = useState<string | null>(null);
  const [pinnedApartmentId, setPinnedApartmentId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LS_PINNED_APT);
    } catch {
      return null;
    }
  });
  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_LARGE_TEXT) === '1';
    } catch {
      return false;
    }
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_THEME) === 'dark';
    } catch {
      return false;
    }
  });

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [lightbox, setLightbox] = useState<{
    open: boolean;
    title: string;
    imageUrl: string | null;
    loading: boolean;
  }>({ open: false, title: '', imageUrl: null, loading: false });

  const notify = (type: ToastMessage['type'], text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
    try {
      localStorage.setItem(LS_LARGE_TEXT, largeText ? '1' : '0');
    } catch {
      // ignore
    }
  }, [largeText]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(LS_THEME, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', darkMode ? '#0F1722' : '#0F4C5C');
    }
  }, [darkMode]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const name = await dataService.getPublicSiteName();
        if (mounted && name) setSiteNameHint(name);
      } catch {
        // ignore
      }

      const savedAdmin = localStorage.getItem(LS_ADMIN);
      const savedPin = localStorage.getItem(LS_PIN);
      if (savedAdmin) {
        try {
          const data = await dataService.adminBootstrap(savedAdmin);
          if (mounted) {
            setState(data);
            setRole('admin');
            setActiveAdminPass(savedAdmin);
          }
        } catch {
          localStorage.removeItem(LS_ADMIN);
        }
      } else if (savedPin) {
        try {
          const data = await dataService.residentBootstrap(savedPin);
          if (mounted) {
            setState(data);
            setRole('resident');
            setActivePin(savedPin);
          }
        } catch {
          localStorage.removeItem(LS_PIN);
        }
      }
      if (mounted) setBooting(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const ensuredMonthsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (role !== 'admin' || !activeAdminPass || !state) return;
    if (activeTab !== 'expenses') return;
    // Yalnızca gerçek takvim ayı için otomatik sabit gider oluştur;
    // geçmişe veya geleceğe göz atarken sahte dönem/gider ekleme!
    if (selectedMonthKey !== getCurrentMonthKey()) return;
    const hasActiveTemplates = (state.expenseTemplates || []).some((t) => t.isActive !== false);
    if (!hasActiveTemplates) return;
    const period = state.periods.find((p) => p.monthKey === selectedMonthKey);
    if (period?.templatesApplied || ensuredMonthsRef.current.has(selectedMonthKey)) return;
    ensuredMonthsRef.current.add(selectedMonthKey);
    void dataService
      .adminMutate(activeAdminPass, 'ensure_month_templates', { monthKey: selectedMonthKey })
      .then((updated) => setState(updated))
      .catch(() => {});
  }, [role, activeAdminPass, activeTab, selectedMonthKey, state]);

  const calc = useMemo(() => {
    if (!state) return null;
    return calculateDuesState(
      state.apartments,
      state.periods,
      state.payments,
      state.expenses,
      state.pendingReceipts,
      state.settings.openingCashBalance,
      selectedMonthKey,
      state.settings.defaultDuesAmount,
      state.extraCharges || []
    );
  }, [state, selectedMonthKey]);

  const handleResidentLogin = async (pin: string, remember: boolean) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await dataService.residentBootstrap(pin);
      setState(data);
      setRole('resident');
      setActivePin(pin);
      setShowAdminGate(false);
      setActiveTab('dues');
      if (remember) localStorage.setItem(LS_PIN, pin);
      else localStorage.removeItem(LS_PIN);
      localStorage.removeItem(LS_ADMIN);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Giriş yapılamadı.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (password: string, remember: boolean) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await dataService.adminBootstrap(password);
      setState(data);
      setRole('admin');
      setActiveAdminPass(password);
      setShowAdminGate(false);
      if (remember) localStorage.setItem(LS_ADMIN, password);
      else localStorage.removeItem(LS_ADMIN);
      notify('success', 'Yönetici girişi başarılı.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Yönetici şifresi hatalı.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(LS_PIN);
    localStorage.removeItem(LS_ADMIN);
    setRole(null);
    setActivePin(null);
    setActiveAdminPass(null);
    setState(null);
    setShowAdminGate(false);
    setAuthError(null);
    setActiveTab('dues');
  };

  const handlePinApartment = (id: string | null) => {
    setPinnedApartmentId(id);
    try {
      if (id) localStorage.setItem(LS_PINNED_APT, id);
      else localStorage.removeItem(LS_PINNED_APT);
    } catch {
      // ignore
    }
    notify('info', id ? 'Daireniz en üste sabitlendi.' : 'Sabitleme kaldırıldı.');
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('success', `${label} kopyalandı!`);
    } catch {
      notify('error', 'Kopyalama başarısız oldu. Lütfen elle seçip kopyalayın.');
    }
  };

  const openBlob = async (blobId: string, title: string, kind: 'invoice' | 'receipt') => {
    setLightbox({ open: true, title, imageUrl: null, loading: true });
    try {
      const blob =
        role === 'admin' && activeAdminPass
          ? await dataService.adminGetBlob(activeAdminPass, blobId)
          : kind === 'invoice' && activePin
          ? await dataService.getInvoiceBlob(activePin, blobId)
          : null;
      setLightbox({
        open: true,
        title,
        imageUrl: blob?.dataUrl || null,
        loading: false,
      });
    } catch {
      setLightbox({ open: true, title, imageUrl: null, loading: false });
    }
  };

  const runAdminAction = async (
    action: string,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => {
    if (!activeAdminPass) return;
    try {
      const updated = await dataService.adminMutate(activeAdminPass, action, payload);
      setState(updated);
      if (successMsg) notify('success', successMsg);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'İşlem başarısız.');
    }
  };

  const handleSubmitReceipt = async (payload: Parameters<typeof dataService.submitReceipt>[1]) => {
    try {
      // Yönetici de dekont gönderebilsin (demo veya canlıda)
      const pinToUse =
        activePin || (role === 'admin' && state?.settings.sitePin) || '1234';
      await dataService.submitReceipt(pinToUse, payload);
      if (role === 'admin' && activeAdminPass) {
        const refreshed = await dataService.adminBootstrap(activeAdminPass);
        setState(refreshed);
      } else if (activePin) {
        const refreshed = await dataService.residentBootstrap(activePin);
        setState(refreshed);
      }
      notify('success', 'Dekontunuz yönetici onayına gönderildi.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Dekont gönderilemedi.');
      throw err;
    }
  };

  if (booting) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8F7F4] p-6">
        <div className="text-center text-base font-bold text-[#0F4C5C]">
          Yükleniyor...
        </div>
      </div>
    );
  }

  if (!role || !state || !calc || showAdminGate) {
    return (
      <PinGate
        siteName={state?.settings.siteName || siteNameHint}
        isDemo={!isSupabaseConfigured}
        initialMode={showAdminGate ? 'admin' : 'resident'}
        loading={authLoading}
        error={authError}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onResidentLogin={handleResidentLogin}
        onAdminLogin={handleAdminLogin}
      />
    );
  }

  const currentExpectedDues =
    state.periods.find((p) => p.monthKey === selectedMonthKey)?.duesAmount ??
    state.settings.defaultDuesAmount;

  return (
    <div className="min-h-dvh bg-[#F8F7F4] pb-24">
      <HeaderBar
        siteName={state.settings.siteName}
        role={role}
        isDemo={!isSupabaseConfigured}
        largeText={largeText}
        darkMode={darkMode}
        onToggleLargeText={() => setLargeText((v) => !v)}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onSwitchToAdmin={() => {
          setAuthError(null);
          setShowAdminGate(true);
        }}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-3xl px-3 py-4 sm:px-4">
        {activeTab === 'dues' && (
          <DuesTab
            role={role}
            settings={state.settings}
            calc={calc}
            payments={state.payments}
            extraCharges={state.extraCharges || []}
            pinnedApartmentId={pinnedApartmentId}
            onPinApartment={handlePinApartment}
            onGoToCurrentMonth={() => setSelectedMonthKey(getCurrentMonthKey())}
            onChangeMonth={(delta) => setSelectedMonthKey((k) => shiftMonthKey(k, delta))}
            onGoToUpload={(aptId, extraChargeId) => {
              setUploadPrefillAptId(aptId);
              setUploadPrefillExtraId(extraChargeId || null);
              setActiveTab('upload');
            }}
            onCopyText={handleCopyText}
            onAddPayment={(payment) =>
              runAdminAction('add_payment', { payment }, 'Ödeme kaydedildi.')
            }
            onBulkAddPayments={(payments) =>
              runAdminAction(
                'bulk_add_payments',
                { payments },
                `${payments.length} ödeme kalemi kaydedildi.`
              )
            }
            onDeletePayment={(paymentId) =>
              runAdminAction('delete_payment', { paymentId }, 'Ödeme kaydı silindi.')
            }
            onSaveExtraCharge={(extraCharge) =>
              runAdminAction('upsert_extra_charge', { extraCharge }, 'Ekstra ödeme kaydedildi.')
            }
            onDeleteExtraCharge={(extraChargeId) =>
              runAdminAction('delete_extra_charge', { extraChargeId }, 'Ekstra ödeme silindi.')
            }
            onViewReceipt={(blobId, title) => void openBlob(blobId, title, 'receipt')}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesTab
            role={role}
            calc={calc}
            expenses={state.expenses}
            templates={state.expenseTemplates}
            onGoToCurrentMonth={() => setSelectedMonthKey(getCurrentMonthKey())}
            onChangeMonth={(delta) => setSelectedMonthKey((k) => shiftMonthKey(k, delta))}
            onViewInvoice={(blobId, title) => void openBlob(blobId, title, 'invoice')}
            onTogglePaid={(expenseId) =>
              runAdminAction('toggle_expense_paid', { expenseId }, 'Gider durumu güncellendi.')
            }
            onSaveExpense={async (expense, blob, alsoCreateTemplate) => {
              await runAdminAction('upsert_expense', { expense, blob }, 'Gider kaydedildi.');
              if (alsoCreateTemplate && activeAdminPass) {
                const day = Math.min(28, Math.max(1, Number(expense.dueDate.slice(8, 10)) || 15));
                await runAdminAction(
                  'upsert_expense_template',
                  {
                    template: {
                      title: expense.title,
                      category: expense.category,
                      defaultAmount: expense.amount,
                      dueDayOfMonth: day,
                      isActive: true,
                    },
                  },
                  'Sabit gider şablonu olarak da eklendi (her ay otomatik yenilenir).'
                );
              }
            }}
            onDeleteExpense={(expenseId) =>
              runAdminAction('delete_expense', { expenseId }, 'Gider silindi.')
            }
            onSaveTemplate={(template, applyToMonthKey) =>
              runAdminAction(
                'upsert_expense_template',
                { template, applyToMonthKey },
                template.id ? 'Şablon güncellendi.' : 'Sabit gider şablonu eklendi.'
              )
            }
            onDeleteTemplate={(templateId) =>
              runAdminAction('delete_expense_template', { templateId }, 'Şablon silindi.')
            }
          />
        )}

        {activeTab === 'upload' && (
          <UploadReceiptTab
            role={role}
            apartments={state.apartments}
            extraCharges={calc.extraSummaries
              .filter((es) => !es.isCompleted)
              .map((es) => es.extraCharge)}
            selectedMonthKey={selectedMonthKey}
            expectedDues={currentExpectedDues}
            defaultApartmentId={uploadPrefillAptId || pinnedApartmentId}
            defaultExtraChargeId={uploadPrefillExtraId}
            onSubmitReceipt={handleSubmitReceipt}
          />
        )}

        {activeTab === 'approvals' && role === 'admin' && (
          <AdminApprovalsTab
            apartments={state.apartments}
            extraCharges={calc.extraSummaries
              .filter((es) => !es.isCompleted)
              .map((es) => es.extraCharge)}
            pendingReceipts={state.pendingReceipts}
            existingPayments={state.payments}
            selectedMonthKey={selectedMonthKey}
            expectedDues={currentExpectedDues}
            onViewReceipt={(blobId, title) => void openBlob(blobId, title, 'receipt')}
            onApproveReceipt={(payload) =>
              runAdminAction('approve_receipt', payload, 'Dekont onaylandı ve ödeme işlendi.')
            }
            onRejectReceipt={(receiptId) =>
              runAdminAction('reject_receipt', { receiptId }, 'Dekont reddedildi.')
            }
            onBulkAddPayments={(payments) =>
              runAdminAction(
                'bulk_add_payments',
                { payments },
                `${payments.length} ödeme banka ekstresinden eklendi.`
              )
            }
          />
        )}

        {activeTab === 'settings' && role === 'admin' && (
          <AdminSettingsTab
            state={state}
            calc={calc}
            isDemo={!isSupabaseConfigured}
            onCopyText={handleCopyText}
            onSaveSettings={(settings) =>
              runAdminAction('update_settings', { settings }, 'Site ayarları kaydedildi.')
            }
            onUpdatePeriodDues={(monthKey, duesAmount) =>
              runAdminAction(
                'upsert_period',
                { period: { monthKey, duesAmount, notes: '' } },
                'Ay aidat tutarı güncellendi.'
              )
            }
            onUpdateCredentials={async (newPin, newAdminPassword) => {
              await runAdminAction(
                'update_credentials',
                { newPin, newAdminPassword },
                'Giriş şifreleri güncellendi.'
              );
              if (newAdminPassword) {
                setActiveAdminPass(newAdminPassword);
                if (localStorage.getItem(LS_ADMIN)) {
                  localStorage.setItem(LS_ADMIN, newAdminPassword);
                }
              }
              if (newPin && localStorage.getItem(LS_PIN)) {
                localStorage.setItem(LS_PIN, newPin);
              }
            }}
            onSaveApartment={(apartment) =>
              runAdminAction('upsert_apartment', { apartment }, 'Daire kaydedildi.')
            }
            onBulkCreateApartments={(block, startNumber, endNumber) =>
              runAdminAction(
                'bulk_create_apartments',
                { block, startNumber, endNumber },
                'Daireler oluşturuldu.'
              )
            }
            onDeleteApartment={(apartmentId) =>
              runAdminAction('delete_apartment', { apartmentId }, 'Daire silindi.')
            }
            onRestoreBackup={(backupState) =>
              runAdminAction('restore_backup', { state: backupState }, 'Yedek geri yüklendi.')
            }
            onResetDemo={
              dataService.resetDemoData
                ? async () => {
                    const fresh = await dataService.resetDemoData!();
                    setState(fresh);
                    notify('info', 'Demo verileri başlangıç haline döndürüldü.');
                  }
                : undefined
            }
          />
        )}
      </main>

      <BottomNav
        role={role}
        activeTab={activeTab}
        pendingCount={calc.totalPendingReceipts}
        onChange={(tab) => setActiveTab(tab)}
      />

      <LightboxModal
        open={lightbox.open}
        title={lightbox.title}
        imageUrl={lightbox.imageUrl}
        loading={lightbox.loading}
        onClose={() => setLightbox((l) => ({ ...l, open: false }))}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export default App;
