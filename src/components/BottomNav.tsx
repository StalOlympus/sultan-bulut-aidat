import React from 'react';
import { Wallet, ReceiptText, Upload, ClipboardCheck, Settings } from 'lucide-react';
import { SessionRole } from '../types';

export type TabKey = 'dues' | 'expenses' | 'upload' | 'approvals' | 'settings';

interface BottomNavProps {
  role: SessionRole;
  activeTab: TabKey;
  pendingCount: number;
  onChange: (tab: TabKey) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  role,
  activeTab,
  pendingCount,
  onChange,
}) => {
  const items: Array<{ key: TabKey; label: string; icon: React.FC<{ className?: string }>; badge?: number }> = [
    { key: 'dues', label: 'Aidatlar', icon: Wallet },
    { key: 'expenses', label: 'Giderler', icon: ReceiptText },
    { key: 'upload', label: 'Dekont', icon: Upload },
  ];

  if (role === 'admin') {
    items.push({ key: 'approvals', label: 'Onaylar', icon: ClipboardCheck, badge: pendingCount });
    items.push({ key: 'settings', label: 'Ayarlar', icon: Settings });
  }

  return (
    <nav
      aria-label="Ana menü"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E2DFD7] bg-white/98 backdrop-blur-md pb-safe no-print"
    >
      <div className="mx-auto flex max-w-3xl items-stretch justify-around px-1 pt-1.5 pb-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              className={`relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-bold transition ${
                active
                  ? 'bg-[#0F4C5C]/10 text-[#0F4C5C]'
                  : 'text-[#526071] hover:bg-[#F8F7F4] hover:text-[#182230]'
              }`}
            >
              <div className="relative">
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
