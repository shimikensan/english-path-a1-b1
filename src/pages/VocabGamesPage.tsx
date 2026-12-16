import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Dices,
  Flower2,
  Gamepad2,
  Grid3X3,
  Grid3x3,
  Mountain,
  Pickaxe,
  Plane,
  Sprout,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  AnimatedTabPanel,
  useTabDirection,
} from '../components/MotionTabTransition';
import {
  GoldMinerVocabGame,
  toGameVocabEntry,
  type GameVocabEntry,
} from '../components/games/GoldMinerVocabGame';
import { VocabCatcherGame } from '../components/games/VocabCatcherGame';
import { WordalotGame } from '../components/games/WordalotGame';
import { useApp } from '../context/AppContext';
import { openCaroDuelHub } from '../services/caroService';
import { isGameSfxMuted, setGameSfxMuted } from '../utils/gameSfx';

type ActiveVocabGame = 'wordalot' | 'gold-miner' | 'catcher';

interface GameHighScores {
  wordalot: number;
  goldMiner: number;
  catcher: number;
  wordsMastered: number;
  totalExpEarned: number;
}

const DEFAULT_SCORES: GameHighScores = {
  wordalot: 0,
  goldMiner: 0,
  catcher: 0,
  wordsMastered: 0,
  totalExpEarned: 0,
};

function readScores(storageKey: string): GameHighScores {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return DEFAULT_SCORES;
    const parsed = JSON.parse(raw) as Partial<GameHighScores>;
    return {
      wordalot: typeof parsed.wordalot === 'number' ? parsed.wordalot : 0,
      goldMiner: typeof parsed.goldMiner === 'number' ? parsed.goldMiner : 0,
      catcher: typeof parsed.catcher === 'number' ? parsed.catcher : 0,
      wordsMastered: typeof parsed.wordsMastered === 'number' ? parsed.wordsMastered : 0,
      totalExpEarned: typeof parsed.totalExpEarned === 'number' ? parsed.totalExpEarned : 0,
    };
  } catch {
    return DEFAULT_SCORES;
  }
}

interface VocabGamesPageProps {
  onOpenAviationAdventure?: () => void;
  onOpenDiceQuiz?: () => void;
  onOpenSunflowerFarm?: () => void;
  onOpenMountainClimb?: () => void;
  onOpenEdenGarden?: () => void;
  onOpenLeaderboard?: () => void;
}

