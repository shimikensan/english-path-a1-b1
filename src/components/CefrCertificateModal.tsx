import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CheckCircle2,
  FileDown,
  Globe,
  ImageDown,
  Info,
  Loader2,
  Palette,
  RotateCcw,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LearnerCEFRLevel } from '../types';
import {
  buildCertificateSerialCode,
  computeAllCefrCertificateMetrics,
  downloadCefrCertificatePdf,
  downloadCefrCertificatePng,
  pickDefaultCertificateLevel,
  renderCefrCertificateToCanvas,
  type CertificateLanguage,
  type CertificateThemeId,
} from '../utils/cefrCertificateGenerator';

interface CefrCertificateModalProps {
  isOpen: boolean;
  initialLevel?: LearnerCEFRLevel;
  onClose: () => void;
}

const THEME_OPTIONS: Array<{
  id: CertificateThemeId;
  label: string;
  desc: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'classic_ivory',
    label: 'Cổ điển Hoàng gia',
    desc: 'Giấy ngà · Viền vàng kim',
    swatches: ['#FFFDF7', '#9A6B20', '#D94E00'],
  },
  {
    id: 'cockpit_navy',
    label: 'Buồng lái Phi công',
    desc: 'Xanh Navy · Ánh cam vàng',
    swatches: ['#07111F', '#D97706', '#FF8524'],
  },
  {
    id: 'modern_editorial',
    label: 'Học thuật Hiện đại',
    desc: 'Trắng tinh gọn · Chuẩn in',
    swatches: ['#FFFFFF', '#0F172A', '#3381E0'],
  },
];

const LANGUAGE_OPTIONS: Array<{ id: CertificateLanguage; label: string }> = [
  { id: 'bilingual', label: 'Song ngữ Anh - Việt' },
  { id: 'vi', label: 'Tiếng Việt' },
  { id: 'en', label: 'English' },
];

