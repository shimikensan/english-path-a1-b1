import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Monitor, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  /** Shows an icon-only button on < 640px mobile headers to prevent top-bar overflow */
  iconOnlyOnMobile?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  iconOnlyOnMobile = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Lock background scroll & support Escape key while install guide modal is open
  useEffect(() => {
    if (!showGuideModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuideModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showGuideModal]);

  // Hide only when already running inside an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        return;
      }
      return;
    }
    setShowGuideModal(true);
  };

  const guideModal =
    showGuideModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            onClick={() => setShowGuideModal(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FF6B00]/15 border border-[#FF6B00]/40 text-[#FF6B00] flex items-center justify-center shrink-0">
                    {isIOS || isAndroid ? (
                      <Smartphone className="w-5 h-5" />
                    ) : (
                      <Monitor className="w-5 h-5" />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <h3
                      id="pwa-install-guide-title"
                      className="text-base font-bold text-slate-900 dark:text-white"
                    >
                      {isIOS
                        ? 'Tải xuống & Cài đặt trên iPhone / iPad'
                        : isAndroid
                          ? 'Tải xuống & Cài đặt trên Android'
                          : 'Tải xuống & Cài đặt Ứng dụng'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Cài đặt ứng dụng về màn hình chính để mở nhanh toàn màn hình và ôn từ vựng cả khi ngoại tuyến.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="p-2 -mr-1 -mt-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors cursor-pointer"
                  aria-label="Đóng hướng dẫn"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5 leading-relaxed">
                  <li>
                    Mở ứng dụng bằng trình duyệt <strong className="text-slate-900 dark:text-white">Safari</strong>.
                  </li>
                  <li>
                    Nhấn biểu tượng{' '}
                    <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white">
                      Chia sẻ <Share className="w-3.5 h-3.5 inline shrink-0" />
                    </strong>{' '}
                    trên thanh công cụ phía dưới.
                  </li>
                  <li>
                    Cuộn xuống và chọn{' '}
                    <strong className="text-slate-900 dark:text-white">
                      Thêm vào Màn hình chính
                    </strong>{' '}
                    (Add to Home Screen).
                  </li>
                  <li>
                    Nhấn <strong className="text-slate-900 dark:text-white">Thêm</strong> để hoàn tất cài đặt.
                  </li>
                </ol>
              ) : isAndroid ? (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5 leading-relaxed">
                  <li>
                    Mở trang web bằng trình duyệt <strong className="text-slate-900 dark:text-white">Chrome</strong> hoặc <strong className="text-slate-900 dark:text-white">Edge</strong>.
                  </li>
                  <li>
                    Nhấn biểu tượng menu{' '}
                    <strong className="inline-flex items-center gap-0.5 text-slate-900 dark:text-white">
                      ba chấm <MoreVertical className="w-3.5 h-3.5 inline shrink-0" />
                    </strong>{' '}
                    ở góc trên bên phải trình duyệt.
                  </li>
                  <li>
                    Chọn <strong className="text-slate-900 dark:text-white">Cài đặt ứng dụng</strong> (Install app) hoặc{' '}
                    <strong className="text-slate-900 dark:text-white">Thêm vào màn hình chính</strong>.
                  </li>
                </ol>
              ) : (
                <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {isInIframe && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                      Bạn đang xem trong khung nhúng. Hãy mở trực tiếp đường dẫn trang web ở tab trình duyệt riêng để trình duyệt hiện nút cài đặt 1 chạm.
                    </div>
                  )}
                  <ol className="space-y-2.5 list-decimal pl-5">
                    <li>
                      <strong className="text-slate-900 dark:text-white">Chrome / Edge (Windows, Mac):</strong>{' '}
                      Nhấn biểu tượng <strong className="text-slate-900 dark:text-white">Cài đặt (màn hình có mũi tên tải xuống)</strong> ở góc phải thanh địa chỉ, hoặc vào menu{' '}
                      <strong className="text-slate-900 dark:text-white">⋮ → Lưu và chia sẻ → Cài đặt trang dưới dạng ứng dụng</strong>.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">Safari (macOS):</strong>{' '}
                      Chọn menu <strong className="text-slate-900 dark:text-white">Tệp (File) → Thêm vào Dock</strong>.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">Điện thoại (iPhone / Android):</strong>{' '}
                      Mở trên Safari/Chrome rồi chọn <strong className="text-slate-900 dark:text-white">Thêm vào Màn hình chính</strong>.
                    </li>
                  </ol>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] active:scale-[0.99] py-2.5 text-sm font-bold text-white transition-all cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Tải xuống & cài đặt ứng dụng về thiết bị để học nhanh cả khi ngoại tuyến"
        aria-label="Tải xuống ứng dụng"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          iconOnlyOnMobile
            ? 'p-2 sm:px-2.5 sm:py-1.5 text-xs'
            : compact
              ? 'px-2.5 py-1.5 text-xs'
              : 'px-2.5 py-1.5 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={iconOnlyOnMobile ? 'hidden sm:inline' : ''}>Tải xuống</span>
      </button>

      {guideModal}
    </>
  );
};
