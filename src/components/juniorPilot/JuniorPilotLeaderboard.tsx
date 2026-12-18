import React, { useState } from 'react';
import { Award, Crown, Medal, Sparkles, Star, Trophy } from 'lucide-react';
import type { JuniorPilotProfileDoc } from '../../types';
import {
  ALL_JUNIOR_PILOT_WORDS,
  getJuniorAvatarMeta,
  getJuniorPilotRank,
  JUNIOR_PLANE_COLOR_OPTIONS,
} from '../../data/juniorPilotCurriculum';

const TROPHY_BANNER_IMG = '/src/assets/images/junior_pilot_trophy_banner_1797561897494.jpg';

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
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const totalStickers = ALL_JUNIOR_PILOT_WORDS.length;
  const myIndex = entries.findIndex((e) => e.uid === myUid);
  const topThree = entries.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Sunny Storybook Celebration Banner */}
      <div className="relative rounded-[28px] overflow-hidden border-2 border-b-[6px] border-amber-400 shadow-[0_14px_34px_-14px_rgba(245,158,11,0.45)] bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300">
        {!bannerImgFailed && (
          <img
            src={TROPHY_BANNER_IMG}
            alt="Bảng vàng Phi Công Nhí với cúp vàng, cầu vồng và các bé ăn mừng"
            referrerPolicy="no-referrer"
            onError={() => setBannerImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(120,53,15,0.82) 0%, rgba(154,52,18,0.68) 55%, rgba(154,52,18,0.78) 100%)',
          }}
        />
        <div className="relative z-10 p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-amber-400 border-2 border-white flex items-center justify-center shrink-0 shadow-md">
              <Trophy className="w-7 h-7 text-amber-950" />
            </div>
            <div>
              <h3 className="kids-display-font text-xl sm:text-2xl font-extrabold tracking-tight drop-shadow-xs">
                Bảng Vàng Phi Công Nhí
              </h3>
              <p className="text-xs sm:text-sm text-amber-50 font-semibold mt-0.5 max-w-xl">
                Chỉ vinh danh các bé Phi Công Nhí học tiếng Anh 3D — xếp hạng tách biệt hoàn toàn với người lớn.
              </p>
            </div>
          </div>
          <div className="shrink-0 bg-white/95 text-amber-950 rounded-2xl border-2 border-amber-300 px-4 py-2.5 text-right tabular-nums shadow-md">
            <div className="text-xs font-extrabold text-amber-700">Hạng của bé</div>
            <div className="kids-display-font text-xl font-extrabold">
              {myIndex >= 0 ? `#${myIndex + 1} / ${entries.length}` : 'Đang cập nhật'}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-[28px] bg-white/95 border-2 border-b-[5px] border-sky-200 p-8 text-center text-sm font-extrabold text-sky-800">
          Đang mở Bảng Vàng Phi Công Nhí...
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-[28px] bg-white/95 border-2 border-b-[5px] border-amber-300 p-8 text-center space-y-2">
          <Sparkles className="w-9 h-9 text-amber-500 mx-auto" />
          <p className="kids-display-font text-lg font-extrabold text-slate-900">
            Chưa có Phi Công Nhí nào trên bảng vàng!
          </p>
          <p className="text-xs sm:text-sm text-slate-600 font-semibold">
            Hãy chơi Chạm 3D và Ghép Chữ để tích Sao và trở thành Cơ Trưởng Nhí đầu tiên nhé.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Sunny Podium Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topThree.map((entry, idx) => {
              const avatar = getJuniorAvatarMeta(entry.avatarId);
              const rankMeta = getJuniorPilotRank(entry.stars);
              const isMe = entry.uid === myUid;
              const planeSwatch =
                JUNIOR_PLANE_COLOR_OPTIONS.find((c) => c.id === entry.planeColor)
                  ?.swatchHex ?? '#FF6B00';

              const medalConfig = [
                {
                  card: 'border-amber-400 bg-gradient-to-b from-[#FFF8D6] to-white',
                  badge: 'bg-amber-400 text-amber-950',
                  label: 'Quán quân #1',
                },
                {
                  card: 'border-sky-300 bg-gradient-to-b from-[#E8F7FF] to-white',
                  badge: 'bg-sky-400 text-white',
                  label: 'Á quân #2',
                },
                {
                  card: 'border-rose-300 bg-gradient-to-b from-[#FFF0F5] to-white',
                  badge: 'bg-rose-400 text-white',
                  label: 'Hạng 3 #3',
                },
              ][idx];

              return (
                <div
                  key={entry.uid}
                  className={`rounded-[26px] border-2 border-b-[5px] p-4 sm:p-5 space-y-3.5 shadow-sm transition-transform hover:-translate-y-0.5 ${medalConfig.card} ${
                    isMe ? 'ring-4 ring-sky-300/80' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-extrabold tabular-nums ${medalConfig.badge}`}
                    >
                      {idx === 0 ? (
                        <Crown className="w-4 h-4" />
                      ) : (
                        <Medal className="w-4 h-4" />
                      )}
                      <span>{medalConfig.label}</span>
                    </span>
                    <span className="text-xs font-bold text-slate-600">
                      {rankMeta.badgeEmoji} {rankMeta.titleVi}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${avatar.bgClass} flex items-center justify-center text-3xl shadow-md border-2 border-white shrink-0`}
                    >
                      {avatar.emoji}
                    </div>
                    <div className="min-w-0">
                      <div className="kids-display-font text-lg font-extrabold text-slate-900 truncate">
                        {entry.kidName}
                        {isMe && (
                          <span className="ml-1.5 text-xs font-extrabold text-sky-700">
                            (Bé)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 mt-0.5">
                        <span
                          className="w-3 h-3 rounded-full border border-black/15 inline-block shrink-0"
                          style={{ backgroundColor: planeSwatch }}
                        />
                        <span>{avatar.labelVi}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-3 border-t-2 border-dashed border-amber-200/80 text-xs tabular-nums">
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                      <div className="text-[11px] font-bold text-amber-800">Tổng Sao</div>
                      <div className="text-sm font-extrabold text-amber-700 flex items-center gap-1 mt-0.5">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                        <span>{entry.stars.toLocaleString('vi-VN')}</span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2">
                      <div className="text-[11px] font-bold text-emerald-800">Sticker 3D</div>
                      <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                        {entry.unlockedWordIds.length}/{totalStickers}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Sunny Ranking Table */}
          <div className="rounded-[28px] bg-white/95 border-2 border-b-[5px] border-sky-300 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-gradient-to-r from-sky-50 via-[#FFFDF4] to-amber-50 border-b-2 border-sky-100 flex flex-wrap items-center justify-between gap-2">
              <div className="kids-display-font text-base font-extrabold text-sky-950 flex items-center gap-2">
                <Award className="w-5 h-5 text-sky-500" />
                <span>Danh sách Phi Công Nhí ({entries.length} bé)</span>
              </div>
              <span className="text-xs font-bold text-slate-500">
                Xếp hạng theo Sao ⭐ · Sticker 3D
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-sky-50/70 text-xs font-extrabold text-sky-900 border-b border-sky-100">
                    <th className="py-3 px-4 w-16">Hạng</th>
                    <th className="py-3 px-4">Phi Công Nhí</th>
                    <th className="py-3 px-4">Cấp bậc nhí</th>
                    <th className="py-3 px-4 text-right">Sao ⭐</th>
                    <th className="py-3 px-4 text-right">Sticker</th>
                    <th className="py-3 px-4 text-right hidden sm:table-cell">
                      Chạm 3D / Ghép chữ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100 tabular-nums">
                  {entries.map((entry, idx) => {
                    const avatar = getJuniorAvatarMeta(entry.avatarId);
                    const rankMeta = getJuniorPilotRank(entry.stars);
                    const isMe = entry.uid === myUid;
                    return (
                      <tr
                        key={entry.uid}
                        className={
                          isMe
                            ? 'bg-[#FFF8D6] font-bold'
                            : 'hover:bg-sky-50/50 transition-colors'
                        }
                      >
                        <td className="py-3 px-4 font-extrabold text-sky-900">
                          #{idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-10 h-10 rounded-xl bg-gradient-to-br ${avatar.bgClass} flex items-center justify-center text-xl shrink-0 border-2 border-white shadow-xs`}
                            >
                              {avatar.emoji}
                            </span>
                            <div className="min-w-0">
                              <div className="font-extrabold text-slate-900 truncate max-w-[180px] sm:max-w-[240px]">
                                {entry.kidName}
                                {isMe && (
                                  <span className="ml-1.5 text-xs font-extrabold text-sky-700">
                                    (Bé)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-bold text-slate-700">
                          {rankMeta.badgeEmoji} {rankMeta.titleVi}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-amber-600">
                          {entry.stars.toLocaleString('vi-VN')} ⭐
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-emerald-700">
                          {entry.unlockedWordIds.length}/{totalStickers}
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-bold text-slate-500 hidden sm:table-cell">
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
