import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import { PILOT_AVATAR_PRESETS, type PilotAvatarPreset } from '../data/pilotAvatarCatalog';

interface PilotAvatarGalleryGridProps {
  currentAvatarUrl: string;
  savingUrl: string | null;
  disabled?: boolean;
  onSelect: (preset: PilotAvatarPreset) => void;
  columns?: 'compact' | 'wide';
}

export const PilotAvatarGalleryGrid: React.FC<PilotAvatarGalleryGridProps> = ({
  currentAvatarUrl,
  savingUrl,
  disabled = false,
  onSelect,
  columns = 'wide',
}) => {
  const gridClass =
    columns === 'compact'
      ? 'grid grid-cols-2 sm:grid-cols-3 gap-3'
      : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5';

  return (
    <div className={gridClass} role="radiogroup" aria-label="Bộ sưu tập ảnh đại diện phi công">
      {PILOT_AVATAR_PRESETS.map((preset) => {
        const isSelected = currentAvatarUrl === preset.url;
        const isSavingThis = savingUrl === preset.url;

        return (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled || Boolean(savingUrl)}
            onClick={() => onSelect(preset)}
            className={`group relative flex flex-col items-center text-center p-2.5 rounded-2xl border transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
              isSelected
                ? 'border-[#FF6B00] bg-[#FF6B00]/[0.08] dark:bg-[#FF6B00]/15 shadow-xs'
                : 'border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 hover:border-[#FF6B00]/55 hover:bg-slate-50 dark:hover:bg-slate-800/80'
            }`}
          >
            <div className="relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full overflow-hidden border-2 border-white dark:border-slate-800 shadow-sm ring-1 ring-slate-200 dark:ring-slate-700 group-hover:scale-[1.03] transition-transform">
              <img
                src={preset.url}
                alt={preset.nameVi}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {isSavingThis && (
                <span className="absolute inset-0 bg-slate-950/55 flex items-center justify-center text-white">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </span>
              )}
            </div>

            {isSelected && !isSavingThis && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#FF6B00] text-white flex items-center justify-center shadow-xs"
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            )}

            <span className="mt-2 text-xs font-bold text-slate-900 dark:text-white leading-tight line-clamp-1">
              {preset.nameVi}
            </span>
            <span className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-tight line-clamp-1">
              {isSelected ? 'Đang sử dụng' : preset.roleVi}
            </span>
          </button>
        );
      })}
    </div>
  );
};

interface PilotAvatarPickerModalProps {
  open: boolean;
  currentAvatarUrl: string;
  savingUrl: string | null;
  onSelect: (preset: PilotAvatarPreset) => Promise<void> | void;
  onResetDefault?: () => Promise<void> | void;
  onClose: () => void;
}

export const PilotAvatarPickerModal: React.FC<PilotAvatarPickerModalProps> = ({
  open,
  currentAvatarUrl,
  savingUrl,
  onSelect,
  onResetDefault,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingUrl) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, savingUrl, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const modal = (
    <div
      className="fixed inset-0 z-[92] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !savingUrl) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilot-avatar-modal-title"
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#D94E00] dark:text-[#FF8524]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Bộ sưu tập Phi công</span>
            </div>
            <h3
              id="pilot-avatar-modal-title"
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white"
            >
              Chọn ảnh đại diện phi công minh họa
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hiển thị đồng bộ ngay lập tức trên Bảng xếp hạng, Trang cá nhân và Hộp thư tin nhắn.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(savingUrl)}
            onClick={onClose}
            aria-label="Đóng cửa sổ chọn ảnh đại diện"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto">
          <PilotAvatarGalleryGrid
            currentAvatarUrl={currentAvatarUrl}
            savingUrl={savingUrl}
            onSelect={(preset) => void onSelect(preset)}
            columns="compact"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90">
          {currentAvatarUrl && onResetDefault ? (
            <button
              type="button"
              disabled={Boolean(savingUrl)}
              onClick={() => void onResetDefault()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Dùng chữ viết tắt mặc định</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Nhấn vào chân dung phi công để áp dụng ngay.
            </span>
          )}
          <button
            type="button"
            disabled={Boolean(savingUrl)}
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};
