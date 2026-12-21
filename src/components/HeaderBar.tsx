import React from 'react';
import { Building2, LogOut, Moon, Shield, Sun, Type } from 'lucide-react';
import { SessionRole } from '../types';

interface HeaderBarProps {
  siteName: string;
  role: SessionRole;
  isDemo: boolean;
  largeText: boolean;
  darkMode: boolean;
  onToggleLargeText: () => void;
  onToggleDarkMode: () => void;
  onSwitchToAdmin: () => void;
  onLogout: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  siteName,
  role,
  isDemo,
  largeText,
  darkMode,
  onToggleLargeText,
  onToggleDarkMode,
  onSwitchToAdmin,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2DFD7] bg-white/95 backdrop-blur-md no-print">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F4C5C] text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold leading-tight text-[#182230]">
              {siteName}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  role === 'admin'
                    ? 'bg-[#0F4C5C]/15 text-[#0F4C5C]'
                    : 'bg-[#15803D]/12 text-[#15803D]'
                }`}
              >
                {role === 'admin' ? 'Yönetici' : 'Sakin'}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  isDemo
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-emerald-100 text-emerald-900'
                }`}
              >
                {isDemo ? 'Demo' : 'Canlı'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={darkMode}
            aria-label={darkMode ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
            title={darkMode ? 'Aydınlık tema' : 'Karanlık tema'}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] text-[#182230] transition hover:bg-[#EFECE5]"
          >
            {darkMode ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLargeText}
            aria-pressed={largeText}
            title="Yazıları büyüt veya küçült"
            className={`flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-xs font-extrabold transition ${
              largeText
                ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white'
                : 'border-[#E2DFD7] bg-[#F8F7F4] text-[#182230] hover:bg-[#EFECE5]'
            }`}
          >
            <Type className="h-4 w-4" />
            <span>A+</span>
          </button>

          {role === 'resident' && (
            <button
              type="button"
              onClick={onSwitchToAdmin}
              title="Yönetici girişi"
              className="flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] px-2.5 text-xs font-bold text-[#0F4C5C] hover:bg-[#EFECE5]"
            >
              <Shield className="h-4 w-4" />
              <span className="hidden sm:inline">Yönetici</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            title="Çıkış yap"
            aria-label="Çıkış yap"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2DFD7] bg-[#F8F7F4] text-[#526071] hover:bg-red-50 hover:text-[#B91C1C]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
