import React, { useEffect } from 'react';
import { X, Download } from 'lucide-react';

interface LightboxModalProps {
  open: boolean;
  title: string;
  imageUrl: string | null;
  loading?: boolean;
  onClose: () => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  open,
  title,
  imageUrl,
  loading = false,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#E2DFD7] px-5 py-4">
          <h3 className="truncate text-lg font-bold text-[#182230]">{title}</h3>
          <div className="flex items-center gap-2">
            {imageUrl && (
              <a
                href={imageUrl}
                download={title.replace(/\s+/g, '-').toLowerCase()}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F8F7F4] px-3 text-sm font-semibold text-[#0F4C5C] border border-[#E2DFD7] hover:bg-[#EFECE5]"
              >
                <Download className="h-4 w-4" />
                <span>İndir</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F8F7F4] text-[#182230] border border-[#E2DFD7] hover:bg-[#EFECE5]"
              aria-label="Kapat"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center overflow-auto bg-[#F8F7F4] p-4">
          {loading ? (
            <div className="py-12 text-center text-base font-medium text-[#526071]">
              Görsel yükleniyor...
            </div>
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt={title}
              className="max-h-[72vh] w-auto rounded-xl border border-[#E2DFD7] bg-white object-contain shadow-xs"
            />
          ) : (
            <div className="py-12 text-center text-base font-medium text-[#B91C1C]">
              Görsel bulunamadı.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
