import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Lock, Eye, EyeOff, Building2, ArrowRight, Moon, Sun } from 'lucide-react';
import { DEMO_ADMIN_PASSWORD, DEMO_SITE_PIN } from '../services/seedData';

interface PinGateProps {
  siteName: string;
  isDemo: boolean;
  initialMode?: 'resident' | 'admin';
  loading: boolean;
  error: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onResidentLogin: (pin: string, remember: boolean) => void;
  onAdminLogin: (password: string, remember: boolean) => void;
}

export const PinGate: React.FC<PinGateProps> = ({
  siteName,
  isDemo,
  initialMode = 'resident',
  loading,
  error,
  darkMode,
  onToggleDarkMode,
  onResidentLogin,
  onAdminLogin,
}) => {
  const [mode, setMode] = useState<'resident' | 'admin'>(initialMode);
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [remember, setRemember] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'resident') {
      if (!pin.trim()) return;
      onResidentLogin(pin.trim(), remember);
    } else {
      if (!password) return;
      onAdminLogin(password, remember);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8F7F4] px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Tema Geçiş Düğmesi */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={darkMode}
            aria-label={darkMode ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2DFD7] bg-white px-3.5 text-xs font-bold text-[#182230] shadow-2xs hover:bg-[#EFECE5]"
          >
            {darkMode ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                <span>Aydınlık Tema</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-[#0F4C5C]" />
                <span>Karanlık Tema</span>
              </>
            )}
          </button>
        </div>

        {/* Başlık Kartı */}
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0F4C5C] text-white shadow-lg">
            <Building2 className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#182230]">
            {siteName}
          </h1>
          <p className="mt-1.5 text-base text-[#526071]">
            Aidat ve gider takip panosu
          </p>
          {isDemo && (
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold text-amber-900 border border-amber-300">
              Demo / Deneme Modu
            </span>
          )}
        </div>

        {/* Giriş Kartı */}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-[#E2DFD7] bg-white p-6 shadow-sm space-y-5"
        >
          {/* Sekme Seçimi */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F8F7F4] p-1.5 border border-[#E2DFD7]">
            <button
              type="button"
              onClick={() => setMode('resident')}
              className={`min-h-[48px] rounded-xl text-sm font-bold transition ${
                mode === 'resident'
                  ? 'bg-[#0F4C5C] text-white shadow-xs'
                  : 'text-[#526071] hover:text-[#182230]'
              }`}
            >
              Sakin Girişi
            </button>
            <button
              type="button"
              onClick={() => setMode('admin')}
              className={`min-h-[48px] rounded-xl text-sm font-bold transition ${
                mode === 'admin'
                  ? 'bg-[#0F4C5C] text-white shadow-xs'
                  : 'text-[#526071] hover:text-[#182230]'
              }`}
            >
              Yönetici Girişi
            </button>
          </div>

          {mode === 'resident' ? (
            <div className="space-y-2">
              <label
                htmlFor="pin-input"
                className="flex items-center gap-2 text-base font-bold text-[#182230]"
              >
                <KeyRound className="h-5 w-5 text-[#0F4C5C]" />
                Ortak Site Kodu (PIN)
              </label>
              <p className="text-sm text-[#526071]">
                Yöneticinizden aldığınız kısa kodu bir kez girin; bu telefon sizi hatırlar.
              </p>
              <div className="relative pt-1">
                <input
                  id="pin-input"
                  type={showSecret ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="Örn: 1234"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="min-h-[58px] w-full rounded-2xl border-2 border-[#D6D3C8] bg-[#F8F7F4] px-4 pr-14 text-center text-2xl font-bold tracking-[0.25em] text-[#182230] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-xl text-[#526071] hover:bg-[#E2DFD7]/50"
                  aria-label={showSecret ? 'Kodu gizle' : 'Kodu göster'}
                >
                  {showSecret ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label
                htmlFor="admin-input"
                className="flex items-center gap-2 text-base font-bold text-[#182230]"
              >
                <Lock className="h-5 w-5 text-[#0F4C5C]" />
                Yönetici Şifresi
              </label>
              <p className="text-sm text-[#526071]">
                Dekont onaylama, nakit ödeme ve gider düzenleme için yönetici şifresini girin.
              </p>
              <div className="relative pt-1">
                <input
                  id="admin-input"
                  type={showSecret ? 'text' : 'password'}
                  placeholder="Yönetici şifreniz"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[56px] w-full rounded-2xl border-2 border-[#D6D3C8] bg-[#F8F7F4] px-4 pr-14 text-lg font-semibold text-[#182230] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-xl text-[#526071] hover:bg-[#E2DFD7]/50"
                  aria-label={showSecret ? 'Şifreyi gizle' : 'Şifreyi göster'}
                >
                  {showSecret ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
          )}

          {/* Beni Hatırla */}
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-5 w-5 rounded accent-[#0F4C5C]"
            />
            <span className="text-sm font-medium text-[#182230]">
              Bu telefonda beni hatırla (tekrar şifre sormasın)
            </span>
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (mode === 'resident' ? !pin.trim() : !password)}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F4C5C] px-5 text-lg font-bold text-white shadow-sm transition hover:bg-[#0B3A46] disabled:opacity-50"
          >
            <span>{loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}</span>
            {!loading && <ArrowRight className="h-5 w-5" />}
          </button>
        </form>

        {/* Demo Yardımcı Kart */}
        {isDemo && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-amber-950 space-y-2.5">
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-5 w-5 text-amber-700 shrink-0" />
              <span>Hızlı Deneme (Örnek Verilerle)</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setMode('resident');
                  setPin(DEMO_SITE_PIN);
                  onResidentLogin(DEMO_SITE_PIN, remember);
                }}
                className="min-h-[46px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-left text-xs font-bold text-[#182230] hover:bg-amber-100"
              >
                Sakin Olarak Aç
                <span className="block text-[11px] font-medium text-[#526071]">
                  PIN: {DEMO_SITE_PIN}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setPassword(DEMO_ADMIN_PASSWORD);
                  onAdminLogin(DEMO_ADMIN_PASSWORD, remember);
                }}
                className="min-h-[46px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-left text-xs font-bold text-[#182230] hover:bg-amber-100"
              >
                Yönetici Olarak Aç
                <span className="block text-[11px] font-medium text-[#526071]">
                  Şifre: {DEMO_ADMIN_PASSWORD}
                </span>
              </button>
            </div>
          </div>
        )}

        <p className="text-center text-xs text-[#526071]">
          Kurulum gerekmez. Gizlilik için sakin ekranında yalnızca ad-soyad baş harfleri görünür.
        </p>
      </div>
    </div>
  );
};
