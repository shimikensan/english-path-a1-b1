import React from 'react';
import { Award, Crown, Medal, Sparkles, Star, Trophy } from 'lucide-react';
import type { JuniorPilotProfileDoc } from '../../types';
import {
  ALL_JUNIOR_PILOT_WORDS,
  getJuniorAvatarMeta,
  getJuniorPilotRank,
  JUNIOR_PLANE_COLOR_OPTIONS,
} from '../../data/juniorPilotCurriculum';

interface JuniorPilotLeaderboardProps {
  entries: JuniorPilotProfileDoc[];
  myUid: string;
  loading: boolean;
}

export const JuniorPilotLeaderboard: React.FC<JuniorPilotLeaderboardProps> = ({
  entries,
  myUid,
  loading,
}) => {
  const totalStickers = ALL_JUNIOR_PILOT_WORDS.length;
  const myIndex = entries.findIndex((e) => e.uid === myUid);
  const topThree = entries.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 p-5 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Trophy className="w-7 h-7 text-amber-100" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-black tracking-tight">
              Bảng Xếp Hạng Phi Công Nhí (Xếp Hạng Riêng)
            </h3>
            <p className="text-xs sm:text-sm text-amber-50/95 mt-0.5">
              Chỉ vinh danh các bé Phi Công Nhí học tiếng Anh 3D — tách biệt hoàn toàn với bảng xếp hạng học viên lớn.
            </p>
          </div>
        </div>
        <div className="shrink-0 bg-black/20 rounded-xl px-4 py-2.5 text-right tabular-nums">
          <div className="text-[11px] font-bold text-amber-100">Hạng của bé</div>
          <div className="text-xl font-black">
            {myIndex >= 0 ? `#${myIndex + 1} / ${entries.length}` : 'Đang cập nhật'}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
          Đang tải Bảng Xếp Hạng Phi Công Nhí...
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
          <p className="text-base font-extrabold text-slate-800 dark:text-white">
            Chưa có Phi Công Nhí nào trên bảng vàng!
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hãy chơi Chạm 3D và Ghép Chữ để tích Sao và trở thành Cơ Trưởng Nhí đầu tiên nhé.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {topThree.map((entry, idx) => {
              const avatar = getJuniorAvatarMeta(entry.avatarId);
              const rankMeta = getJuniorPilotRank(entry.stars);
              const isMe = entry.uid === myUid;
              const planeSwatch =
                JUNIOR_PLANE_COLOR_OPTIONS.find((c) => c.id === entry.planeColor)
                  ?.swatchHex ?? '#FF6B00';

              const medalStyles = [
                'border-amber-400 bg-amber-50/70 dark:bg-amber-950/25',
                'border-slate-300 dark:border-slate-600 bg-slate-50/80 dark:bg-slate-800/50',
                'border-orange-300 dark:border-orange-700/70 bg-orange-50/70 dark:bg-orange-950/25',
              ][idx];

              return (
                <div
                  key={entry.uid}
                  className={`rounded-2xl border-2 p-4 space-y-3 transition-transform ${medalStyles} ${
                    isMe ? 'ring-2 ring-sky-500 ring-offset-2 dark:ring-offset-slate-950' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-black text-slate-800 dark:text-white tabular-nums">
                      {idx === 0 ? (
                        <Crown className="w-4 h-4 text-amber-500" />
                      ) : (
                        <Medal
                          className={`w-4 h-4 ${
                            idx === 1 ? 'text-slate-500' : 'text-orange-500'
                          }`}
                        />
                      )}
                      <span>Top #{idx + 1}</span>
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {rankMeta.badgeEmoji} {rankMeta.titleVi}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`w-13 h-13 rounded-2xl bg-gradient-to-br ${avatar.bgClass} flex items-center justify-center text-3xl shadow-md shrink-0`}
                    >
                      {avatar.emoji}
                    </div>
                    <div className="min-w-0">
                      <div className="text-base font-black text-slate-900 dark:text-white truncate">
                        {entry.kidName}
                        {isMe && (
                          <span className="ml-1.5 text-xs font-extrabold text-sky-600 dark:text-sky-400">
                            (Bé)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: planeSwatch }}
                        />
                        <span>{avatar.labelVi}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-black/10 dark:border-white/10 text-xs tabular-nums">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Tổng Sao
                      </div>
                      <div className="font-black text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        <span>{entry.stars.toLocaleString('vi-VN')}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Huy hiệu Sticker
                      </div>
                      <div className="font-black text-emerald-600 dark:text-emerald-400">
                        {entry.unlockedWordIds.length}/{totalStickers}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Ranking Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-sky-500" />
                <span>Danh sách Phi Công Nhí ({entries.length} bé)</span>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Xếp hạng theo Sao ⭐ · Sticker
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-4 w-14">Hạng</th>
                    <th className="py-2.5 px-4">Phi Công Nhí</th>
                    <th className="py-2.5 px-4">Cấp bậc nhí</th>
                    <th className="py-2.5 px-4 text-right">Sao ⭐</th>
                    <th className="py-2.5 px-4 text-right">Sticker</th>
                    <th className="py-2.5 px-4 text-right hidden sm:table-cell">
                      Chạm 3D / Ghép chữ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  {entries.map((entry, idx) => {
                    const avatar = getJuniorAvatarMeta(entry.avatarId);
                    const rankMeta = getJuniorPilotRank(entry.stars);
                    const isMe = entry.uid === myUid;
                    return (
                      <tr
                        key={entry.uid}
                        className={
                          isMe
                            ? 'bg-sky-50/80 dark:bg-sky-950/35 font-bold'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }
                      >
                        <td className="py-3 px-4 font-black text-slate-700 dark:text-slate-200">
                          #{idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-9 h-9 rounded-xl bg-gradient-to-br ${avatar.bgClass} flex items-center justify-center text-xl shrink-0`}
                            >
                              {avatar.emoji}
                            </span>
                            <div className="min-w-0">
                              <div className="font-extrabold text-slate-900 dark:text-white truncate max-w-[180px] sm:max-w-[240px]">
                                {entry.kidName}
                                {isMe && (
                                  <span className="ml-1.5 text-xs font-bold text-sky-600 dark:text-sky-400">
                                    (Bé)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {rankMeta.badgeEmoji} {rankMeta.titleVi}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-amber-600 dark:text-amber-400">
                          {entry.stars.toLocaleString('vi-VN')} ⭐
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                          {entry.unlockedWordIds.length}/{totalStickers}
                        </td>
                        <td className="py-3 px-4 text-right text-xs text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                          {entry.quizCorrectCount} / {entry.spellCompletedCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
