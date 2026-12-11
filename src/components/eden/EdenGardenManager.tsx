import React, { useMemo, useState } from 'react';
import { Check, Clock, Flower2, Heart, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getEdenEntryQuotaState } from '../../data/edenGardenCatalog';
import {
  formatEdenGardenError,
  openEdenGardenSession,
  respondEdenGardenInvite,
} from '../../services/edenGardenService';
import type { EdenGardenDoc } from '../../types';
import { playLevelFanfare, playTileClick } from '../../utils/gameSfx';

interface EdenGardenManagerProps {
  onOpenEdenRoute: () => void;
  isOnEdenRoute?: boolean;
}

export const EdenGardenManager: React.FC<EdenGardenManagerProps> = ({
  onOpenEdenRoute,
  isOnEdenRoute = false,
}) => {
  const { profile, firebaseUser, leaderboard, myEdenGardens, addToast } = useApp();
  const uid = firebaseUser?.uid || profile?.uid || '';

  const [busyId, setBusyId] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  const liveNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    leaderboard.forEach((e) => {
      if (e.uid && e.displayName?.trim()) {
        map.set(e.uid, e.displayName.trim());
      }
    });
    if (profile?.uid && profile.fullName?.trim()) {
      map.set(profile.uid, profile.fullName.trim());
    }
    return map;
  }, [leaderboard, profile?.uid, profile?.fullName]);

  const floatingInvite: EdenGardenDoc | null = useMemo(() => {
    if (!uid || isOnEdenRoute) return null;
    const now = Date.now();
    const raw =
      myEdenGardens.find(
        (g) =>
          !dismissedIds.has(g.sessionId) &&
          ((g.partnerUid === uid && g.status === 'pending') ||
            ((g.partnerUid === uid || g.hostUid === uid) &&
              g.status === 'active' &&
              (!g.endsAtMs || g.endsAtMs > now)))
      ) || null;
    if (!raw) return null;
    return {
      ...raw,
      hostName: liveNameByUid.get(raw.hostUid) || raw.hostName,
      partnerName: liveNameByUid.get(raw.partnerUid) || raw.partnerName,
    };
  }, [myEdenGardens, uid, dismissedIds, isOnEdenRoute, liveNameByUid]);

  const quotaState = useMemo(
    () => getEdenEntryQuotaState(myEdenGardens, Date.now()),
    [myEdenGardens]
  );

  if (!floatingInvite) return null;

  const isAlreadyActive = floatingInvite.status === 'active';
  const otherName =
    floatingInvite.hostUid === uid ? floatingInvite.partnerName : floatingInvite.hostName;

  const handleEnterActive = () => {
    playLevelFanfare();
    openEdenGardenSession(floatingInvite.sessionId);
    onOpenEdenRoute();
  };

  const handleRespond = async (decision: 'active' | 'declined') => {
    if (!uid || busyId) return;
    if (decision === 'active' && !quotaState.canStartNewVisit) {
      addToast(
        'info',
        quotaState.blockMessageVi ||
          'Bạn đã đạt giới hạn 2 lần/ngày hoặc chưa đủ 5 giờ kể từ lần vào trước.'
      );
      return;
    }
    setBusyId(floatingInvite.sessionId);
    try {
      await respondEdenGardenInvite({
        sessionId: floatingInvite.sessionId,
        partnerUid: uid,
        decision,
      });
      if (decision === 'active') {
        playLevelFanfare();
        addToast('success', `Đã bước vào Vườn địa đàng cùng ${floatingInvite.hostName}!`);
        openEdenGardenSession(floatingInvite.sessionId);
        onOpenEdenRoute();
      } else {
        playTileClick();
        addToast('info', 'Đã từ chối lời mời Vườn địa đàng.');
      }
    } catch (err) {
      addToast('error', formatEdenGardenError(err, 'Không thể phản hồi lời mời Vườn địa đàng.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-50 w-[min(92vw,390px)] rounded-2xl border border-rose-400/60 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
      <div className="px-4 py-3 bg-gradient-to-r from-rose-500/15 via-amber-500/12 to-sky-500/15 border-b border-rose-200/70 dark:border-rose-800/50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shrink-0">
            <Flower2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
              <span>{isAlreadyActive ? 'Vườn địa đàng đang mở' : 'Lời mời Vườn địa đàng 3D'}</span>
            </div>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
              {isAlreadyActive
                ? `${otherName} đã sẵn sàng trong vườn!`
                : `${floatingInvite.hostName} mời bạn dạo vườn!`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setDismissedIds((prev) => new Set(prev).add(floatingInvite.sessionId))
          }
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          aria-label="Ẩn thông báo"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/20">
            {floatingInvite.relationshipType === 'married'
              ? '❤️ Vợ / Chồng'
              : '💍 Đính hôn'}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
            <Clock className="w-3 h-3" />
            Tối đa 30 phút
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
            <Sparkles className="w-3 h-3" />
            +50 Ngọc/hoa & quả
          </span>
        </div>

        {!isAlreadyActive && !quotaState.canStartNewVisit && quotaState.blockMessageVi && (
          <div className="rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
            {quotaState.blockMessageVi}
          </div>
        )}

        {isAlreadyActive ? (
          <button
            type="button"
            onClick={handleEnterActive}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-extrabold cursor-pointer"
          >
            <Flower2 className="w-3.5 h-3.5" />
            <span>Vào Vườn 3D cùng {otherName}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyId === floatingInvite.sessionId || !quotaState.canStartNewVisit}
              onClick={() => void handleRespond('active')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Chấp nhận & Vào vườn</span>
            </button>
            <button
              type="button"
              disabled={busyId === floatingInvite.sessionId}
              onClick={() => void handleRespond('declined')}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              Từ chối
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

