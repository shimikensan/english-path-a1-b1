import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, CheckCircle2, Sparkles, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_EQUIPPED_GEAR,
  PILOT_GENDER_CHANGE_COST_GEMS,
  PILOT_GENDER_META,
  type EquippedPilotGear,
  type PilotGender,
} from '../../data/pilotGearCatalog';
import { playCorrectChime, playTileClick } from '../../utils/gameSfx';
import { Pilot3DCanvas } from './Pilot3DCanvas';

const GENDER_OPTIONS: PilotGender[] = ['male', 'female'];

function PilotGenderIcon({ gender, active }: { gender: PilotGender; active: boolean }) {
  if (gender === 'female') {
    return (
      <svg
        viewBox="0 0 36 36"
        className="w-8 h-8 shrink-0"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="18"
          cy="18"
          r="17"
          className={
            active
              ? 'fill-pink-500/20 stroke-pink-400'
              : 'fill-slate-800 stroke-slate-600'
          }
          strokeWidth="1.5"
        />
        <circle cx="18" cy="14" r="5.5" stroke={active ? '#F472B6' : '#94A3B8'} strokeWidth="2.2" />
        <path
          d="M18 19.5V28M14.2 24.2H21.8"
          stroke={active ? '#F472B6' : '#94A3B8'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 36 36"
      className="w-8 h-8 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="18"
        cy="18"
        r="17"
        className={
          active
            ? 'fill-sky-500/20 stroke-sky-400'
            : 'fill-slate-800 stroke-slate-600'
        }
        strokeWidth="1.5"
      />
      <circle cx="15.5" cy="20" r="5.5" stroke={active ? '#38BDF8' : '#94A3B8'} strokeWidth="2.2" />
      <path
        d="M19.5 16L25.5 10M21 10H25.5V14.5"
        stroke={active ? '#38BDF8' : '#94A3B8'}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Mandatory blocking modal displayed on a learner's next visit until they select
 * either Phi Công Nam or Phi Công Nữ for their 3D Pilot avatar.
 */
export function PilotGenderSelectModal() {
  const { firebaseUser, profile, hangarState, hangarHydrated, selectPilotGender } = useApp();
  const prefersReducedMotion = useReducedMotion();
  const [selectedGender, setSelectedGender] = useState<PilotGender>('male');
  const [celebrateTrigger, setCelebrateTrigger] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isOpen = Boolean(
    firebaseUser?.emailVerified &&
      profile &&
      hangarHydrated &&
      hangarState.pilotGender === null
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const previewEquipped = useMemo<EquippedPilotGear>(
    () => ({
      ...DEFAULT_EQUIPPED_GEAR,
      ...hangarState.equipped,
      gender: selectedGender,
      aircraft: 'aircraft_none',
    }),
    [hangarState.equipped, selectedGender]
  );

  if (!isOpen || typeof document === 'undefined') return null;

  const activeMeta = PILOT_GENDER_META[selectedGender];
  const isFemaleSelected = selectedGender === 'female';

  const handleSwitchGender = (gender: PilotGender) => {
    if (submitting) return;
    playTileClick();
    setErrorMessage(null);
    setSelectedGender(gender);
    setCelebrateTrigger((c) => c + 1);
  };

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const saved = await selectPilotGender(selectedGender);
      if (saved) {
        playCorrectChime();
      } else {
        setErrorMessage('Không thể lưu giới tính phi công lên hệ thống lúc này. Vui lòng thử nhấn xác nhận lại.');
      }
    } catch {
      setErrorMessage('Đã xảy ra lỗi khi lưu giới tính phi công. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const modalContent = (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="fixed inset-0 z-[98] flex items-center justify-center bg-slate-950/85 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-gender-select-title"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-4xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0B1628] text-white shadow-2xl overflow-hidden"
      >
        {/* Top Header Banner */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-gradient-to-r from-[#07111F] via-[#0F213C] to-[#0B1628]">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF8524]">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Cập nhật Phi Công 3D</span>
          </div>
          <h2
            id="pilot-gender-select-title"
            className="text-base sm:text-2xl font-extrabold tracking-tight text-white mt-0.5 sm:mt-1"
          >
            Chọn nhân vật Phi Công 3D đồng hành cùng bạn
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
            Hãy chọn kỹ <strong className="text-sky-300">Phi Công Nam</strong> hoặc{' '}
            <strong className="text-pink-300">Phi Công Nữ</strong> để tiếp tục. Mỗi tài khoản chỉ được chọn miễn phí{' '}
            <strong className="text-white">1 lần duy nhất</strong> — nếu muốn đổi giới tính về sau sẽ tốn{' '}
            <strong className="text-amber-300">
              {PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc
            </strong>
            .
          </p>
        </div>

        {/* Body: Live 3D Preview + Selection Controls */}
        <div className="min-h-0 flex-1 flex flex-col lg:grid lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Left: Live 3D Preview Canvas */}
          <div className="lg:col-span-6 p-3.5 sm:p-5 bg-[#060E1B] flex flex-col gap-2 shrink-0 lg:shrink lg:min-h-0">
            <motion.div
              animate={{
                borderColor: isFemaleSelected
                  ? 'rgba(244, 114, 182, 0.45)'
                  : 'rgba(56, 189, 248, 0.45)',
                boxShadow: isFemaleSelected
                  ? '0 0 28px -10px rgba(244, 114, 182, 0.35)'
                  : '0 0 28px -10px rgba(56, 189, 248, 0.35)',
              }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="relative lg:flex-1 flex flex-col rounded-xl border overflow-hidden lg:min-h-0"
            >
              <AnimatePresence mode="wait">
                {!prefersReducedMotion && (
                  <motion.div
                    key={selectedGender}
                    initial={{ opacity: 0.45, scale: 0.96 }}
                    animate={{ opacity: 0, scale: 1.04 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-10 rounded-xl ${
                      isFemaleSelected
                        ? 'bg-radial from-pink-400/20 via-transparent to-transparent'
                        : 'bg-radial from-sky-400/20 via-transparent to-transparent'
                    }`}
                  />
                )}
              </AnimatePresence>
              <Pilot3DCanvas
                equipped={previewEquipped}
                celebrateTrigger={celebrateTrigger}
                requestedPreset="full"
                previewBadgeText={`Xem trước 3D · ${activeMeta.labelVi}`}
                className="h-[270px] min-h-[270px] sm:h-[300px] sm:min-h-[300px] lg:h-full lg:min-h-[320px] w-full shrink-0 lg:shrink lg:flex-1"
              />
            </motion.div>
            <div className="shrink-0 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Kéo xoay 360° để quan sát nhân vật từ mọi góc độ</span>
              <motion.button
                type="button"
                whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                onClick={() => setCelebrateTrigger((c) => c + 1)}
                className="font-semibold text-[#FF8524] hover:text-[#FFA454] transition-colors cursor-pointer whitespace-nowrap"
              >
                Vẫy chào
              </motion.button>
            </div>
          </div>

          {/* Right: Choice Cards (scrollable on small-height desktops) */}
          <div className="lg:col-span-6 p-4 sm:p-5 shrink-0 lg:shrink lg:overflow-y-auto flex flex-col gap-3.5 lg:min-h-0">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Chọn 1 loại phi công (Bắt buộc)
            </div>

            <div className="grid grid-cols-1 gap-3">
              {GENDER_OPTIONS.map((gender) => {
                const meta = PILOT_GENDER_META[gender];
                const isActive = selectedGender === gender;
                const isFemale = gender === 'female';
                return (
                  <motion.button
                    key={gender}
                    type="button"
                    whileHover={
                      prefersReducedMotion || submitting ? undefined : { y: -2, scale: 1.008 }
                    }
                    whileTap={prefersReducedMotion || submitting ? undefined : { scale: 0.985 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    onClick={() => handleSwitchGender(gender)}
                    aria-pressed={isActive}
                    className={`relative w-full text-left rounded-xl border p-3.5 sm:p-4 transition-colors cursor-pointer ${
                      isActive
                        ? isFemale
                          ? 'border-pink-400/90 bg-pink-500/12'
                          : 'border-sky-400/90 bg-sky-500/12'
                        : 'border-slate-700/80 bg-slate-900/70 hover:border-slate-500 hover:bg-slate-800/70'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="pilot-gender-active-ring"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.1 }
                            : { type: 'spring', stiffness: 380, damping: 30 }
                        }
                        aria-hidden="true"
                        className={`pointer-events-none absolute -inset-px rounded-xl ring-2 ${
                          isFemale
                            ? 'ring-pink-400/45 shadow-[0_0_24px_-6px_rgba(244,114,182,0.45)]'
                            : 'ring-sky-400/45 shadow-[0_0_24px_-6px_rgba(56,189,248,0.45)]'
                        }`}
                      />
                    )}
                    <div className="relative z-10 flex items-start gap-3">
                      <motion.div
                        animate={
                          prefersReducedMotion
                            ? undefined
                            : { scale: isActive ? 1.08 : 1, rotate: isActive ? 0 : -4 }
                        }
                        transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                      >
                        <PilotGenderIcon gender={gender} active={isActive} />
                      </motion.div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-extrabold text-white">
                            {meta.labelVi}
                          </span>
                          <AnimatePresence mode="wait" initial={false}>
                            {isActive ? (
                              <motion.span
                                key="active"
                                initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.85, x: 4 }}
                                animate={{ opacity: 1, scale: 1, x: 0 }}
                                exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.85 }}
                                transition={{ duration: 0.18, ease: 'easeOut' }}
                                className={`inline-flex items-center gap-1 text-xs font-bold ${
                                  isFemale ? 'text-pink-300' : 'text-sky-300'
                                }`}
                              >
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                Đang chọn
                              </motion.span>
                            ) : (
                              <motion.span
                                key="inactive"
                                initial={prefersReducedMotion ? false : { opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                                transition={{ duration: 0.15 }}
                                className="text-xs font-medium text-slate-400"
                              >
                                Nhấn để xem 3D
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-400 mt-0.5">
                          {meta.callsignEn}
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {meta.taglineVi}
                        </p>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed">
              Lưu ý: Lần chọn đầu tiên hoàn toàn miễn phí. Sau khi xác nhận, nếu muốn đổi sang giới tính khác trong Hangar Phi công 3D sẽ cần{' '}
              <strong className="text-amber-300">
                {PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc
              </strong>
              . Toàn bộ trang bị & máy bay 3D đều tương thích cả hai nhân vật.
            </div>
          </div>
        </div>

        {/* Pinned Bottom Footer CTA: Always visible and clickable on every viewport height */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-800 bg-[#081222] space-y-2">
          <AnimatePresence>
            {errorMessage && (
              <motion.div
                key="gender-error"
                role="alert"
                initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200"
              >
                {errorMessage}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-slate-300 hidden sm:flex items-center gap-1.5">
              <span>Đang chọn:</span>
              <AnimatePresence mode="wait" initial={false}>
                <motion.strong
                  key={selectedGender}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className={isFemaleSelected ? 'text-pink-300' : 'text-sky-300'}
                >
                  {activeMeta.labelVi}
                </motion.strong>
              </AnimatePresence>
              <span>· Miễn phí lần đầu</span>
            </div>
            <motion.button
              type="button"
              disabled={submitting}
              whileHover={prefersReducedMotion || submitting ? undefined : { scale: 1.015 }}
              whileTap={prefersReducedMotion || submitting ? undefined : { scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 450, damping: 26 }}
              onClick={() => void handleConfirm()}
              className={`w-full sm:w-auto sm:min-w-[290px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-extrabold text-sm text-white transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                isFemaleSelected
                  ? 'bg-gradient-to-r from-pink-500 to-[#FF6B00] hover:from-pink-400 hover:to-[#FF7E1F]'
                  : 'bg-gradient-to-r from-sky-500 to-[#FF6B00] hover:from-sky-400 hover:to-[#FF7E1F]'
              }`}
            >
              {submitting ? (
                <>
                  <UserCheck className="w-4 h-4 animate-pulse shrink-0" />
                  <span>Đang lưu lựa chọn...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Xác nhận chọn {activeMeta.labelVi} (Miễn phí lần đầu)</span>
                </>
              )}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );

  return createPortal(modalContent, document.body);
}
