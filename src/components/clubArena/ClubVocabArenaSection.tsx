import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Eye,
  Gem,
  Plane,
  Play,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ClubVocabDuelDoc, ClubVocabDuelLevel } from '../../types';
import {
  acceptClubVocabDuel,
  cancelClubVocabDuel,
  CLUB_DUEL_DURATION_OPTIONS,
  CLUB_DUEL_LEVEL_OPTIONS,
  CLUB_DUEL_STAKE_OPTIONS,
  CLUB_DUEL_TARGET_OPTIONS,
  createClubVocabDuel,
  declineClubVocabDuel,
  subscribeClubVocabDuels,
} from '../../services/clubVocabDuelService';
import { playCorrectChime, playTileClick } from '../../utils/gameSfx';
import { ClubVocabDuelModal } from './ClubVocabDuelModal';

export interface ClubArenaMemberOption {
  uid: string;
  displayName: string;
  currentLevel: string;
  gemsCount: number;
  isOnline: boolean;
  isMe: boolean;
}

interface ClubVocabArenaSectionProps {
  clubId: string;
  clubName: string;
  myUid: string;
  myDisplayName: string;
  myAvailableGems: number;
  members: ClubArenaMemberOption[];
  requestedOpponentUid?: string | null;
  onClearRequestedOpponent?: () => void;
}

