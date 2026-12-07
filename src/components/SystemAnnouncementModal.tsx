import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFirestoreQuotaError } from '../firebase';
import { subscribeActiveSystemAnnouncements } from '../services/announcementService';
import type {
  AppRoute,
  SystemAnnouncementDoc,
  SystemAnnouncementPriority,
} from '../types';
import { forceAppUpdateAndReload } from '../utils/appReload';
import { formatTimestampVi } from '../utils/helpers';

const SESSION_SEEN_KEY_PREFIX = 'pilot_sys_ann_session_seen_v1_';
const LOCAL_SEEN_KEY_PREFIX = 'pilot_sys_ann_once_seen_v1_';

function buildAnnouncementRevisionKey(ann: SystemAnnouncementDoc): string {
  return `${ann.announcementId}_${ann.updatedAtMs || ann.createdAtMs || 0}`;
}

function readSeenSet(storage: Storage | undefined, key: string): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

function writeSeenSet(storage: Storage | undefined, key: string, set: Set<string>): void {
  if (!storage) return;
  try {
    const trimmed = Array.from(set).slice(-60);
    storage.setItem(key, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

const PRIORITY_STYLE: Record<
  SystemAnnouncementPriority,
  {
    badgeLabel: string;
    accentBarClass: string;
    iconBoxClass: string;
    badgeTextClass: string;
    surfaceTintClass: string;
  }
> = {
  info: {
    badgeLabel: 'Thông báo hệ thống',
    accentBarClass: 'bg-gradient-to-r from-sky-500 via-cyan-400 to-blue-500',
    iconBoxClass:
      'bg-sky-500/15 border-sky-400/50 text-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.22)]',
    badgeTextClass: 'text-sky-400',
    surfaceTintClass: 'border-sky-500/25 bg-sky-500/10',
  },
  important: {
    badgeLabel: 'Thông báo quan trọng',
    accentBarClass: 'bg-gradient-to-r from-[#FF6B00] via-amber-400 to-[#FF8524]',
    iconBoxClass:
      'bg-gradient-to-br from-[#FF6B00] to-amber-500 border-amber-300/60 text-white shadow-[0_0_24px_rgba(255,107,0,0.3)]',
    badgeTextClass: 'text-[#FF8524]',
    surfaceTintClass: 'border-amber-500/30 bg-[#FF6B00]/10',
  },
  event: {
    badgeLabel: 'Sự kiện & Cập nhật mới',
    accentBarClass: 'bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400',
    iconBoxClass:
      'bg-emerald-500/15 border-emerald-400/50 text-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.24)]',
    badgeTextClass: 'text-emerald-400',
    surfaceTintClass: 'border-emerald-500/25 bg-emerald-500/10',
  },
};

export interface SystemAnnouncementPopupCardProps {
  announcements: SystemAnnouncementDoc[];
  currentIndex: number;
  onIndexChange: (nextIndex: number) => void;
  onAcknowledgeAll: () => void;
  onNavigateRoute?: (route: AppRoute) => void;
  onBeforeReload?: () => void;
  isPreview?: boolean;
}

/**
 * Reusable presentation dialog shared between live learner login popups and Admin preview.
 */
export function SystemAnnouncementPopupDialog({
  announcements,
  currentIndex,
  onIndexChange,
  onAcknowledgeAll,
  onNavigateRoute,
  onBeforeReload,
  isPreview = false,
}: SystemAnnouncementPopupCardProps) {
  const [reloading, setReloading] = useState(false);

  if (typeof document === 'undefined' || announcements.length === 0) return null;

  const safeIdx = Math.min(Math.max(0, currentIndex), announcements.length - 1);
  const current = announcements[safeIdx];
  const style = PRIORITY_STYLE[current.priority] || PRIORITY_STYLE.info;
  const hasMultiple = announcements.length > 1;
  const hasCta = Boolean(current.targetRoute && current.targetRoute.trim().length > 0);
  const ctaText = current.ctaLabel.trim() || 'Đi tới mục này';

  const handleCloseClick = () => {
    onAcknowledgeAll();
  };

  const handleCtaClick = () => {
    const target = current.targetRoute as AppRoute;
    onAcknowledgeAll();
    if (target && onNavigateRoute) {
      onNavigateRoute(target);
    }
  };

  const handlePrimaryButton = () => {
    if (hasMultiple && safeIdx < announcements.length - 1) {
      onIndexChange(safeIdx + 1);
      return;
    }
    onAcknowledgeAll();
  };

  const handleReloadForUpdate = async () => {
    if (reloading) return;
    setReloading(true);
    try {
      if (onBeforeReload) {
        onBeforeReload();
      }
      await forceAppUpdateAndReload();
    } finally {
      setReloading(false);
    }
  };

  return createPortal(
    <motion.div
      key="system-announcement-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
      onClick={handleCloseClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="system-announcement-modal-title"
    >
      <motion.div
        key={`system-announcement-card-${current.announcementId}`}
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700/80 bg-gradient-to-b from-slate-900 via-[#0C182B] to-slate-950 shadow-[0_24px_64px_rgba(0,0,0,0.68)] overflow-hidden"
      >
        <div className={`h-1.5 w-full shrink-0 ${style.accentBarClass}`} />

        <button
          type="button"
          onClick={handleCloseClick}
          aria-label="Đóng thông báo hệ thống"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 flex flex-col gap-5 min-h-0 flex-1">
          {/* Header */}
          <div className="flex items-start gap-3.5 pr-7 shrink-0">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${style.iconBoxClass}`}
            >
              {current.priority === 'important' ? (
                <BellRing className="w-6 h-6" />
              ) : current.priority === 'event' ? (
                <Sparkles className="w-6 h-6" />
              ) : (
                <Megaphone className="w-6 h-6" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider ${style.badgeTextClass}`}
                >
                  <span>{style.badgeLabel}</span>
                </span>
                {isPreview && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300">
                    Chế độ xem thử
                  </span>
                )}
                {hasMultiple && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-800/90 border border-slate-700 text-[11px] font-bold text-slate-300 tabular-nums">
                    {safeIdx + 1} / {announcements.length}
                  </span>
                )}
              </div>

              <h2
                id="system-announcement-modal-title"
                className="text-lg sm:text-xl font-extrabold text-white leading-snug tracking-tight break-words"
              >
                {current.title}
              </h2>
            </div>
          </div>

          {/* Content Body */}
          <div
            className={`rounded-xl border p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto ${style.surfaceTintClass}`}
          >
            <p className="text-sm sm:text-[15px] text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
              {current.content}
            </p>
          </div>

          {/* Metadata & pagination controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-300">
                Từ: {current.createdByName || 'Ban quản trị'}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {formatTimestampVi(current.createdAt || new Date(current.createdAtMs))}
              </span>
            </div>

            {hasMultiple && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => onIndexChange(Math.max(0, safeIdx - 1))}
                  className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  aria-label="Thông báo trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={safeIdx >= announcements.length - 1}
                  onClick={() => onIndexChange(Math.min(announcements.length - 1, safeIdx + 1))}
                  className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  aria-label="Thông báo tiếp theo"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={reloading}
              onClick={() => void handleReloadForUpdate()}
              title="Làm mới bộ nhớ đệm và tải lại để cập nhật phiên bản mới nhất"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RotateCw className={`w-4 h-4 shrink-0 ${reloading ? 'animate-spin' : ''}`} />
              <span>{reloading ? 'Đang tải lại...' : 'Reload cập nhật bản mới'}</span>
            </button>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              {hasCta && (
                <button
                  type="button"
                  onClick={handleCtaClick}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/80 text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{ctaText}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={handlePrimaryButton}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:from-[#FF7E1F] hover:to-amber-400 text-white text-sm font-extrabold shadow-[0_10px_24px_rgba(255,107,0,0.3)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {hasMultiple && safeIdx < announcements.length - 1
                    ? `Xem tiếp (${safeIdx + 2}/${announcements.length})`
                    : 'Đã hiểu'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

interface SystemAnnouncementModalProps {
  onNavigate: (route: AppRoute) => void;
}

/**
 * Automatically subscribes to active Admin broadcast announcements and displays
 * unseen announcements immediately when an authenticated user logs in.
 */
export function SystemAnnouncementModal({ onNavigate }: SystemAnnouncementModalProps) {
  const { firebaseUser, authReady, profile, hangarState, hangarHydrated } = useApp();

  const [activeAnnouncements, setActiveAnnouncements] = useState<SystemAnnouncementDoc[]>([]);
  const [seenTick, setSeenTick] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);

  const uid = firebaseUser?.uid || '';
  const isVerified = Boolean(firebaseUser?.emailVerified);
  const lastSignInTime = firebaseUser?.metadata?.lastSignInTime || 'session';
  const sessionStorageKey = `${SESSION_SEEN_KEY_PREFIX}${uid}_${lastSignInTime}`;
  const localStorageKey = `${LOCAL_SEEN_KEY_PREFIX}${uid}`;

  // Subscribe cleanly once verified user is logged in
  useEffect(() => {
    if (!authReady || !uid || !isVerified || !profile) {
      setActiveAnnouncements([]);
      return;
    }

    const unsubscribe = subscribeActiveSystemAnnouncements(
      (items) => {
        setActiveAnnouncements(items);
      },
      (err) => {
        if (!isFirestoreQuotaError(err)) {
          console.warn('Unable to load system announcements:', err);
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [authReady, uid, isVerified, profile]);

  const pendingAnnouncements = useMemo(() => {
    if (!uid || !isVerified || !profile || !hangarHydrated) return [];
    // Wait until mandatory first-time Pilot Gender selection is finished so popups never clash
    if (hangarState.pilotGender === null) return [];

    const sessionSeen =
      typeof window !== 'undefined'
        ? readSeenSet(window.sessionStorage, sessionStorageKey)
        : new Set<string>();
    const localSeen =
      typeof window !== 'undefined'
        ? readSeenSet(window.localStorage, localStorageKey)
        : new Set<string>();

    return activeAnnouncements.filter((ann) => {
      const revKey = buildAnnouncementRevisionKey(ann);
      if (ann.displayMode === 'once') {
        return !localSeen.has(revKey);
      }
      return !sessionSeen.has(revKey);
    });
    // seenTick forces re-evaluation immediately after acknowledging
  }, [
    activeAnnouncements,
    uid,
    isVerified,
    profile,
    hangarHydrated,
    hangarState.pilotGender,
    sessionStorageKey,
    localStorageKey,
    seenTick,
  ]);

  useEffect(() => {
    if (currentIndex >= pendingAnnouncements.length) {
      setCurrentIndex(0);
    }
  }, [pendingAnnouncements.length, currentIndex]);

  const handleAcknowledgeAll = () => {
    if (!uid || typeof window === 'undefined') return;
    const sessionSeen = readSeenSet(window.sessionStorage, sessionStorageKey);
    const localSeen = readSeenSet(window.localStorage, localStorageKey);

    for (const ann of pendingAnnouncements) {
      const revKey = buildAnnouncementRevisionKey(ann);
      if (ann.displayMode === 'once') {
        localSeen.add(revKey);
      } else {
        sessionSeen.add(revKey);
      }
    }

    writeSeenSet(window.sessionStorage, sessionStorageKey, sessionSeen);
    writeSeenSet(window.localStorage, localStorageKey, localSeen);
    setCurrentIndex(0);
    setSeenTick((t) => t + 1);
  };

  // Allow Esc key to acknowledge & close
  useEffect(() => {
    if (pendingAnnouncements.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleAcknowledgeAll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <AnimatePresence>
      {pendingAnnouncements.length > 0 && (
        <SystemAnnouncementPopupDialog
          announcements={pendingAnnouncements}
          currentIndex={currentIndex}
          onIndexChange={setCurrentIndex}
          onAcknowledgeAll={handleAcknowledgeAll}
          onBeforeReload={handleAcknowledgeAll}
          onNavigateRoute={onNavigate}
        />
      )}
    </AnimatePresence>
  );
}
