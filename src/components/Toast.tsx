import React, { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onClose }) => {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 3600);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;

  const colors =
    toast.type === 'success'
      ? 'bg-[#15803D] text-white'
      : toast.type === 'error'
      ? 'bg-[#B91C1C] text-white'
      : 'bg-[#0F4C5C] text-white';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 no-print"
    >
      <div className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 shadow-xl ${colors}`}>
        {toast.type === 'error' ? (
          <AlertTriangle className="h-5 w-5 shrink-0" />
        ) : (
          <CheckCircle2 className="h-5 w-5 shrink-0" />
        )}
        <p className="flex-1 text-sm font-semibold leading-snug">{toast.text}</p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 hover:bg-white/20"
          aria-label="Bildirimi kapat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