export const ClubVocabArenaSection: React.FC<ClubVocabArenaSectionProps> = ({
  clubId,
  clubName,
  myUid,
  myDisplayName,
  myAvailableGems,
  members,
  requestedOpponentUid,
  onClearRequestedOpponent,
}) => {
  const { addToast, leaderboard, profile } = useApp();

  const [rawDuels, setRawDuels] = useState<ClubVocabDuelDoc[]>([]);
  const [activeDuelId, setActiveDuelId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  // Composer form state
  const [selectedOpponentUid, setSelectedOpponentUid] = useState<string>('');
  const [stakeGems, setStakeGems] = useState<number>(100);
  const [levelId, setLevelId] = useState<ClubVocabDuelLevel>('B1');
  const [targetCorrect, setTargetCorrect] = useState<number>(10);
  const [durationSeconds, setDurationSeconds] = useState<number>(90);
  const [submitting, setSubmitting] = useState(false);
  const [busyDuelId, setBusyDuelId] = useState<string | null>(null);

  const prevIncomingIdsRef = useRef<Set<string>>(new Set());
  const prevOutgoingPendingIdsRef = useRef<Set<string>>(new Set());

  const otherMembers = useMemo(
    () =>
      members
        .filter((m) => !m.isMe)
        .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || b.gemsCount - a.gemsCount),
    [members]
  );

  // Map every UID to its latest live displayName so renamed players sync across recent results & active races
  const liveNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of leaderboard) {
      if (entry.uid && entry.displayName?.trim()) {
        map.set(entry.uid, entry.displayName.trim());
      }
    }
    for (const m of members) {
      if (m.uid && m.displayName?.trim()) {
        map.set(m.uid, m.displayName.trim());
      }
    }
    const liveMyName = profile?.fullName?.trim() || myDisplayName.trim();
    if (myUid && liveMyName) {
      map.set(myUid, liveMyName);
    }
    return map;
  }, [leaderboard, members, myUid, myDisplayName, profile?.fullName]);

  const duels = useMemo(
    () =>
      rawDuels.map((d) => {
        const liveChallenger = liveNameByUid.get(d.challengerUid);
        const liveOpponent = liveNameByUid.get(d.opponentUid);
        if (
          (!liveChallenger || liveChallenger === d.challengerName) &&
          (!liveOpponent || liveOpponent === d.opponentName)
        ) {
          return d;
        }
        return {
          ...d,
          challengerName: liveChallenger || d.challengerName,
          opponentName: liveOpponent || d.opponentName,
        };
      }),
    [rawDuels, liveNameByUid]
  );

  // Real-time subscription to this club's vocab duels
  useEffect(() => {
    if (!clubId) {
      setRawDuels([]);
      return;
    }
    const unsub = subscribeClubVocabDuels(
      clubId,
      (list) => setRawDuels(list),
      () => {
        // Ignore transient permission errors during club switch
      }
    );
    return () => unsub();
  }, [clubId]);

  // Open composer pre-targeted when user clicks "Đua 3D" on a club member row
  useEffect(() => {
    if (!requestedOpponentUid) return;
    setSelectedOpponentUid(requestedOpponentUid);
    setComposerOpen(true);
    onClearRequestedOpponent?.();
  }, [requestedOpponentUid, onClearRequestedOpponent]);

  // Default opponent selection when composer opens
  useEffect(() => {
    if (composerOpen && !selectedOpponentUid && otherMembers.length > 0) {
      setSelectedOpponentUid(otherMembers[0].uid);
    }
  }, [composerOpen, selectedOpponentUid, otherMembers]);

  // Alert sound on new incoming challenge + auto-open modal when challenger's pending invite becomes active
  useEffect(() => {
    const incomingNow = duels.filter(
      (d) => d.status === 'pending' && d.opponentUid === myUid
    );
    for (const inv of incomingNow) {
      if (!prevIncomingIdsRef.current.has(inv.duelId)) {
        playCorrectChime();
      }
    }
    prevIncomingIdsRef.current = new Set(incomingNow.map((d) => d.duelId));

    // Check if an outgoing pending invite was just accepted
    for (const d of duels) {
      if (
        d.status === 'active' &&
        d.challengerUid === myUid &&
        prevOutgoingPendingIdsRef.current.has(d.duelId)
      ) {
        setActiveDuelId(d.duelId);
      }
    }
    prevOutgoingPendingIdsRef.current = new Set(
      duels
        .filter((d) => d.status === 'pending' && d.challengerUid === myUid)
        .map((d) => d.duelId)
    );
  }, [duels, myUid]);

  const incomingInvites = useMemo(
    () => duels.filter((d) => d.status === 'pending' && d.opponentUid === myUid),
    [duels, myUid]
  );

  const outgoingInvites = useMemo(
    () => duels.filter((d) => d.status === 'pending' && d.challengerUid === myUid),
    [duels, myUid]
  );

  const liveDuels = useMemo(
    () => duels.filter((d) => d.status === 'active'),
    [duels]
  );

  const recentFinished = useMemo(
    () => duels.filter((d) => d.status === 'finished').slice(0, 4),
    [duels]
  );

  const activeDuel = useMemo(
    () => (activeDuelId ? duels.find((d) => d.duelId === activeDuelId) ?? null : null),
    [duels, activeDuelId]
  );

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    const opponent = otherMembers.find((m) => m.uid === selectedOpponentUid);
    if (!opponent) {
      addToast('error', 'Hãy chọn một thành viên trong Club để gạ đấu.');
      return;
    }
    if (myAvailableGems < stakeGems) {
      addToast(
        'error',
        `Bạn cần ít nhất ${stakeGems.toLocaleString('vi-VN')} Ngọc để đặt cược mức này.`
      );
      return;
    }

    setSubmitting(true);
    try {
      playTileClick();
      const created = await createClubVocabDuel({
        clubId,
        clubName,
        challengerUid: myUid,
        challengerName: myDisplayName,
        opponentUid: opponent.uid,
        opponentName: opponent.displayName,
        stakeGems,
        levelId,
        targetCorrect,
        durationSeconds,
      });
      setComposerOpen(false);
      setActiveDuelId(created.duelId);
      addToast(
        'success',
        `Đã gửi lời gạ đấu Đua Từ Vựng 3D (${stakeGems.toLocaleString('vi-VN')} Ngọc) tới ${opponent.displayName}!`
      );
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Không thể tạo trận đấu lúc này.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async (duel: ClubVocabDuelDoc) => {
    if (myAvailableGems < duel.stakeGems) {
      addToast(
        'error',
        `Bạn cần tối thiểu ${duel.stakeGems.toLocaleString('vi-VN')} Ngọc để nhận kèo này.`
      );
      return;
    }
    setBusyDuelId(duel.duelId);
    try {
      await acceptClubVocabDuel(clubId, duel.duelId);
      setActiveDuelId(duel.duelId);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể nhận kèo lúc này.');
    } finally {
      setBusyDuelId(null);
    }
  };

  const handleDeclineInvite = async (duelId: string) => {
    setBusyDuelId(duelId);
    try {
      await declineClubVocabDuel(clubId, duelId);
    } catch {
      addToast('error', 'Không thể từ chối kèo lúc này.');
    } finally {
      setBusyDuelId(null);
    }
  };

  const handleCancelInvite = async (duelId: string) => {
    setBusyDuelId(duelId);
    try {
      await cancelClubVocabDuel(clubId, duelId);
    } catch {
      addToast('error', 'Không thể hủy kèo lúc này.');
    } finally {
      setBusyDuelId(null);
    }
  };

  const handleRematch = (prevDuel: ClubVocabDuelDoc) => {
    const otherUid =
      prevDuel.challengerUid === myUid ? prevDuel.opponentUid : prevDuel.challengerUid;
    setSelectedOpponentUid(otherUid);
    setStakeGems(Math.min(prevDuel.stakeGems, Math.max(50, myAvailableGems)));
    setLevelId(prevDuel.levelId);
    setTargetCorrect(prevDuel.targetCorrect);
    setDurationSeconds(prevDuel.durationSeconds);
    setActiveDuelId(null);
    setComposerOpen(true);
  };

  return (
    <section className="rounded-2xl bg-gradient-to-br from-[#0B1E3D] via-[#102A54] to-[#0D2142] border border-sky-400/35 p-4 sm:p-5 text-white space-y-4 shadow-lg">
      {/* Arena Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF6B00] via-amber-400 to-cyan-400 flex items-center justify-center shrink-0 shadow-md">
            <Plane className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                Đấu trường Đối kháng Từ vựng 3D
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-cyan-400/20 border border-cyan-300/40 text-cyan-200 text-[10px] font-extrabold uppercase tracking-wider">
                Thời gian thực · Club
              </span>
              {liveDuels.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[10px] font-extrabold">
                  {liveDuels.length} đường bay đang đua
                </span>
              )}
            </div>
            <p className="text-xs text-sky-200/90 mt-0.5">
              Gạ đấu thành viên trong Club, đặt cược Ngọc và lái máy bay 3D bứt tốc từ vạch xuất phát về đích trước khi hết giờ đếm ngược.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={otherMembers.length === 0}
          onClick={() => setComposerOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:brightness-110 text-white text-xs sm:text-sm font-black shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          <Swords className="w-4 h-4" />
          <span>Gạ đấu Đua Máy Bay 3D</span>
        </button>
      </div>

      {/* Incoming Pending Challenges for Me */}
      {incomingInvites.length > 0 && (
        <div className="space-y-2">
          {incomingInvites.map((inv) => {
            const busy = busyDuelId === inv.duelId;
            return (
              <div
                key={inv.duelId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-[#FF6B00]/25 via-amber-500/20 to-sky-500/20 border-2 border-amber-400/70 px-3.5 py-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-300 uppercase">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Lời gạ đấu từ đồng đội Club!</span>
                  </div>
                  <p className="text-sm font-extrabold text-white">
                    {inv.challengerName} thách bạn đua từ vựng{' '}
                    <span className="text-amber-300">
                      Cược {inv.stakeGems.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </p>
                  <p className="text-[11px] text-sky-200">
                    Trình độ: {inv.levelId === 'MIX' ? 'Tổng hợp A1–C1' : inv.levelId} · Mục tiêu{' '}
                    {inv.targetCorrect} từ · Đếm ngược {inv.durationSeconds}s
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAcceptInvite(inv)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Chấp nhận & Bay ngay</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeclineInvite(inv.duelId)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Outgoing Pending Invites Sent by Me */}
      {outgoingInvites.length > 0 && (
        <div className="space-y-2">
          {outgoingInvites.map((inv) => {
            const busy = busyDuelId === inv.duelId;
            return (
              <div
                key={inv.duelId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-sky-950/70 border border-sky-400/35 px-3.5 py-2.5"
              >
                <div className="text-xs sm:text-sm">
                  <span className="font-bold text-sky-300">Đang chờ chấp nhận:</span>{' '}
                  <strong className="text-white">{inv.opponentName}</strong> · Cược{' '}
                  <strong className="text-amber-300">
                    {inv.stakeGems.toLocaleString('vi-VN')} Ngọc
                  </strong>{' '}
                  ({inv.levelId} · {inv.targetCorrect} từ · {inv.durationSeconds}s)
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveDuelId(inv.duelId)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Mở đường băng
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCancelInvite(inv.duelId)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/40 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Hủy kèo
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Live Races (Re-enter or Spectate Live 3D) */}
      {liveDuels.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
            Đường đua 3D đang diễn ra trong Club
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {liveDuels.map((d) => {
              const amParticipant =
                d.challengerUid === myUid || d.opponentUid === myUid;
              return (
                <div
                  key={d.duelId}
                  className="rounded-xl bg-[#13294d] border border-cyan-400/40 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs sm:text-sm font-black text-white truncate">
                      <span className="text-[#FF8524]">{d.challengerName}</span>{' '}
                      <span className="text-slate-400">vs</span>{' '}
                      <span className="text-cyan-300">{d.opponentName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-200 tabular-nums">
                      <span className="font-extrabold text-white">
                        {d.challengerScore} – {d.opponentScore} / {d.targetCorrect}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
                        <Gem className="w-3 h-3" />
                        {d.stakeGems.toLocaleString('vi-VN')}
                      </span>
                      <span>·</span>
                      <span>Cấp {d.levelId}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveDuelId(d.duelId)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black cursor-pointer ${
                      amParticipant
                        ? 'bg-[#FF6B00] hover:bg-orange-500 text-white'
                        : 'bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200'
                    }`}
                  >
                    {amParticipant ? (
                      <>
                        <Plane className="w-3.5 h-3.5" />
                        <span>Bay tiếp</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem 3D</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Finished Club Duels */}
      {recentFinished.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-sky-400/20">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>Kết quả đường đua gần đây</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {recentFinished.map((d) => {
              const winnerName =
                d.winnerUid === d.challengerUid
                  ? d.challengerName
                  : d.winnerUid === d.opponentUid
                    ? d.opponentName
                    : 'Hòa nhau';
              return (
                <div
                  key={d.duelId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/45 border border-slate-700/70 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-extrabold text-amber-300">{winnerName}</span>
                    <span className="text-slate-400">
                      {' '}
                      ({d.challengerScore}–{d.opponentScore} · {d.levelId})
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 shrink-0 tabular-nums">
                    <Gem className="w-3 h-3" />
                    {d.stakeGems.toLocaleString('vi-VN')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Challenge Composer Modal (Gạ đấu Phi công) */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-950/80"
          role="dialog"
          aria-modal="true"
          aria-label="Tạo kèo Đua Từ Vựng 3D"
        >
          <form
            onSubmit={(e) => void handleCreateChallenge(e)}
            className="w-full max-w-lg rounded-2xl bg-[#0e203d] border-2 border-sky-400/50 text-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-[#FF6B00]/25 to-cyan-500/20 border-b border-sky-400/25">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FF6B00] flex items-center justify-center">
                  <Plane className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="text-base font-black text-white">
                    Gạ đấu Phi công Đua Từ Vựng 3D
                  </h4>
                  <p className="text-[11px] text-sky-200">
                    Ngọc hiện có: {myAvailableGems.toLocaleString('vi-VN')} Ngọc
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Opponent Picker */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-sky-300 mb-1.5">
                  1. Chọn đối thủ trong Club ({otherMembers.length})
                </label>
                <select
                  value={selectedOpponentUid}
                  onChange={(e) => setSelectedOpponentUid(e.target.value)}
                  className="w-full rounded-xl bg-[#081326] border border-sky-400/40 px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                >
                  {otherMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.isOnline ? 'Đang online' : 'Offline'} · {m.gemsCount.toLocaleString('vi-VN')} Ngọc · {m.currentLevel})
                    </option>
                  ))}
                </select>
              </div>

              {/* Gem Stake */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-1.5">
                  2. Đặt cược Ngọc (Người về đích nhận trọn)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {CLUB_DUEL_STAKE_OPTIONS.map((amount) => {
                    const affordable = myAvailableGems >= amount;
                    const active = stakeGems === amount;
                    return (
                      <button
                        key={amount}
                        type="button"
                        disabled={!affordable}
                        onClick={() => setStakeGems(amount)}
                        className={`flex items-center justify-center gap-1 py-2 rounded-xl border-2 text-xs font-black tabular-nums transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-amber-500 border-amber-200 text-slate-950'
                            : 'bg-[#081326] border-slate-700 text-amber-300 hover:border-amber-400/70'
                        }`}
                      >
                        <Gem className="w-3.5 h-3.5" />
                        <span>{amount.toLocaleString('vi-VN')}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* CEFR Level */}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-cyan-300 mb-1.5">
                  3. Bộ từ vựng thi đấu
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {CLUB_DUEL_LEVEL_OPTIONS.map((opt) => {
                    const active = levelId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLevelId(opt.id)}
                        className={`px-2.5 py-2 rounded-xl border-2 text-xs font-extrabold transition-all cursor-pointer ${
                          active
                            ? 'bg-cyan-500 border-cyan-200 text-slate-950'
                            : 'bg-[#081326] border-slate-700 text-sky-100 hover:border-cyan-400/70'
                        }`}
                      >
                        {opt.id === 'MIX' ? 'Tổng hợp' : opt.id}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Target Checkpoints & Countdown Duration */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-sky-300 mb-1.5">
                    4. Số từ về đích
                  </label>
                  <div className="flex gap-1.5">
                    {CLUB_DUEL_TARGET_OPTIONS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTargetCorrect(t)}
                        className={`flex-1 py-2 rounded-xl border-2 text-xs font-black tabular-nums cursor-pointer ${
                          targetCorrect === t
                            ? 'bg-[#FF6B00] border-amber-200 text-white'
                            : 'bg-[#081326] border-slate-700 text-slate-200'
                        }`}
                      >
                        {t} từ
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-sky-300 mb-1.5">
                    5. Đếm ngược
                  </label>
                  <div className="flex gap-1.5">
                    {CLUB_DUEL_DURATION_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSeconds(sec)}
                        className={`flex-1 py-2 rounded-xl border-2 text-xs font-black tabular-nums inline-flex items-center justify-center gap-0.5 cursor-pointer ${
                          durationSeconds === sec
                            ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                            : 'bg-[#081326] border-slate-700 text-slate-200'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{sec}s</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#081326] border-t border-sky-400/25 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedOpponentUid || myAvailableGems < stakeGems}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:brightness-110 text-white text-xs sm:text-sm font-black cursor-pointer disabled:opacity-50"
              >
                <Plane className="w-4 h-4" />
                <span>{submitting ? 'Đang gửi kèo...' : 'Gửi lời gạ đấu ngay'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Live 3D Duel Arena Modal */}
      {activeDuel && (
        <ClubVocabDuelModal
          duel={activeDuel}
          myUid={myUid}
          onClose={() => setActiveDuelId(null)}
          onRematch={handleRematch}
        />
      )}
    </section>
  );
};
