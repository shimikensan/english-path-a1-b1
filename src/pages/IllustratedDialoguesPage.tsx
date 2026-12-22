import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Eye,
  EyeOff,
  Heart,
  Plane,
  Play,
  Smile,
  Sparkles,
  Square,
  Star,
  Sun,
  ThumbsUp,
  Users,
  Volume2,
  Hand,
  Search,
} from 'lucide-react';
import { DialogueCharacterAvatar } from '../components/dialogues/DialogueCharacterAvatar';
import {
  DIALOGUE_CATEGORIES,
  ILLUSTRATED_DIALOGUES,
  type DialogueCategoryId,
  type DialogueHighlightPhrase,
  type IllustratedDialogueLine,
  type IllustratedDialogueTopic,
} from '../data';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';

const COMPLETED_STORAGE_KEY = 'pilot_illustrated_dialogues_done_v1';

type RoleplayMode = 'none' | 'left' | 'right';

const SCENE_BG_MAP: Record<
  IllustratedDialogueTopic['sceneTheme'],
  { canvas: string; blob1: string; blob2: string; titleColor: string }
> = {
  blush: {
    canvas: 'bg-gradient-to-br from-[#FFF6F6] via-[#FDF2F6] to-[#F7F1FA]',
    blob1: 'bg-[#FADCE4]/55',
    blob2: 'bg-[#E6DDF7]/60',
    titleColor: '#B8392E',
  },
  peach: {
    canvas: 'bg-gradient-to-br from-[#FFF8F1] via-[#FEF3EA] to-[#FAF1F6]',
    blob1: 'bg-[#FDE0C2]/55',
    blob2: 'bg-[#FADCE6]/55',
    titleColor: '#C24D1D',
  },
  sky: {
    canvas: 'bg-gradient-to-br from-[#F2F8FF] via-[#EEF6FD] to-[#F5F2FC]',
    blob1: 'bg-[#CFE7FE]/60',
    blob2: 'bg-[#E5DCFA]/55',
    titleColor: '#1E5494',
  },
  mint: {
    canvas: 'bg-gradient-to-br from-[#F1FBF7] via-[#EDF8F4] to-[#F4F5FD]',
    blob1: 'bg-[#C8EEDF]/60',
    blob2: 'bg-[#E1E4FA]/55',
    titleColor: '#1B6B58',
  },
  lavender: {
    canvas: 'bg-gradient-to-br from-[#F7F3FD] via-[#F2EEF9] to-[#FDF2F5]',
    blob1: 'bg-[#E1D4F9]/60',
    blob2: 'bg-[#FADCE6]/55',
    titleColor: '#5B398C',
  },
  butter: {
    canvas: 'bg-gradient-to-br from-[#FFFDF2] via-[#FEF7E4] to-[#F7F2FA]',
    blob1: 'bg-[#FCEAB8]/60',
    blob2: 'bg-[#E9E0F7]/55',
    titleColor: '#B45309',
  },
};

function loadCompletedTopics(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveCompletedTopics(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function AccentIcon({ kind }: { kind?: IllustratedDialogueLine['accentEmoji'] }) {
  if (!kind) return null;
  switch (kind) {
    case 'heart':
      return <Heart className="inline w-4 h-4 text-rose-500 fill-rose-500 ml-1.5 -mt-0.5 shrink-0" />;
    case 'smile':
      return <Smile className="inline w-4 h-4 text-amber-500 ml-1.5 -mt-0.5 shrink-0" />;
    case 'star':
      return <Star className="inline w-4 h-4 text-amber-500 fill-amber-400 ml-1.5 -mt-0.5 shrink-0" />;
    case 'coffee':
      return <Coffee className="inline w-4 h-4 text-amber-800 ml-1.5 -mt-0.5 shrink-0" />;
    case 'plane':
      return <Plane className="inline w-4 h-4 text-sky-600 ml-1.5 -mt-0.5 shrink-0" />;
    case 'sparkles':
      return <Sparkles className="inline w-4 h-4 text-amber-500 ml-1.5 -mt-0.5 shrink-0" />;
    case 'check':
      return <CheckCircle2 className="inline w-4 h-4 text-emerald-600 ml-1.5 -mt-0.5 shrink-0" />;
    case 'wave':
      return <Hand className="inline w-4 h-4 text-amber-500 ml-1.5 -mt-0.5 shrink-0" />;
    case 'sun':
      return <Sun className="inline w-4 h-4 text-amber-500 ml-1.5 -mt-0.5 shrink-0" />;
    case 'thumbsup':
      return <ThumbsUp className="inline w-4 h-4 text-sky-600 ml-1.5 -mt-0.5 shrink-0" />;
    default:
      return null;
  }
}

/** Splits an English sentence into plain text and clickable warm-orange underlined idioms. */
function renderHighlightedText(
  text: string,
  phrases: string[] | undefined,
  onClickPhrase: (phrase: string) => void
) {
  if (!phrases || phrases.length === 0) return text;
  const escaped = phrases
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return text;

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    const matched = phrases.find((p) => p.toLowerCase() === part.toLowerCase());
    if (!matched) return <span key={idx}>{part}</span>;
    return (
      <button
        key={idx}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClickPhrase(matched);
        }}
        title="Nhấn để xem nghĩa & phát âm cụm từ"
        className="font-extrabold text-[#D96B1F] underline decoration-[3px] decoration-[#EA8A3C] underline-offset-[4px] hover:bg-[#FDE9D2] rounded px-0.5 transition-colors cursor-pointer text-left inline"
      >
        {part}
      </button>
    );
  });
}