export function VocabGamesPage({
  onOpenAviationAdventure,
  onOpenDiceQuiz,
  onOpenSunflowerFarm,
  onOpenMountainClimb,
  onOpenEdenGarden,
  onOpenLeaderboard,
}: VocabGamesPageProps) {
  const { profile, lessons, recordStudyActivity, awardBonusGems } = useApp();
  const [activeGame, setActiveGame] = useState<ActiveVocabGame>('wordalot');
  const gameDirection = useTabDirection(activeGame, ['wordalot', 'gold-miner', 'catcher'] as const);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => isGameSfxMuted());

  const storageKey = `pilot_vocab_games_scores_v1_${profile?.uid || 'guest'}`;
  const [scores, setScores] = useState<GameHighScores>(() => readScores(storageKey));

  useEffect(() => {
    setScores(readScores(storageKey));
  }, [storageKey]);

  const persistScores = useCallback(
    (updater: (prev: GameHighScores) => GameHighScores) => {
      setScores((prev) => {
        const next = updater(prev);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [storageKey]
  );

  // Build deduplicated vocabulary pool from full CEFR + ESP curriculum
  const vocabPool = useMemo<GameVocabEntry[]>(() => {
    const seen = new Set<string>();
    const list: GameVocabEntry[] = [];
    for (const lesson of lessons) {
      for (const item of lesson.vocabulary) {
        const cleanWord = item.word.trim();
        const key = cleanWord.toLowerCase();
        if (!cleanWord || !item.meaningVi?.trim() || seen.has(key)) continue;
        seen.add(key);
        list.push(toGameVocabEntry(item, lesson.levelId));
      }
    }
    return list;
  }, [lessons]);

  const handleToggleSfx = () => {
    const nextMuted = !sfxMuted;
    setSfxMuted(nextMuted);
    setGameSfxMuted(nextMuted);
  };

  const handleWordMastered = useCallback(
    (reward?: { exp?: number; gems?: number; count?: number; reason?: string }) => {
      const expGain = Math.max(1, Math.floor(reward?.exp ?? 10));
      const gemsGain = Math.max(0, Math.floor(reward?.gems ?? 2));
      const wordCount = Math.max(0, Math.floor(reward?.count ?? 1));
      recordStudyActivity();
      awardBonusGems(gemsGain, reward?.reason, expGain);
      persistScores((prev) => ({
        ...prev,
        wordsMastered: prev.wordsMastered + wordCount,
        totalExpEarned: prev.totalExpEarned + expGain,
      }));
    },
    [persistScores, recordStudyActivity, awardBonusGems]
  );

  const handleWordalotScore = useCallback(
    (points: number) => {
      persistScores((prev) => ({
        ...prev,
        wordalot: Math.max(prev.wordalot, points),
      }));
    },
    [persistScores]
  );

  const handleGoldMinerScore = useCallback(
    (score: number) => {
      persistScores((prev) => ({
        ...prev,
        goldMiner: Math.max(prev.goldMiner, score),
      }));
    },
    [persistScores]
  );

  const handleCatcherScore = useCallback(
    (score: number) => {
      persistScores((prev) => ({
        ...prev,
        catcher: Math.max(prev.catcher, score),
      }));
    },
    [persistScores]
  );

  const gamesMeta = [
    {
      id: 'wordalot' as const,
      title: 'Wordalot',
      subtitle: '50 màn ô chữ ghép hình A1–C1',
      description: 'Quan sát tranh minh họa trực quan, ghép chữ cái điền kín 50 màn ô chữ đan xen.',
      bestScore: scores.wordalot,
      icon: Grid3x3,
      accentActive:
        'border-[#FF6B00] bg-[#FF6B00]/8 dark:bg-[#FF6B00]/12 ring-1 ring-[#FF6B00]/40',
      iconActive: 'bg-[#FF6B00] text-white',
    },
    {
      id: 'gold-miner' as const,
      title: 'Đào vàng từ vựng',
      subtitle: 'Trên nghĩa Việt · Dưới thỏi vàng Anh',
      description: 'Xem nghĩa tiếng Việt ở trên, canh móc cẩu đào trúng thỏi vàng chứa từ tiếng Anh.',
      bestScore: scores.goldMiner,
      icon: Pickaxe,
      accentActive:
        'border-amber-500 bg-amber-500/8 dark:bg-amber-500/12 ring-1 ring-amber-500/40',
      iconActive: 'bg-amber-500 text-slate-950',
    },
    {
      id: 'catcher' as const,
      title: 'Hứng từ vựng theo nghĩa',
      subtitle: 'Bắt dù từ tiếng Anh rơi xuống',
      description: 'Di chuyển giỏ phi công hứng đúng từ tiếng Anh có nghĩa tiếng Việt được yêu cầu.',
      bestScore: scores.catcher,
      icon: Target,
      accentActive:
        'border-sky-500 bg-sky-500/8 dark:bg-sky-500/12 ring-1 ring-sky-500/40',
      iconActive: 'bg-sky-500 text-white',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span>Học từ vựng qua trò chơi tương tác</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Khu Vui Chơi Từ Vựng
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Ghi nhớ mặt chữ, phát âm và nghĩa tiếng Việt tự nhiên qua tất cả các trò chơi tương tác — mọi trò chơi đều cộng điểm kinh nghiệm <strong className="text-amber-600 dark:text-amber-400">EXP</strong> & Ngọc vào hồ sơ của bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              Kho từ: <strong className="text-slate-900 dark:text-white">{vocabPool.length}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>
              Đã chinh phục:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {scores.wordsMastered} từ
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
              <Zap className="w-3.5 h-3.5" />
              +{scores.totalExpEarned.toLocaleString('vi-VN')} Exp
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleSfx}
            aria-pressed={!sfxMuted}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              !sfxMuted
                ? 'border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/15'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {!sfxMuted ? (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Âm thanh: Bật</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Âm thanh: Tắt</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Featured 3D Aviation Adventure Typing & Flight Map Banner */}
      {onOpenAviationAdventure && (
        <div className="rounded-2xl border border-sky-400/45 bg-gradient-to-r from-[#071429] via-[#0F2A4D] to-[#FF6B00]/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-sky-400/15 border border-sky-400/45 text-sky-300 flex items-center justify-center shrink-0">
              <Plane className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                ENGLISH PATH A1–C1 · 3D AVIATION ADVENTURE
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Phiêu Lưu Hàng Không 3D — Bản đồ 5 Sân bay &amp; 5 Game Luyện Gõ
              </h3>
              <p className="text-xs text-slate-200 max-w-2xl leading-relaxed">
                Khám phá Bản đồ 5 Sân bay A1–C1 bằng Three.js &amp; GSAP và chinh phục 5 chế độ: <strong>Word Rain</strong>, <strong>Speed Typing (WPM/CPM thực tế)</strong>, <strong>Flight Mission</strong>, <strong>Listening ATC</strong> và <strong>Boss Final Flight</strong> để mở khóa danh hiệu <strong className="text-amber-300">ENGLISH MASTER PILOT</strong>!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAviationAdventure}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-[#FF6B00] hover:from-sky-400 hover:to-[#ff7f1f] text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Vào Thế giới 3D</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Featured 3D 6-Sided Dice Quiz Game Banner */}
      {onOpenDiceQuiz && (
        <div className="rounded-2xl border border-[#FF6B00]/40 bg-gradient-to-r from-[#FF6B00]/14 via-slate-900 to-amber-500/12 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#FF6B00]/20 border border-[#FF6B00]/45 text-[#FF8524] flex items-center justify-center shrink-0">
              <Dices className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Game 3D Three.js & GSAP · Cược Ngọc A1–C1
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Lắc Xúc Xắc 6 Mặt 3D (×3 Ngọc cược + Thưởng A1–C1)
              </h3>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                Cược 100–2.000 Ngọc, chọn cấp độ A1–C1 và đoán mặt trên 1–6. Bấm lắc sẽ trả lời câu trắc nghiệm đúng cấp độ (tối đa 3 lượt thử) — đúng sẽ lắc xúc xắc 3D và đoán trúng mặt nhận{' '}
                <strong className="text-emerald-300">×3 số Ngọc cược</strong> cộng thêm{' '}
                <strong className="text-amber-300">+100 đến +500 Ngọc</strong>!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenDiceQuiz}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:from-[#e85f00] hover:to-amber-400 text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Chơi Lắc Xúc Xắc 3D</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Featured 3D Sunflower Farm Game Banner */}
      {onOpenSunflowerFarm && (
        <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/12 via-slate-900 to-emerald-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Sprout className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Game 3D mới · Hoa hướng dương A1–C1
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Nông trại vui vẻ 3D
              </h3>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                Mua hạt giống hoa hướng dương theo cấp độ đã hoàn thành (50–250 Ngọc), chờ 24 giờ và trả lời nghĩa từ vựng đúng cấp độ để thu hoạch nhân đôi số Ngọc kèm điểm kinh nghiệm <strong className="text-amber-300">+Exp</strong>!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSunflowerFarm}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Vào Nông trại 3D</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Featured 3D Mountain Climb (2P Co-op) Banner */}
      {onOpenMountainClimb && (
        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/12 via-slate-900 to-sky-500/12 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-400/15 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <Mountain className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Game Hợp tác 2 Người · Three.js 3D
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Leo Núi Tiếng Anh 3D (15 / 20 / 30 Câu)
              </h3>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                Rủ 1 bạn đồng hành trên Bảng xếp hạng cùng chinh phục đỉnh núi 3D! Mỗi câu đúng nhận +100 Ngọc & <strong className="text-amber-300">+25 Exp</strong>, thưởng lớn +500 / +1.000 / +1.500 Ngọc & <strong className="text-amber-300">+125–375 Exp</strong> khi chạm đỉnh.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMountainClimb}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Vào Leo Núi 3D</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Featured 2P A1-A2 Quiz Caro Banner */}
      <div className="rounded-2xl border border-sky-500/35 bg-gradient-to-r from-sky-500/12 via-slate-900 to-[#FF6B00]/12 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-sky-400/15 border border-sky-400/40 text-sky-300 flex items-center justify-center shrink-0">
            <Grid3X3 className="w-6 h-6" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Đấu Trí 2 Người · Cược Ngọc A1–A2
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              Cờ Ca Rô Trắc Nghiệm A1–A2 (Bàn 10×10)
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Gạ bạn bè trên Bảng xếp hạng hoặc Phòng chat 3D cược 20–2.000 Ngọc! Mỗi nước đi phải trả lời đúng 1 câu trắc nghiệm A1–A2 mới đặt được quân X/O — xếp 5 quân thẳng hàng thắng ngay <strong className="text-sky-300">100% Ngọc cược & +30 Exp</strong>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCaroDuelHub()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Hộp Kèo Cờ Ca Rô</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          {onOpenLeaderboard && (
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-600 bg-slate-800/80 hover:bg-slate-700 text-slate-100 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Gạ bạn trên BXH</span>
            </button>
          )}
        </div>
      </div>

      {/* Featured 3D Eden Garden (Couples Only) Banner */}
      {onOpenEdenGarden && (
        <div className="rounded-2xl border border-rose-500/35 bg-gradient-to-r from-rose-500/12 via-slate-900 to-amber-500/12 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-rose-400/15 border border-rose-400/40 text-rose-300 flex items-center justify-center shrink-0">
              <Flower2 className="w-6 h-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Thế giới 3D Three.js & GSAP · Dành cho cặp đôi
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Vườn địa đàng (30 phút · +50 Ngọc & +15 Exp/hoa & quả)
              </h3>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                Chỉ dành riêng cho người đã kết hôn hoặc đã cầu hôn thành công! Cùng nhau dạo qua cầu suối xanh, cột đá thành cổ châu Âu, hái hoa & bứt quả nhận +50 Ngọc và <strong className="text-amber-300">+15 Exp</strong> mỗi món.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenEdenGarden}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Vào Vườn địa đàng</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Game Switcher Cards */}
      <div
        role="tablist"
        aria-label="Chọn trò chơi học từ vựng"
        className="grid grid-cols-1 md:grid-cols-3 gap-3.5"
      >
        {gamesMeta.map((game) => {
          const Icon = game.icon;
          const isSelected = activeGame === game.id;
          return (
            <motion.button
              key={game.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.985 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setActiveGame(game.id)}
              className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                isSelected
                  ? game.accentActive
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? game.iconActive
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {game.title}
                    </div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      {game.subtitle}
                    </div>
                  </div>
                </div>

                {game.bestScore > 0 && (
                  <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>{game.bestScore}</span>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 mt-2.5 leading-relaxed">
                {game.description}
              </p>
              <div className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                <Zap className="w-3 h-3" />
                <span>
                  {game.id === 'wordalot'
                    ? '+10 Exp/từ · +30 Exp hoàn thành màn'
                    : game.id === 'gold-miner'
                      ? '+10–18 Exp/thỏi vàng · +15 Exp hết phiên'
                      : '+10–16 Exp/từ · +15 Exp hết lượt'}
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Active Game Arena */}
      <section aria-live="polite">
        <AnimatedTabPanel activeKey={activeGame} direction={gameDirection}>
          {activeGame === 'wordalot' && (
            <WordalotGame
              onScoreUpdate={handleWordalotScore}
              onWordMastered={handleWordMastered}
            />
          )}

          {activeGame === 'gold-miner' && (
            <GoldMinerVocabGame
              vocabPool={vocabPool}
              onHighScore={handleGoldMinerScore}
              onWordMastered={handleWordMastered}
            />
          )}

          {activeGame === 'catcher' && (
            <VocabCatcherGame
              vocabPool={vocabPool}
              onHighScore={handleCatcherScore}
              onWordMastered={handleWordMastered}
            />
          )}
        </AnimatedTabPanel>
      </section>
    </div>
  );
}
