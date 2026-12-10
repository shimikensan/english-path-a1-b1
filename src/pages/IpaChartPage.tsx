import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Ear,
  RotateCcw,
  Search,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  IPA_CHART_DATA,
  type IpaGroup,
  type IpaSoundItem,
} from '../data/ipaCatalog';
import { shuffleArray } from '../utils/helpers';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';

type PageMode = 'chart' | 'guide' | 'quiz';
type ChartFilter = 'all' | IpaGroup | 'unmastered';

interface QuizRound {
  target: IpaSoundItem;
  exampleWord: string;
  exampleIpa: string;
  exampleMeaningVi: string;
  options: IpaSoundItem[];
}

const STORAGE_PREFIX = 'pilot_ipa_mastered_v1_';

function loadMasteredIds(uid: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    return [];
  }
}

function saveMasteredIds(uid: string, ids: string[]): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${uid || 'guest'}`, JSON.stringify(ids));
  } catch {
    // Ignore storage quota issues
  }
}

function createQuizRound(pool: IpaSoundItem[], previousId?: string): QuizRound {
  const candidates = pool.length > 1 && previousId ? pool.filter((s) => s.id !== previousId) : pool;
  const target = candidates[Math.floor(Math.random() * candidates.length)] || IPA_CHART_DATA[0];
  const example =
    target.examples[Math.floor(Math.random() * target.examples.length)] || target.examples[0];

  // Prefer distractors from the same group (vowels vs consonants) for better ear training
  const sameGroup = IPA_CHART_DATA.filter((s) => s.id !== target.id && s.group === target.group);
  const otherGroup = IPA_CHART_DATA.filter((s) => s.id !== target.id && s.group !== target.group);
  const distractors = [...shuffleArray(sameGroup), ...shuffleArray(otherGroup)].slice(0, 3);

  return {
    target,
    exampleWord: example.word,
    exampleIpa: example.ipa,
    exampleMeaningVi: example.meaningVi,
    options: shuffleArray([target, ...distractors]),
  };
}

export function IpaChartPage() {
  const { profile, firebaseUser } = useApp();
  const userKey = profile?.uid || firebaseUser?.uid || 'guest';

  const [mode, setMode] = useState<PageMode>('chart');
  const [filter, setFilter] = useState<ChartFilter>('all');
  const [search, setSearch] = useState('');
  const [accent, setAccent] = useState<SpeechAccent>('en-US');
  const [slowSpeed, setSlowSpeed] = useState<boolean>(true);
  const [selectedId, setSelectedId] = useState<string>(IPA_CHART_DATA[0].id);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [masteredIds, setMasteredIds] = useState<string[]>(() => loadMasteredIds(userKey));

  // Listening Quiz state
  const [quizScope, setQuizScope] = useState<'all' | 'vowels' | 'consonants'>('all');
  const [quizRound, setQuizRound] = useState<QuizRound>(() => createQuizRound(IPA_CHART_DATA));
  const [quizPickedId, setQuizPickedId] = useState<string | null>(null);
  const [quizShowHint, setQuizShowHint] = useState<boolean>(false);
  const [quizStats, setQuizStats] = useState({ correct: 0, total: 0, streak: 0 });

  useEffect(() => {
    setMasteredIds(loadMasteredIds(userKey));
  }, [userKey]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const masteredSet = useMemo(() => new Set(masteredIds), [masteredIds]);
  const masteredCount = masteredIds.length;
  const totalCount = IPA_CHART_DATA.length;
  const masteryPct = Math.round((masteredCount / totalCount) * 100);

  const selectedSound = useMemo(
    () => IPA_CHART_DATA.find((item) => item.id === selectedId) || IPA_CHART_DATA[0],
    [selectedId]
  );

  const speechRate = slowSpeed ? 0.68 : 0.92;

  const playAudio = useCallback(
    (text: string, key: string, customRate?: number) => {
      setSpeakingKey(key);
      speakEnglish(text, {
        accent,
        rate: customRate ?? speechRate,
        onEnd: () => {
          setSpeakingKey((prev) => (prev === key ? null : prev));
        },
      });
    },
    [accent, speechRate]
  );

  const toggleMastered = useCallback(
    (id: string) => {
      setMasteredIds((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
        saveMasteredIds(userKey, next);
        return next;
      });
    },
    [userKey]
  );

  const handleSelectSound = useCallback(
    (item: IpaSoundItem) => {
      setSelectedId(item.id);
      playAudio(item.anchorWord, `tile-${item.id}`);
    },
    [playAudio]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return IPA_CHART_DATA.filter((item) => {
      if (filter === 'unmastered' && masteredSet.has(item.id)) return false;
      if (filter !== 'all' && filter !== 'unmastered' && item.group !== filter) return false;
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.nameVi.toLowerCase().includes(q) ||
        item.anchorWord.toLowerCase().includes(q) ||
        item.vietnameseCueVi.toLowerCase().includes(q) ||
        item.examples.some(
          (ex) =>
            ex.word.toLowerCase().includes(q) || ex.meaningVi.toLowerCase().includes(q)
        )
      );
    });
  }, [filter, search, masteredSet]);

  const groupedSections = useMemo(() => {
    const sections: {
      key: IpaGroup;
      title: string;
      subtitle: string;
      items: IpaSoundItem[];
    }[] = [
      {
        key: 'monophthong',
        title: 'Nguyên âm đơn (Monophthongs)',
        subtitle: '12 âm nền tảng gồm 7 nguyên âm ngắn và 5 nguyên âm dài có dấu "ː"',
        items: filteredItems.filter((i) => i.group === 'monophthong'),
      },
      {
        key: 'diphthong',
        title: 'Nguyên âm đôi (Diphthongs)',
        subtitle: '8 âm trượt liền mạch từ khẩu hình nguyên âm thứ nhất sang thứ hai',
        items: filteredItems.filter((i) => i.group === 'diphthong'),
      },
      {
        key: 'consonant',
        title: 'Phụ âm (Consonants)',
        subtitle: '24 phụ âm chia cặp Vô thanh (không rung cổ) và Hữu thanh (rung cổ họng)',
        items: filteredItems.filter((i) => i.group === 'consonant'),
      },
    ];
    return sections.filter((s) => s.items.length > 0);
  }, [filteredItems]);

  const selectedIndex = useMemo(
    () => IPA_CHART_DATA.findIndex((s) => s.id === selectedSound.id),
    [selectedSound.id]
  );

  const handleStepSound = (delta: number) => {
    const nextIdx = (selectedIndex + delta + IPA_CHART_DATA.length) % IPA_CHART_DATA.length;
    handleSelectSound(IPA_CHART_DATA[nextIdx]);
  };

  const getQuizPool = useCallback(
    (scope: 'all' | 'vowels' | 'consonants') => {
      if (scope === 'vowels') {
        return IPA_CHART_DATA.filter((s) => s.group === 'monophthong' || s.group === 'diphthong');
      }
      if (scope === 'consonants') {
        return IPA_CHART_DATA.filter((s) => s.group === 'consonant');
      }
      return IPA_CHART_DATA;
    },
    []
  );

  const startNextQuizRound = useCallback(
    (nextScope?: 'all' | 'vowels' | 'consonants') => {
      const scopeToUse = nextScope ?? quizScope;
      const pool = getQuizPool(scopeToUse);
      const next = createQuizRound(pool, quizRound.target.id);
      setQuizRound(next);
      setQuizPickedId(null);
      setQuizShowHint(false);
      playAudio(next.exampleWord, `quiz-${next.target.id}`);
    },
    [quizScope, getQuizPool, quizRound.target.id, playAudio]
  );

  const handleAnswerQuiz = (option: IpaSoundItem) => {
    if (quizPickedId !== null) return;
    setQuizPickedId(option.id);
    const isCorrect = option.id === quizRound.target.id;
    setQuizStats((prev) => ({
      correct: prev.correct + (isCorrect ? 1 : 0),
      total: prev.total + 1,
      streak: isCorrect ? prev.streak + 1 : 0,
    }));
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Audio Controls */}
      <section className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="text-[#D94E00] dark:text-[#FF8524]">Nền tảng phát âm chuẩn quốc tế</span>
              <span aria-hidden="true">·</span>
              <span>44 âm IPA tiếng Anh</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Đã nắm vững {masteredCount}/{totalCount} âm ({masteryPct}%)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Bảng phiên âm IPA cho người mới bắt đầu
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Nhấn vào từng ký hiệu để nghe phát âm mẫu, xem hướng dẫn đặt môi – lưỡi bằng tiếng Việt và so sánh các cặp âm dễ nhầm lẫn.
            </p>
          </div>

          {/* Accent & Speed Segmented Controls */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div
              className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
              role="group"
              aria-label="Chọn giọng đọc"
            >
              <button
                type="button"
                onClick={() => setAccent('en-US')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  accent === 'en-US'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Giọng Mỹ (US)
              </button>
              <button
                type="button"
                onClick={() => setAccent('en-GB')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  accent === 'en-GB'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Giọng Anh (UK)
              </button>
            </div>

            <div
              className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
              role="group"
              aria-label="Chọn tốc độ đọc"
            >
              <button
                type="button"
                onClick={() => setSlowSpeed(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  slowSpeed
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Đọc chậm
              </button>
              <button
                type="button"
                onClick={() => setSlowSpeed(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  !slowSpeed
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tốc độ chuẩn
              </button>
            </div>
          </div>
        </div>

        {/* Mastery Progress Bar */}
        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FF9A3C] rounded-full transition-all duration-300"
            style={{ width: `${masteryPct}%` }}
          />
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('chart')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'chart'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              Bảng 44 âm IPA
            </button>
            <button
              type="button"
              onClick={() => setMode('guide')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'guide'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Hướng dẫn nhập môn
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('quiz');
                playAudio(quizRound.exampleWord, `quiz-${quizRound.target.id}`);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'quiz'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Ear className="w-3.5 h-3.5" />
              Luyện nghe phân biệt âm
            </button>
          </div>

          {mode === 'chart' && (
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500/80" />
                Nguyên âm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-500/80" />
                Phụ âm vô thanh
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/80" />
                Phụ âm hữu thanh
              </span>
            </div>
          )}
        </div>
      </section>

      {/* ==================== MODE 1: INTERACTIVE 44-SOUND IPA CHART ==================== */}
      {mode === 'chart' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Search, Filter & Grouped IPA Matrix */}
          <div className="xl:col-span-7 space-y-5">
            {/* Search & Group Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm ký hiệu (vd: θ, æ), từ ví dụ (ship, think) hoặc nghĩa..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                />
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
                {(
                  [
                    { id: 'all', label: 'Tất cả (44)' },
                    { id: 'monophthong', label: 'Nguyên âm đơn (12)' },
                    { id: 'diphthong', label: 'Nguyên âm đôi (8)' },
                    { id: 'consonant', label: 'Phụ âm (24)' },
                    { id: 'unmastered', label: `Chưa thuộc (${totalCount - masteredCount})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      filter === item.id
                        ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grouped Sound Matrices */}
            {groupedSections.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Không tìm thấy âm IPA phù hợp
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hãy xóa từ khóa tìm kiếm hoặc chọn bộ lọc "Tất cả (44)".
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {groupedSections.map((section) => (
                  <section
                    key={section.key}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
                  >
                    <div className="space-y-0.5">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {section.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {section.subtitle}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                      {section.items.map((item) => {
                        const isSelected = selectedSound.id === item.id;
                        const isMastered = masteredSet.has(item.id);
                        const isPlaying = speakingKey === `tile-${item.id}`;

                        const accentDotClass =
                          item.group !== 'consonant'
                            ? 'bg-amber-500'
                            : item.voicing === 'voiceless'
                              ? 'bg-blue-500'
                              : 'bg-emerald-500';

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectSound(item)}
                            className={`relative min-h-[76px] p-2.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-1 focus-visible:outline-2 focus-visible:outline-[#FF6B00] ${
                              isSelected
                                ? 'bg-[#FF6B00] border-[#FF6B00] text-white shadow-md shadow-orange-500/20'
                                : 'bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white hover:border-[#FF6B00]/60 hover:bg-white dark:hover:bg-slate-900'
                            }`}
                          >
                            <span
                              className={`absolute top-2 left-2 w-2 h-2 rounded-full ${
                                isSelected ? 'bg-white/80' : accentDotClass
                              }`}
                              aria-hidden="true"
                            />
                            {isMastered && (
                              <Check
                                className={`w-3.5 h-3.5 absolute top-1.5 right-1.5 ${
                                  isSelected ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                                aria-label="Đã nắm vững"
                              />
                            )}
                            <span
                              className={`text-xl font-bold font-mono tracking-tight ${
                                isPlaying ? 'scale-110 transition-transform' : ''
                              }`}
                            >
                              {item.symbol}
                            </span>
                            <span
                              className={`text-[11px] font-medium truncate max-w-full ${
                                isSelected ? 'text-orange-100' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {item.anchorWord}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Sticky Articulation Coach Panel */}
          <aside className="xl:col-span-5 xl:sticky xl:top-6 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
            {/* Sound Header & Prev/Next Controls */}
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span className="text-blue-600 dark:text-blue-400">
                    {selectedSound.subGroupLabelVi}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedSound.voicing === 'voiceless'
                      ? 'Vô thanh (không rung cổ)'
                      : 'Hữu thanh (rung cổ họng)'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Âm {selectedIndex + 1}/{totalCount}
                  </span>
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl font-extrabold font-mono text-slate-900 dark:text-white">
                    /{selectedSound.symbol}/
                  </span>
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                    {selectedSound.nameVi}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStepSound(-1)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Âm trước"
                  title="Âm trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepSound(1)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Âm tiếp theo"
                  title="Âm tiếp theo"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Primary Audio & Mastery Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  playAudio(selectedSound.anchorWord, `hero-${selectedSound.id}`)
                }
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#FF6B00] hover:bg-[#E55900] text-white rounded-xl text-xs sm:text-sm font-bold transition-colors shadow-sm"
              >
                <Volume2 className="w-4 h-4" />
                Nghe mẫu: "{selectedSound.anchorWord}"
              </button>
              <button
                type="button"
                onClick={() => toggleMastered(selectedSound.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                  masteredSet.has(selectedSound.id)
                    ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {masteredSet.has(selectedSound.id) ? 'Đã nắm vững' : 'Đánh dấu đã thuộc'}
              </button>
            </div>

            {/* Mouth & Tongue Articulation Guide */}
            <div className="space-y-3 pt-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Cách đặt khẩu hình & phát âm
              </h4>
              <dl className="space-y-2.5 text-xs sm:text-sm">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800">
                  <dt className="font-bold text-slate-900 dark:text-white mb-0.5">
                    Khẩu hình môi & hơi thở
                  </dt>
                  <dd className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {selectedSound.mouthTipVi}
                  </dd>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800">
                  <dt className="font-bold text-slate-900 dark:text-white mb-0.5">
                    Vị trí lưỡi & dây thanh
                  </dt>
                  <dd className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {selectedSound.tongueTipVi}
                  </dd>
                </div>
                <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/60">
                  <dt className="font-bold text-blue-900 dark:text-blue-200 mb-0.5">
                    Mẹo nhớ cho người Việt
                  </dt>
                  <dd className="text-blue-800 dark:text-blue-300 leading-relaxed">
                    {selectedSound.vietnameseCueVi}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Chữ cái thường gặp:{' '}
                </span>
                {selectedSound.commonSpellings.join(' · ')}
              </p>
            </div>

            {/* Minimal Pair Comparison (When applicable) */}
            {selectedSound.minimalPair && (
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <h4 className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    So sánh cặp âm dễ nhầm
                  </h4>
                  <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                    /{selectedSound.symbol}/ vs /{selectedSound.minimalPair.contrastSymbol}/
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      playAudio(selectedSound.minimalPair!.wordA, `pair-a-${selectedSound.id}`)
                    }
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-[#FF6B00] text-left transition-colors space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {selectedSound.minimalPair.wordA}
                      </span>
                      <Volume2 className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                    </div>
                    <div className="text-xs font-mono text-blue-600 dark:text-blue-400">
                      {selectedSound.minimalPair.ipaA}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {selectedSound.minimalPair.meaningA}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      playAudio(selectedSound.minimalPair!.wordB, `pair-b-${selectedSound.id}`)
                    }
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-500 text-left transition-colors space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {selectedSound.minimalPair.wordB}
                      </span>
                      <Volume2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    </div>
                    <div className="text-xs font-mono text-blue-600 dark:text-blue-400">
                      {selectedSound.minimalPair.ipaB}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {selectedSound.minimalPair.meaningB}
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Example Words */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Từ vựng luyện đọc (nhấn để nghe)
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {selectedSound.examples.map((ex) => {
                  const key = `ex-${selectedSound.id}-${ex.word}`;
                  const active = speakingKey === key;
                  return (
                    <button
                      key={ex.word}
                      type="button"
                      onClick={() => playAudio(ex.word, key)}
                      className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'border-[#FF6B00] bg-orange-50/60 dark:bg-orange-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-[#FF6B00]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {ex.word}
                        </div>
                        <div className="text-xs font-mono text-blue-600 dark:text-blue-400 truncate">
                          {ex.ipa}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {ex.meaningVi}
                        </div>
                      </div>
                      <Volume2
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#FF6B00]' : 'text-slate-400'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Practice Sentence */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Câu mẫu luyện đọc liền mạch
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    playAudio(
                      selectedSound.practiceSentence.en,
                      `sentence-${selectedSound.id}`,
                      slowSpeed ? 0.78 : 0.94
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D94E00] dark:text-[#FF8524] hover:underline"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe cả câu
                </button>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 space-y-1">
                <p className="text-sm font-serif font-semibold text-slate-900 dark:text-white">
                  {selectedSound.practiceSentence.en}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedSound.practiceSentence.vi}
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== MODE 2: BEGINNER FOUNDATIONS GUIDE ==================== */}
      {mode === 'guide' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              01. Bảng phiên âm IPA là gì?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Tiếng Anh không đọc giống cách viết như tiếng Việt (ví dụ chữ <strong>a</strong> trong <em>cat</em>, <em>car</em>, <em>cake</em> đọc hoàn toàn khác nhau). Bảng phiên âm quốc tế <strong>IPA (International Phonetic Alphabet)</strong> dùng <strong>44 ký hiệu chuẩn</strong> đặt trong dấu gạch chéo <code className="font-mono text-blue-600 dark:text-blue-400">/ ... /</code> giúp bạn nhìn từ điển là đọc đúng ngay bất kỳ từ nào.
            </p>
            <div className="grid grid-cols-3 gap-3 pt-2 text-center">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-xl font-extrabold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                  12
                </div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-0.5">
                  Nguyên âm đơn
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  7 ngắn · 5 dài
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-xl font-extrabold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                  8
                </div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-0.5">
                  Nguyên âm đôi
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ghép 2 nguyên âm
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-xl font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
                  24
                </div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-0.5">
                  Phụ âm
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Vô thanh & Hữu thanh
                </div>
              </div>
            </div>
          </article>

          <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              02. Ba ký hiệu bắt buộc phải biết khi tra từ điển
            </h3>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-3">
                <span className="font-mono font-extrabold text-base text-[#D94E00] dark:text-[#FF8524] w-10 shrink-0 text-center">
                  ː
                </span>
                <div>
                  <strong className="text-slate-900 dark:text-white">Dấu hai chấm kéo dài âm:</strong>{' '}
                  Gặp dấu <code className="font-mono">ː</code> (như <code className="font-mono">/iː/, /uː/, /ɑː/</code>), hãy giữ khẩu hình và kéo dài âm gấp đôi nguyên âm ngắn.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono font-extrabold text-base text-blue-600 dark:text-blue-400 w-10 shrink-0 text-center">
                  ˈ
                </span>
                <div>
                  <strong className="text-slate-900 dark:text-white">Dấu phẩy trên (Trọng âm chính):</strong>{' '}
                  Âm tiết đứng ngay SAU dấu <code className="font-mono">ˈ</code> được đọc to, cao và rõ hơn. Ví dụ: <code className="font-mono">/ˈtiːtʃə/</code> nhấn vào <em>tea-</em>.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono font-extrabold text-base text-emerald-600 dark:text-emerald-400 w-10 shrink-0 text-center">
                  ˌ
                </span>
                <div>
                  <strong className="text-slate-900 dark:text-white">Dấu phẩy dưới (Trọng âm phụ):</strong>{' '}
                  Đọc mạnh vừa phải trong các từ dài nhiều âm tiết, nhẹ hơn trọng âm chính.
                </div>
              </li>
            </ul>
          </article>

          <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              03. Mẹo kiểm tra Phụ âm Vô thanh vs Hữu thanh bằng tay
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Hãy đặt nhẹ 2 ngón tay lên cổ họng khi phát âm:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-bold text-blue-600 dark:text-blue-400">
                  Phụ âm Vô thanh (Voiceless)
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Chỉ có luồng hơi thoát ra, cổ họng <strong>không rung</strong>. Ví dụ:{' '}
                  <span className="font-mono">/p, t, k, f, θ, s, ʃ, tʃ, h/</span>.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-bold text-emerald-600 dark:text-emerald-400">
                  Phụ âm Hữu thanh (Voiced)
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Dây thanh quản <strong>rung rõ dưới tay</strong>. Ví dụ:{' '}
                  <span className="font-mono">/b, d, ɡ, v, ð, z, ʒ, dʒ/</span> và tất cả nguyên âm.
                </p>
              </div>
            </div>
          </article>

          <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              04. Lộ trình 3 bước tự học IPA hiệu quả cho người mất gốc
            </h3>
            <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
              <li>
                <strong className="text-slate-900 dark:text-white">Bật chế độ "Đọc chậm":</strong>{' '}
                Mỗi ngày học 4–5 âm theo thứ tự Nguyên âm đơn → Nguyên âm đôi → Phụ âm.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">Luyện theo cặp tương phản:</strong>{' '}
                Bấm nghe luân phiên <em>sheep / ship</em>, <em>think / sink</em>, <em>pen / Ben</em> để tai quen sự khác biệt.
              </li>
              <li>
                <strong className="text-slate-900 dark:text-white">Đánh dấu & Kiểm tra nghe:</strong>{' '}
                Khi đọc chuẩn âm nào hãy bấm "Đánh dấu đã thuộc", rồi chuyển sang tab "Luyện nghe phân biệt âm" để kiểm tra phản xạ.
              </li>
            </ol>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setMode('chart')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FF6B00] hover:bg-[#E55900] text-white rounded-xl text-xs font-bold transition-colors"
              >
                Bắt đầu học 44 âm ngay
              </button>
            </div>
          </article>
        </div>
      )}

      {/* ==================== MODE 3: INTERACTIVE LISTENING QUIZ ==================== */}
      {mode === 'quiz' && (
        <section className="max-w-2xl mx-auto bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Luyện nghe nhận diện âm IPA
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nghe từ tiếng Anh và chọn đúng ký hiệu IPA xuất hiện trong từ đó.
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              <span>
                Đúng: <strong className="text-emerald-600 dark:text-emerald-400">{quizStats.correct}/{quizStats.total}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Chuỗi: <strong className="text-[#D94E00] dark:text-[#FF8524]">{quizStats.streak}</strong>
              </span>
            </div>
          </div>

          {/* Scope selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  { id: 'all', label: 'Tất cả 44 âm' },
                  { id: 'vowels', label: 'Chỉ nguyên âm (20)' },
                  { id: 'consonants', label: 'Chỉ phụ âm (24)' },
                ] as const
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setQuizScope(sc.id);
                    startNextQuizRound(sc.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    quizScope === sc.id
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setQuizShowHint((prev) => !prev)}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              {quizShowHint ? 'Ẩn gợi ý từ' : 'Hiện từ tiếng Anh gợi ý'}
            </button>
          </div>

          {/* Audio Prompt Card */}
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-center space-y-4">
            <button
              type="button"
              onClick={() => playAudio(quizRound.exampleWord, `quiz-${quizRound.target.id}`)}
              className="mx-auto inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#FF6B00] hover:bg-[#E55900] text-white rounded-2xl text-sm font-bold shadow-md transition-colors"
            >
              <Volume2 className="w-5 h-5" />
              Nghe từ mẫu ({slowSpeed ? 'Chậm' : 'Chuẩn'})
            </button>

            {(quizShowHint || quizPickedId !== null) && (
              <div className="space-y-1">
                <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {quizRound.exampleWord}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {quizPickedId !== null && (
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 mr-2">
                      {quizRound.exampleIpa}
                    </span>
                  )}
                  <span>{quizRound.exampleMeaningVi}</span>
                </div>
              </div>
            )}
          </div>

          {/* 4 IPA Choices */}
          <div className="grid grid-cols-2 gap-3">
            {quizRound.options.map((opt) => {
              const isPicked = quizPickedId === opt.id;
              const isCorrect = opt.id === quizRound.target.id;
              let cardStyle =
                'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-[#FF6B00] text-slate-900 dark:text-white';
              if (quizPickedId !== null) {
                if (isCorrect) {
                  cardStyle =
                    'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                } else if (isPicked) {
                  cardStyle =
                    'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                } else {
                  cardStyle =
                    'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-400 opacity-60';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={quizPickedId !== null}
                  onClick={() => handleAnswerQuiz(opt)}
                  className={`p-4 rounded-xl border text-center transition-all space-y-1 ${cardStyle}`}
                >
                  <div className="text-2xl font-extrabold font-mono">/{opt.symbol}/</div>
                  <div className="text-xs opacity-80">{opt.nameVi}</div>
                </button>
              );
            })}
          </div>

          {/* Feedback & Next Round */}
          {quizPickedId !== null && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-xs sm:text-sm">
                <div className="flex items-center gap-1.5 font-bold">
                  {quizPickedId === quizRound.target.id ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Chính xác! Từ "{quizRound.exampleWord}" chứa âm /{quizRound.target.symbol}/.
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span className="text-rose-700 dark:text-rose-400">
                        Chưa đúng — đáp án là /{quizRound.target.symbol}/ ({quizRound.target.nameVi}).
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {quizRound.target.vietnameseCueVi}
                </p>
              </div>

              <button
                type="button"
                onClick={() => startNextQuizRound()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#FF6B00] hover:bg-[#E55900] text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Câu tiếp theo
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