export function IllustratedDialoguesPage() {
  const [category, setCategory] = useState<DialogueCategoryId>('all');
  const [search, setSearch] = useState('');
  const [activeTopicId, setActiveTopicId] = useState<string>(ILLUSTRATED_DIALOGUES[0].id);
  const [accent, setAccent] = useState<SpeechAccent>('en-US');
  const [showTranslations, setShowTranslations] = useState(true);
  const [revealedViIds, setRevealedViIds] = useState<Record<string, boolean>>({});
  const [roleplayMode, setRoleplayMode] = useState<RoleplayMode>('none');
  const [revealedRoleIds, setRevealedRoleIds] = useState<Record<string, boolean>>({});
  const [activeGloss, setActiveGloss] = useState<{ lineId: string; item: DialogueHighlightPhrase } | null>(null);
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>(loadCompletedTopics);

  // Full-dialogue playback state
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const [speakingLineId, setSpeakingLineId] = useState<string | null>(null);
  const playTokenRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);

  const filteredTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ILLUSTRATED_DIALOGUES.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.titleVi.toLowerCase().includes(q) ||
        t.titleEn.toLowerCase().includes(q) ||
        t.descriptionVi.toLowerCase().includes(q) ||
        t.highlights.some(
          (h) => h.phrase.toLowerCase().includes(q) || h.meaningVi.toLowerCase().includes(q)
        )
      );
    });
  }, [category, search]);

  const activeTopic = useMemo(
    () =>
      ILLUSTRATED_DIALOGUES.find((t) => t.id === activeTopicId) ??
      filteredTopics[0] ??
      ILLUSTRATED_DIALOGUES[0],
    [activeTopicId, filteredTopics]
  );

  const activeIndex = useMemo(
    () => ILLUSTRATED_DIALOGUES.findIndex((t) => t.id === activeTopic.id),
    [activeTopic.id]
  );

  const completedCount = useMemo(
    () => ILLUSTRATED_DIALOGUES.filter((t) => completedMap[t.id]).length,
    [completedMap]
  );

  const sceneTheme = SCENE_BG_MAP[activeTopic.sceneTheme];

  const stopAllPlayback = () => {
    playTokenRef.current += 1;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    setIsPlayingAll(false);
    setSpeakingLineId(null);
    stopSpeaking();
  };

  useEffect(() => {
    if (!isPlayingAll || !speakingLineId) return;
    const el = document.getElementById(`dlg-line-${speakingLineId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isPlayingAll, speakingLineId]);

  useEffect(() => {
    return () => {
      playTokenRef.current += 1;
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
      }
      stopSpeaking();
    };
  }, []);

  const handleSelectTopic = (topicId: string) => {
    stopAllPlayback();
    setActiveTopicId(topicId);
    setActiveGloss(null);
    setRevealedViIds({});
    setRevealedRoleIds({});
  };

  const handlePlayAll = () => {
    if (isPlayingAll) {
      stopAllPlayback();
      return;
    }
    stopAllPlayback();
    const myToken = playTokenRef.current;
    setIsPlayingAll(true);

    const playStep = (idx: number) => {
      if (playTokenRef.current !== myToken) return;
      if (idx >= activeTopic.lines.length) {
        setIsPlayingAll(false);
        setSpeakingLineId(null);
        return;
      }
      const line = activeTopic.lines[idx];
      setSpeakingLineId(line.id);
      speakEnglish(line.en, {
        accent,
        rate: line.speaker === 'left' ? 0.94 : 0.98,
        onEnd: () => {
          if (playTokenRef.current !== myToken) return;
          pauseTimerRef.current = window.setTimeout(() => playStep(idx + 1), 420);
        },
      });
    };

    playStep(0);
  };

  const handlePlaySingleLine = (line: IllustratedDialogueLine, rate = 0.95) => {
    stopAllPlayback();
    const myToken = playTokenRef.current;
    setSpeakingLineId(line.id);
    speakEnglish(line.en, {
      accent,
      rate,
      onEnd: () => {
        if (playTokenRef.current === myToken) {
          setSpeakingLineId(null);
        }
      },
    });
  };

  const handleClickHighlight = (lineId: string, rawPhrase: string) => {
    const matched = activeTopic.highlights.find(
      (h) => h.phrase.toLowerCase() === rawPhrase.toLowerCase()
    );
    if (!matched) {
      speakEnglish(rawPhrase, { accent, rate: 0.9 });
      return;
    }
    setActiveGloss((prev) =>
      prev && prev.lineId === lineId && prev.item.phrase === matched.phrase
        ? null
        : { lineId, item: matched }
    );
    speakEnglish(matched.phrase, { accent, rate: 0.9 });
  };

  const toggleCompleted = (topicId: string) => {
    setCompletedMap((prev) => {
      const next = { ...prev, [topicId]: !prev[topicId] };
      saveCompletedTopics(next);
      return next;
    });
  };

  const isTopicCompleted = Boolean(completedMap[activeTopic.id]);
  const activeSpeakerSide: 'left' | 'right' | null = useMemo(() => {
    if (!speakingLineId) return null;
    return activeTopic.lines.find((l) => l.id === speakingLineId)?.speaker ?? null;
  }, [activeTopic.lines, speakingLineId]);

  return (
    <div className="space-y-6">
      {/* Intro & Controls Header */}
      <section className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
              <Users className="w-3.5 h-3.5" />
              <span>HỘI THOẠI GIAO TIẾP MINH HỌA · {ILLUSTRATED_DIALOGUES.length} CHỦ ĐỀ THỰC TẾ</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Hội thoại tiếng Anh theo chủ đề có hình ảnh trực quan
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Bao phủ đầy đủ chủ đề đời sống hàng ngày, ẩm thực, mua sắm, sức khỏe, du lịch, học đường và công sở.
              Chạm vào cụm từ <span className="font-bold text-[#D96B1F] underline decoration-2">gạch chân màu cam</span> trong bong bóng chat để xem nghĩa, phiên âm IPA và nghe phát âm.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-4 py-2.5 text-center">
              <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {completedCount}/{ILLUSTRATED_DIALOGUES.length}
              </div>
              <div className="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-400">
                Đã luyện xong
              </div>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(['en-US', 'en-GB'] as const).map((ac) => (
                <button
                  key={ac}
                  type="button"
                  onClick={() => setAccent(ac)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    accent === ac
                      ? 'bg-[#FF6B00] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {ac === 'en-US' ? 'Giọng Mỹ' : 'Giọng Anh'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="flex flex-col md:flex-row gap-3 pt-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm chủ đề hoặc cụm từ (ví dụ: coffee, airport, sister...)"
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DIALOGUE_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF6B00] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat.labelVi}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Illustrated Chat Storyboard (Styled after uploaded pastel comic chat) */}
      <section className="space-y-4">
        <div
          className={`relative overflow-clip rounded-[28px] border-2 border-[#EED9DE] shadow-[0_14px_38px_-18px_rgba(91,58,41,0.22)] p-5 sm:p-8 lg:p-10 ${sceneTheme.canvas}`}
        >
          {/* Decorative soft corner blobs (zero watermarks!) */}
          <div
            className={`pointer-events-none absolute -bottom-16 -left-16 w-52 h-52 rounded-full blur-2xl ${sceneTheme.blob1}`}
          />
          <div
            className={`pointer-events-none absolute -top-12 -right-12 w-56 h-56 rounded-full blur-2xl ${sceneTheme.blob2}`}
          />

          {/* Decorative subtle wave line top-left */}
          <svg
            viewBox="0 0 120 26"
            className="pointer-events-none absolute top-5 left-6 w-24 h-6 opacity-45 hidden sm:block"
            aria-hidden="true"
          >
            <path
              d="M2,14 Q28,2 56,14 T118,12"
              fill="none"
              stroke="#E7A7B4"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </svg>

          {/* Header Pill Title */}
          <div className="relative z-10 flex flex-col items-center gap-2 mb-6 sm:mb-8">
            <div className="inline-flex items-center gap-2 px-7 sm:px-10 py-2.5 sm:py-3 rounded-full bg-white shadow-[0_8px_22px_-8px_rgba(70,45,65,0.22)] border border-white/90">
              <h3
                className="text-lg sm:text-2xl lg:text-3xl font-black tracking-wide uppercase text-center"
                style={{ color: sceneTheme.titleColor }}
              >
                {activeTopic.titleEn}
              </h3>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-[#5C445D]">
              <span className="px-2.5 py-0.5 rounded-full bg-white/80 border border-[#DFD2E6]">
                {activeTopic.level} · {activeTopic.categoryLabelVi}
              </span>
              <span className="text-[#4F3752]">{activeTopic.titleVi}</span>
            </div>
          </div>

          {/* Mobile paired character header */}
          <div className="relative z-10 flex items-end justify-between gap-4 mb-5 lg:hidden px-2">
            <DialogueCharacterAvatar
              preset={activeTopic.leftChar.avatar}
              name={activeTopic.leftChar.name}
              nameColor={activeTopic.leftChar.nameColor}
              side="left"
              isSpeaking={activeSpeakerSide === 'left'}
            />
            <div className="text-center text-[11px] font-semibold text-[#6E566E] pb-3">
              Chạm từng câu để nghe
            </div>
            <DialogueCharacterAvatar
              preset={activeTopic.rightChar.avatar}
              name={activeTopic.rightChar.name}
              nameColor={activeTopic.rightChar.nameColor}
              side="right"
              isSpeaking={activeSpeakerSide === 'right'}
            />
          </div>

          {/* Desktop flanked layout: Left Character | Staggered Speech Bubbles | Right Character */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[120px_1fr_120px] gap-4 lg:gap-6 items-start">
            {/* Desktop Left Character */}
            <div className="hidden lg:flex flex-col items-center pt-1 sticky top-24">
              <DialogueCharacterAvatar
                preset={activeTopic.leftChar.avatar}
                name={activeTopic.leftChar.name}
                nameColor={activeTopic.leftChar.nameColor}
                side="left"
                isSpeaking={activeSpeakerSide === 'left'}
              />
            </div>

            {/* Speech Bubbles Flow */}
            <div className="space-y-4 sm:space-y-5">
              {activeTopic.lines.map((line) => {
                const isLeft = line.speaker === 'left';
                const isActive = speakingLineId === line.id;
                const isRoleHidden =
                  roleplayMode === line.speaker && !revealedRoleIds[line.id];
                const isViVisible =
                  showTranslations || Boolean(revealedViIds[line.id]);
                const glossForThisLine =
                  activeGloss && activeGloss.lineId === line.id ? activeGloss.item : null;

                return (
                  <div
                    key={line.id}
                    id={`dlg-line-${line.id}`}
                    className={`flex flex-col scroll-mt-24 ${isLeft ? 'items-start' : 'items-end'}`}
                  >
                    <div
                      className={`relative max-w-[94%] sm:max-w-[82%] rounded-2xl px-5 py-3.5 sm:px-6 sm:py-4 transition-all ${
                        isLeft
                          ? 'bg-[#FDF6E7] border-[1.5px] border-[#E7D4AE] text-[#35263B]'
                          : 'bg-[#EFEAF8] border-[1.5px] border-[#CFC2E6] text-[#35263B]'
                      } ${
                        isActive
                          ? 'ring-4 ring-[#FF6B00]/28 shadow-[0_10px_24px_-12px_rgba(255,107,0,0.45)] scale-[1.01]'
                          : 'shadow-[0_6px_16px_-10px_rgba(55,35,60,0.2)]'
                      }`}
                    >
                      {/* Speech bubble pointer tail */}
                      {isLeft ? (
                        <span
                          className="absolute -left-[9px] top-5 w-4 h-4 bg-[#FDF6E7] border-l-[1.5px] border-b-[1.5px] border-[#E7D4AE] rotate-45"
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          className="absolute -right-[9px] top-5 w-4 h-4 bg-[#EFEAF8] border-r-[1.5px] border-t-[1.5px] border-[#CFC2E6] rotate-45"
                          aria-hidden="true"
                        />
                      )}

                      {/* Speaker mini tag (mobile clarity) */}
                      <div className="flex items-center justify-between gap-3 mb-1">
                        <span
                          className="text-[10px] font-black uppercase tracking-wider"
                          style={{
                            color: isLeft
                              ? activeTopic.leftChar.nameColor
                              : activeTopic.rightChar.nameColor,
                          }}
                        >
                          {isLeft ? activeTopic.leftChar.name : activeTopic.rightChar.name}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePlaySingleLine(line, 0.95)}
                            title="Nghe câu này"
                            className="p-1 rounded-md hover:bg-black/8 text-[#634B69] transition-colors cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePlaySingleLine(line, 0.72)}
                            title="Nghe chậm"
                            className="px-1.5 py-0.5 rounded-md hover:bg-black/8 text-[10px] font-bold text-[#634B69] transition-colors cursor-pointer"
                          >
                            0.7x
                          </button>
                        </div>
                      </div>

                      {/* Dialogue Text or Roleplay Mask */}
                      {isRoleHidden ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedRoleIds((prev) => ({ ...prev, [line.id]: true }))
                          }
                          className="w-full py-2 px-3 rounded-xl bg-white/75 border border-dashed border-[#C7B3D6] text-xs sm:text-sm font-bold text-[#6C4D7E] hover:bg-white transition-colors cursor-pointer text-left"
                        >
                          Lượt nói của bạn ({isLeft ? activeTopic.leftChar.name : activeTopic.rightChar.name}) — Thử nói thành tiếng rồi nhấn để xem đáp án!
                        </button>
                      ) : (
                        <p className="text-[15px] sm:text-[17px] font-bold leading-relaxed text-[#38273E]">
                          {renderHighlightedText(line.en, line.highlightPhrases, (p) =>
                            handleClickHighlight(line.id, p)
                          )}
                          <AccentIcon kind={line.accentEmoji} />
                        </p>
                      )}

                      {/* Vietnamese translation */}
                      {!isRoleHidden && (
                        isViVisible ? (
                          <p className="text-xs sm:text-[13px] text-[#6A5770] mt-1.5 pt-1.5 border-t border-black/8 leading-relaxed">
                            {line.vi}
                          </p>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedViIds((prev) => ({ ...prev, [line.id]: true }))
                            }
                            className="mt-1.5 text-[11px] font-bold text-[#D96B1F] underline underline-offset-2 cursor-pointer"
                          >
                            Xem nghĩa tiếng Việt
                          </button>
                        )
                      )}
                    </div>

                    {/* Inline gloss popover when user clicks an underlined orange phrase */}
                    {glossForThisLine && (
                      <div className="mt-2 max-w-[90%] sm:max-w-[75%] rounded-xl bg-white border border-[#F2C399] shadow-md px-3.5 py-2.5 flex items-center justify-between gap-3 text-left">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-[#C25210]">
                              {glossForThisLine.phrase}
                            </span>
                            <span className="text-[11px] font-mono text-sky-700">
                              {glossForThisLine.ipa}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 font-medium">
                            {glossForThisLine.meaningVi}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            speakEnglish(glossForThisLine.phrase, { accent, rate: 0.88 })
                          }
                          className="p-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white shrink-0 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Right Character */}
            <div className="hidden lg:flex flex-col items-center pt-1 sticky top-24">
              <DialogueCharacterAvatar
                preset={activeTopic.rightChar.avatar}
                name={activeTopic.rightChar.name}
                nameColor={activeTopic.rightChar.nameColor}
                side="right"
                isSpeaking={activeSpeakerSide === 'right'}
              />
            </div>
          </div>

          {/* Storyboard Interactive Controls Bar */}
          <div className="relative z-10 mt-7 pt-5 border-t border-black/8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePlayAll}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer ${
                  isPlayingAll
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white'
                }`}
              >
                {isPlayingAll ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Dừng nghe</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Nghe toàn bộ hội thoại</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowTranslations((v) => !v);
                  setRevealedViIds({});
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white border border-[#DFD2E6] text-xs font-bold text-[#4A3551] transition-colors cursor-pointer"
              >
                {showTranslations ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showTranslations ? 'Ẩn dịch Việt' : 'Hiện dịch Việt'}</span>
              </button>

              <div className="inline-flex items-center p-1 rounded-xl bg-white/85 border border-[#DFD2E6] gap-0.5 text-[11px] font-bold">
                {(
                  [
                    { id: 'none', label: 'Xem hết' },
                    { id: 'left', label: `Đóng vai ${activeTopic.leftChar.name}` },
                    { id: 'right', label: `Đóng vai ${activeTopic.rightChar.name}` },
                  ] as const
                ).map((rp) => (
                  <button
                    key={rp.id}
                    type="button"
                    onClick={() => {
                      setRoleplayMode(rp.id);
                      setRevealedRoleIds({});
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      roleplayMode === rp.id
                        ? 'bg-[#5B3E78] text-white'
                        : 'text-[#5B4563] hover:bg-[#EFEAF8]'
                    }`}
                  >
                    {rp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleCompleted(activeTopic.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  isTopicCompleted
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white/90 text-[#4A3551] border-[#DFD2E6] hover:bg-emerald-50 hover:text-emerald-700'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isTopicCompleted ? 'Đã luyện xong' : 'Đánh dấu hoàn thành'}</span>
              </button>

              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => handleSelectTopic(ILLUSTRATED_DIALOGUES[activeIndex - 1].id)}
                className="p-2 rounded-xl bg-white/90 hover:bg-white border border-[#DFD2E6] text-[#4A3551] disabled:opacity-40 cursor-pointer"
                title="Chủ đề trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={activeIndex >= ILLUSTRATED_DIALOGUES.length - 1}
                onClick={() => handleSelectTopic(ILLUSTRATED_DIALOGUES[activeIndex + 1].id)}
                className="p-2 rounded-xl bg-white/90 hover:bg-white border border-[#DFD2E6] text-[#4A3551] disabled:opacity-40 cursor-pointer"
                title="Chủ đề tiếp theo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Key Expressions Breakdown Card */}
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono font-bold text-[#D94E00] dark:text-[#FF8524]">
                CỤM TỪ &amp; MẪU CÂU GHI NHỚ · {activeTopic.titleEn}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                {activeTopic.descriptionVi}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {activeTopic.highlights.map((h) => (
              <div
                key={h.phrase}
                className="rounded-xl bg-amber-50/70 dark:bg-slate-950/75 border border-amber-200/80 dark:border-slate-800 p-3.5 flex flex-col gap-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#C25210] dark:text-[#FF9A3C] underline decoration-2 decoration-[#EA8A3C]/70 underline-offset-4">
                    {h.phrase}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakEnglish(h.phrase, { accent, rate: 0.9 })}
                    className="p-1.5 rounded-lg bg-[#FF6B00]/15 hover:bg-[#FF6B00] text-[#D94E00] dark:text-[#FF8524] hover:text-white transition-colors shrink-0 cursor-pointer"
                    title="Nghe cụm từ"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-[11px] font-mono text-sky-700 dark:text-sky-400">{h.ipa}</span>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                  {h.meaningVi}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Topic Selector Gallery */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
            Chọn chủ đề hội thoại ({filteredTopics.length})
          </h3>
        </div>

        {filteredTopics.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Không tìm thấy chủ đề phù hợp. Thử từ khóa khác nhé!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {filteredTopics.map((topic) => {
              const isSelected = topic.id === activeTopic.id;
              const isDone = Boolean(completedMap[topic.id]);
              const theme = SCENE_BG_MAP[topic.sceneTheme];
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    handleSelectTopic(topic.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`text-left rounded-2xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
                    isSelected
                      ? 'border-[#FF6B00] ring-2 ring-[#FF6B00]/30 shadow-md'
                      : 'border-slate-200 dark:border-slate-800 hover:border-[#FF6B00]/60 bg-white dark:bg-slate-900'
                  }`}
                >
                  {/* Mini pastel preview band */}
                  <div className={`px-3.5 py-3 flex items-center justify-between ${theme.canvas}`}>
                    <span
                      className="text-[11px] font-black tracking-wide uppercase truncate"
                      style={{ color: theme.titleColor }}
                    >
                      {topic.titleEn}
                    </span>
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/85 text-slate-700 shrink-0">
                        {topic.level}
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 bg-white dark:bg-slate-900 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                        {topic.titleVi}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {topic.descriptionVi}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <span>
                        {topic.leftChar.name} &amp; {topic.rightChar.name}
                      </span>
                      <span className="text-[#D94E00] dark:text-[#FF8524]">
                        {topic.lines.length} câu
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