export function CefrCertificateModal({
  isOpen,
  initialLevel,
  onClose,
}: CefrCertificateModalProps) {
  const { profile, firebaseUser, lessons, progressMap, vocabMap, quizResults, addToast } = useApp();

  const allMetrics = useMemo(
    () =>
      computeAllCefrCertificateMetrics({
        lessons,
        progressMap,
        vocabMap,
        quizResults,
      }),
    [lessons, progressMap, vocabMap, quizResults]
  );

  const defaultRecipientName = useMemo(
    () => (profile?.fullName || firebaseUser?.displayName || 'Học viên Pilot').trim(),
    [profile?.fullName, firebaseUser?.displayName]
  );

  const [selectedLevel, setSelectedLevel] = useState<LearnerCEFRLevel>(
    () => initialLevel ?? pickDefaultCertificateLevel(allMetrics, profile)
  );
  const [recipientName, setRecipientName] = useState(defaultRecipientName);
  const [theme, setTheme] = useState<CertificateThemeId>('classic_ivory');
  const [language, setLanguage] = useState<CertificateLanguage>('bilingual');
  const [fontsReady, setFontsReady] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'pdf' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync selected level and recipient name when opening modal
  useEffect(() => {
    if (!isOpen) return;
    setSelectedLevel(initialLevel ?? pickDefaultCertificateLevel(allMetrics, profile));
    setRecipientName((prev) => (prev.trim() ? prev : defaultRecipientName));
    setErrorMsg(null);
  }, [isOpen, initialLevel, allMetrics, profile, defaultRecipientName]);

  // Wait for custom web fonts (Lora, Plus Jakarta Sans, IBM Plex Mono) to ensure crisp Canvas preview
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          if (active) setFontsReady(true);
        })
        .catch(() => {
          if (active) setFontsReady(true);
        });
    } else {
      setFontsReady(true);
    }
    return () => {
      active = false;
    };
  }, [isOpen]);

  // Escape key & body scroll lock
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exportingFormat) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, exportingFormat, onClose]);

  const activeMetrics = useMemo(
    () => allMetrics.find((m) => m.levelId === selectedLevel) ?? allMetrics[0],
    [allMetrics, selectedLevel]
  );

  const uid = profile?.uid || firebaseUser?.uid || 'pilot-learner';
  const effectiveName = recipientName.trim() || defaultRecipientName;

  const serialCode = useMemo(
    () =>
      activeMetrics
        ? buildCertificateSerialCode(uid, activeMetrics.levelId, activeMetrics.completedAtDate)
        : '',
    [uid, activeMetrics]
  );

  const completedCount = useMemo(
    () => allMetrics.filter((m) => m.isCompleted).length,
    [allMetrics]
  );

  // Render live high-DPI preview whenever parameters or fonts update
  useEffect(() => {
    if (!isOpen || !activeMetrics || !previewCanvasRef.current) return;
    try {
      renderCefrCertificateToCanvas(previewCanvasRef.current, {
        recipientName: effectiveName,
        uid,
        metrics: activeMetrics,
        theme,
        language,
        issuedDate: activeMetrics.completedAtDate,
      });
    } catch {
      // Keep canvas safe if browser temporarily denies 2D context
    }
  }, [isOpen, activeMetrics, effectiveName, uid, theme, language, fontsReady]);

  if (!isOpen || !activeMetrics) return null;

  const handleDownload = async (format: 'png' | 'pdf') => {
    setErrorMsg(null);
    setExportingFormat(format);
    try {
      const payload = {
        recipientName: effectiveName,
        uid,
        metrics: activeMetrics,
        theme,
        language,
        issuedDate: activeMetrics.completedAtDate,
      };
      if (format === 'png') {
        const res = await downloadCefrCertificatePng(payload);
        addToast(
          'success',
          `Đã tải ảnh chứng chỉ CEFR ${activeMetrics.levelId} (${res.filename}).`
        );
      } else {
        const res = await downloadCefrCertificatePdf(payload);
        addToast(
          'success',
          `Đã tải file PDF chứng chỉ CEFR ${activeMetrics.levelId} (${res.filename}).`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể xuất chứng chỉ lúc này. Vui lòng thử lại.';
      setErrorMsg(msg);
      addToast('error', msg);
    } finally {
      setExportingFormat(null);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cefr-cert-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !exportingFormat) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-6xl max-h-[94vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="cefr-cert-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
              >
                Tạo Chứng chỉ Hoàn thành Khóa học CEFR
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                Đã hoàn thành {completedCount}/5 cấp độ CEFR · Xem trước trực tiếp &amp; tải ảnh PNG HD hoặc PDF A4
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={onClose}
            aria-label="Đóng hộp thoại chứng chỉ"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Studio Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* Left: Live High-DPI Certificate Preview */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Xem trước bản in thực tế ({activeMetrics.levelNameVi})
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  2400 × 1700 px · A4 ngang · ID {serialCode}
                </span>
              </div>

              <div className="rounded-2xl p-3 sm:p-4 bg-slate-100/90 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800">
                <canvas
                  ref={previewCanvasRef}
                  className="w-full h-auto block rounded-xl shadow-lg"
                  aria-label={`Xem trước chứng chỉ CEFR ${activeMetrics.levelId} cho ${effectiveName}`}
                />
              </div>

              {/* Compact Verified Metrics Summary under Preview (Zero-pill) */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                <span>
                  Bài học:{' '}
                  <strong className="font-bold text-slate-900 dark:text-white">
                    {activeMetrics.completedLessons}/{activeMetrics.totalLessons}
                  </strong>{' '}
                  ({activeMetrics.completionPercent}%)
                </span>
                <span>
                  Từ vựng:{' '}
                  <strong className="font-bold text-slate-900 dark:text-white">
                    {activeMetrics.learnedVocab}/{activeMetrics.totalVocab}
                  </strong>
                </span>
                <span>
                  Điểm kiểm tra TB:{' '}
                  <strong className="font-bold text-slate-900 dark:text-white">
                    {activeMetrics.averageQuizScore > 0 ? `${activeMetrics.averageQuizScore}%` : '—'}
                  </strong>
                </span>
                <span>
                  Xếp loại:{' '}
                  <strong className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                    {activeMetrics.honorsVi}
                  </strong>
                </span>
              </div>
            </div>

            {/* Right: Customization Controls & Export Buttons */}
            <div className="lg:col-span-5 space-y-5">
              {/* 1. CEFR Level Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Chọn cấp độ CEFR
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {allMetrics.map((m) => {
                    const isSelected = m.levelId === selectedLevel;
                    return (
                      <button
                        key={m.levelId}
                        type="button"
                        onClick={() => setSelectedLevel(m.levelId)}
                        className={`relative flex flex-col items-center justify-center py-2.5 px-1.5 rounded-xl border text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                          isSelected
                            ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524]'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="text-sm font-extrabold leading-none flex items-center gap-1">
                          {m.levelId}
                          {m.isCompleted && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </span>
                        <span className="text-[11px] font-semibold mt-1 opacity-80 tabular-nums">
                          {m.completionPercent}%
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Completion Status Notice */}
                {activeMetrics.isCompleted ? (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                      <strong className="font-bold">Đủ điều kiện cấp Chứng chỉ Hoàn thành chính thức!</strong>{' '}
                      Bạn đã hoàn tất 100% bài học trình độ CEFR {activeMetrics.levelId} với xếp loại{' '}
                      <strong className="font-bold">{activeMetrics.honorsVi}</strong>.
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="leading-relaxed tabular-nums">
                      Tiến độ CEFR {activeMetrics.levelId} hiện đạt{' '}
                      <strong className="font-bold">
                        {activeMetrics.completedLessons}/{activeMetrics.totalLessons} bài ({activeMetrics.completionPercent}%)
                      </strong>
                      . Bạn vẫn có thể tải <strong className="font-bold">Chứng nhận Tiến độ</strong> ngay bây giờ, hoặc hoàn thành 100% bài học để nhận <strong className="font-bold">Chứng chỉ Hoàn thành chính thức</strong>.
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Recipient Full Name */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="cefr-cert-recipient"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    <User className="w-3.5 h-3.5 text-[#FF6B00]" />
                    Họ và tên in trên chứng chỉ
                  </label>
                  {recipientName.trim() !== defaultRecipientName && (
                    <button
                      type="button"
                      onClick={() => setRecipientName(defaultRecipientName)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#D94E00] dark:text-slate-400 dark:hover:text-[#FF8524] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Mặc định
                    </button>
                  )}
                </div>
                <input
                  id="cefr-cert-recipient"
                  type="text"
                  maxLength={80}
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Nhập họ và tên đầy đủ của bạn..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                />
              </div>

              {/* 3. Visual Theme Selector */}
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Palette className="w-3.5 h-3.5 text-[#FF6B00]" />
                  Phong cách thiết kế chứng chỉ
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((opt) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTheme(opt.id)}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                          active
                            ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-1.5">
                          {opt.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-full border border-slate-300/80 dark:border-slate-600/80 shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                          {opt.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Language Selector */}
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Globe className="w-3.5 h-3.5 text-[#FF6B00]" />
                  Ngôn ngữ trên chứng chỉ
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const active = language === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLanguage(opt.id)}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                          active
                            ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524]'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              {/* 5. Export Actions */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={exportingFormat !== null}
                    onClick={() => void handleDownload('png')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-xs sm:text-sm font-bold transition-colors shadow-sm disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {exportingFormat === 'png' ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <ImageDown className="w-4 h-4 shrink-0" />
                    )}
                    <span>{exportingFormat === 'png' ? 'Đang tạo PNG...' : 'Tải ảnh PNG (HD)'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={exportingFormat !== null}
                    onClick={() => void handleDownload('pdf')}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-bold transition-colors shadow-sm disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {exportingFormat === 'pdf' ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <FileDown className="w-4 h-4 shrink-0" />
                    )}
                    <span>{exportingFormat === 'pdf' ? 'Đang tạo PDF...' : 'Tải file PDF (A4)'}</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                  Bản PNG chuẩn HD (2400×1700) tối ưu chia sẻ mạng xã hội · Bản PDF khổ A4 ngang chuẩn in khung treo.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
