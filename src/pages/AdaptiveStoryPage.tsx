import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LearnerCEFRLevel } from '../types';
import { playCorrectBeep } from '../utils/cockpitAudio';
import { loadPronunciationHistory } from '../utils/pronunciationScorer';
import {
  speakEnglish,
  speakEnglishWithWordTracking,
  stopSpeaking,
  type SpeechAccent,
  type WordTrackingSpeechController,
} from '../utils/speech';
import {
  collectLearnerWeakWords,
  type WeakWordCandidate,
  type WeakWordSource,
} from '../utils/weakWordSelector';

type CEFROption = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'ESP';
type GenreId =
  | 'daily_slice'
  | 'aviation_mission'
  | 'detective_mystery'
  | 'workplace_drama'
  | 'travel_adventure'
  | 'esp_operation';
type ToneId = 'engaging' | 'humorous' | 'suspenseful' | 'practical';
type SourceFilter = 'all' | Exclude<WeakWordSource, 'custom'>;
type WorkspaceTab = 'reader' | 'cloze' | 'comprehension';

interface AdaptiveParagraph {
  id: string;
  en: string;
  vi: string;
  targetWordsUsed: string[];
}

interface AdaptiveWordGlossary {
  word: string;
  ipa: string;
  meaningVi: string;
  contextNoteVi: string;
  collocationEn: string;
}

interface AdaptiveClozeItem {
  id: string;
  sentenceWithBlankEn: string;
  sentenceVi: string;
  options: [string, string, string, string];
  correctIndex: number;
  targetWord: string;
  explanationVi: string;
}

interface AdaptiveComprehensionItem {
  id: string;
  questionEn: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
}

interface AdaptiveCollocationMatch {
  phraseEn: string;
  meaningVi: string;
}

interface AdaptiveStoryPackage {
  id: string;
  createdAt: number;
  titleEn: string;
  titleVi: string;
  summaryVi: string;
  level: CEFROption;
  genre: GenreId;
  tone: ToneId;
  targetWords: string[];
  paragraphs: AdaptiveParagraph[];
  wordGlossary: AdaptiveWordGlossary[];
  clozeExercises: AdaptiveClozeItem[];
  comprehensionQuestions: AdaptiveComprehensionItem[];
  collocationMatches: AdaptiveCollocationMatch[];
  rewardClaimed?: boolean;
  bestDrillScorePercent?: number;
}

const LEVEL_OPTIONS: CEFROption[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'ESP'];
const PLAYBACK_RATES = [0.8, 0.95, 1.1] as const;

const GENRE_OPTIONS: Array<{ id: GenreId; labelVi: string; hintVi: string }> = [
  { id: 'daily_slice', labelVi: 'Đời sống thực tế', hintVi: 'Tình huống quen thuộc, dễ áp dụng' },
  { id: 'aviation_mission', labelVi: 'Nhiệm vụ Hàng không', hintVi: 'Buồng lái, sân bay, phi hành đoàn' },
  { id: 'detective_mystery', labelVi: 'Trinh thám kịch tính', hintVi: 'Manh mối thông minh, tình tiết bất ngờ' },
  { id: 'workplace_drama', labelVi: 'Công sở & Sự nghiệp', hintVi: 'Họp nhóm, thuyết trình, xử lý khủng hoảng' },
  { id: 'travel_adventure', labelVi: 'Du lịch khám phá', hintVi: 'Chuyến đi quốc tế, trải nghiệm văn hóa' },
  { id: 'esp_operation', labelVi: 'Chuyên ngành (ESP)', hintVi: 'An ninh, UAV/RF, kiểm nghiệm phòng Lab' },
];

const TONE_OPTIONS: Array<{ id: ToneId; labelVi: string }> = [
  { id: 'engaging', labelVi: 'Cuốn hút' },
  { id: 'humorous', labelVi: 'Hài hước' },
  { id: 'suspenseful', labelVi: 'Gay cấn' },
  { id: 'practical', labelVi: 'Thực tế' },
];

const SOURCE_LABELS: Record<SourceFilter, string> = {
  all: 'Tất cả ưu tiên',
  pronunciation: 'Phát âm yếu',
  favorite: 'Đã lưu',
  quiz_weak: 'Bài thi yếu',
  unlearned: 'Chưa thuộc',
};

const STORAGE_PREFIX = 'pilot_adaptive_stories_v1_';

function getHistoryKey(uid: string | null): string {
  return `${STORAGE_PREFIX}${uid || 'guest'}`;
}

function loadStoryHistory(uid: string | null): AdaptiveStoryPackage[] {
  try {
    const raw = window.localStorage.getItem(getHistoryKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveStoryHistory(uid: string | null, items: AdaptiveStoryPackage[]): void {
  try {
    window.localStorage.setItem(getHistoryKey(uid), JSON.stringify(items.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

function formatDateVi(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

/**
 * Matches whether a rendered token belongs to any target vocabulary word
 * (handles exact matches, plurals, -ed/-ing inflections, or words inside multi-word target phrases).
 */
function findMatchingTargetWord(tokenCore: string, targetWords: string[]): string | null {
  const clean = tokenCore.toLowerCase().replace(/^['’]+|['’]+$/g, '');
  if (clean.length < 2) return null;

  for (const target of targetWords) {
    const tLower = target.trim().toLowerCase();
    if (!tLower) continue;
    const parts = tLower.split(/\s+/);
    for (const part of parts) {
      if (part.length < 3) continue;
      if (clean === part) return target;
      if (
        clean.startsWith(part) &&
        clean.length <= part.length + 4 &&
        /^(s|es|ed|d|ing|er|est|ly|y|ies|ied)?$/.test(clean.slice(part.length))
      ) {
        return target;
      }
      // Handle trailing 'e' drop (e.g. mitigate -> mitigating)
      if (
        part.endsWith('e') &&
        part.length >= 4 &&
        clean.startsWith(part.slice(0, -1)) &&
        /^(ing|ed|er|est)$/.test(clean.slice(part.length - 1))
      ) {
        return target;
      }
      // Handle trailing 'y' -> 'ies'/'ied'
      if (
        part.endsWith('y') &&
        part.length >= 4 &&
        clean.startsWith(part.slice(0, -1)) &&
        /^(ies|ied|ier|iest)$/.test(clean.slice(part.length - 1))
      ) {
        return target;
      }
    }
  }
  return null;
}

function tokenizeEnglishParagraph(text: string): Array<{
  raw: string;
  prefix: string;
  core: string;
  suffix: string;
}> {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      const m = raw.match(/^([^A-Za-z0-9]*)([A-Za-z0-9'’-]+)([^A-Za-z0-9]*)$/);
      if (!m) return { raw, prefix: '', core: raw, suffix: '' };
      return { raw, prefix: m[1] || '', core: m[2] || raw, suffix: m[3] || '' };
    });
}

function shuffleList<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function AdaptiveStoryPage() {
  const {
    profile,
    firebaseUser,
    lessons,
    vocabMap,
    progressMap,
    quizResults,
    toggleVocabState,
    awardBonusGems,
    addToast,
    isOnline,
  } = useApp();

  const uid = profile?.uid || firebaseUser?.uid || null;
  const learnerLevel: LearnerCEFRLevel = profile?.currentLevel || 'A1';

  // --- WEAK WORDS RADAR STATE ---
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [customWords, setCustomWords] = useState<WeakWordCandidate[]>([]);
  const [customWordInput, setCustomWordInput] = useState('');
  const [customMeaningInput, setCustomMeaningInput] = useState('');
  const [selectedWordKeys, setSelectedWordKeys] = useState<string[]>([]);
  const hasAutoSelectedRef = useRef(false);

  // --- GENERATOR CONFIG STATE ---
  const [targetLevel, setTargetLevel] = useState<CEFROption>(learnerLevel);
  const [genre, setGenre] = useState<GenreId>('daily_slice');
  const [tone, setTone] = useState<ToneId>('engaging');
  const [customPlotHint, setCustomPlotHint] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  // --- HISTORY & ACTIVE WORKSPACE STATE ---
  const [history, setHistory] = useState<AdaptiveStoryPackage[]>(() => loadStoryHistory(uid));
  const [showHistory, setShowHistory] = useState(false);
  const [activeStory, setActiveStory] = useState<AdaptiveStoryPackage | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('reader');

  // --- READER PLAYBACK & INTERACTION STATE ---
  const [accent, setAccent] = useState<SpeechAccent>('en-US');
  const [playbackRate, setPlaybackRate] = useState<number>(0.95);
  const [showVi, setShowVi] = useState<boolean>(true);
  const [playingParaIdx, setPlayingParaIdx] = useState<number | null>(null);
  const [activeWordIdx, setActiveWordIdx] = useState<number>(-1);
  const [focusedGlossaryWord, setFocusedGlossaryWord] = useState<string | null>(null);
  const [markingWordId, setMarkingWordId] = useState<string | null>(null);
  const [batchMarking, setBatchMarking] = useState(false);

  const speechCtrlRef = useRef<WordTrackingSpeechController | null>(null);
  const isPlayingAllRef = useRef<boolean>(false);
  const accentRef = useRef<SpeechAccent>(accent);
  const rateRef = useRef<number>(playbackRate);

  useEffect(() => {
    accentRef.current = accent;
  }, [accent]);

  useEffect(() => {
    rateRef.current = playbackRate;
  }, [playbackRate]);

  // --- DRILLS STATE ---
  const [clozeAnswers, setClozeAnswers] = useState<Record<string, number>>({});
  const [compAnswers, setCompAnswers] = useState<Record<string, number>>({});
  const [shuffledMeanings, setShuffledMeanings] = useState<string[]>([]);
  const [selectedPhrase, setSelectedPhrase] = useState<string | null>(null);
  const [matchedPhrases, setMatchedPhrases] = useState<Record<string, string>>({});
  const [wrongMatchFlash, setWrongMatchFlash] = useState<string | null>(null);

  useEffect(() => {
    setHistory(loadStoryHistory(uid));
  }, [uid]);

  const stopStoryAudio = useCallback(() => {
    isPlayingAllRef.current = false;
    if (speechCtrlRef.current) {
      speechCtrlRef.current.stop();
      speechCtrlRef.current = null;
    }
    stopSpeaking();
    setPlayingParaIdx(null);
    setActiveWordIdx(-1);
  }, []);

  useEffect(() => {
    return () => {
      stopStoryAudio();
    };
  }, [stopStoryAudio]);

  // Collect real learner weak words
  const pronHistory = useMemo(() => loadPronunciationHistory(uid), [uid]);

  const weakWordsResult = useMemo(
    () =>
      collectLearnerWeakWords({
        lessons,
        vocabMap,
        progressMap,
        quizResults,
        pronunciationHistory: pronHistory,
        currentLevel: learnerLevel,
      }),
    [lessons, vocabMap, progressMap, quizResults, pronHistory, learnerLevel]
  );

  const allCandidates = useMemo<WeakWordCandidate[]>(() => {
    const merged = [...customWords, ...weakWordsResult.candidates];
    const seen = new Set<string>();
    const dedup: WeakWordCandidate[] = [];
    for (const c of merged) {
      const k = c.word.trim().toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      dedup.push(c);
    }
    return dedup;
  }, [customWords, weakWordsResult.candidates]);

  const candidateByWordLower = useMemo(() => {
    const map = new Map<string, WeakWordCandidate>();
    for (const c of allCandidates) {
      map.set(c.word.trim().toLowerCase(), c);
    }
    return map;
  }, [allCandidates]);

  // Auto-select top 6 weak words on initial load
  useEffect(() => {
    if (hasAutoSelectedRef.current || allCandidates.length === 0) return;
    hasAutoSelectedRef.current = true;
    setSelectedWordKeys(allCandidates.slice(0, 6).map((c) => c.word.toLowerCase()));
  }, [allCandidates]);

  const filteredCandidates = useMemo(() => {
    if (sourceFilter === 'all') return allCandidates.slice(0, 24);
    return allCandidates.filter((c) => c.source === sourceFilter).slice(0, 24);
  }, [allCandidates, sourceFilter]);

  const selectedCandidates = useMemo<WeakWordCandidate[]>(() => {
    const list: WeakWordCandidate[] = [];
    for (const key of selectedWordKeys) {
      const cand = candidateByWordLower.get(key);
      if (cand) list.push(cand);
    }
    return list;
  }, [selectedWordKeys, candidateByWordLower]);

  const toggleSelectWord = useCallback(
    (word: string) => {
      const key = word.trim().toLowerCase();
      setSelectedWordKeys((prev) => {
        if (prev.includes(key)) {
          return prev.filter((k) => k !== key);
        }
        if (prev.length >= 10) {
          addToast('info', 'Tối đa 10 từ mục tiêu cho mỗi truyện để nội dung tự nhiên và dễ nhớ.');
          return prev;
        }
        return [...prev, key];
      });
    },
    [addToast]
  );

  const handleAutoPickTop = useCallback(() => {
    const pool =
      sourceFilter === 'all'
        ? allCandidates
        : allCandidates.filter((c) => c.source === sourceFilter);
    const picked = (pool.length >= 3 ? pool : allCandidates)
      .slice(0, 6)
      .map((c) => c.word.toLowerCase());
    setSelectedWordKeys(picked);
  }, [allCandidates, sourceFilter]);

  const handleRandomPick = useCallback(() => {
    const pool =
      sourceFilter === 'all'
        ? allCandidates
        : allCandidates.filter((c) => c.source === sourceFilter);
    const sourcePool = pool.length >= 3 ? pool : allCandidates;
    const picked = shuffleList(sourcePool)
      .slice(0, 6)
      .map((c) => c.word.toLowerCase());
    setSelectedWordKeys(picked);
  }, [allCandidates, sourceFilter]);

  const handleAddCustomWord = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customWordInput.trim().slice(0, 40);
    if (cleaned.length < 2) return;
    const key = cleaned.toLowerCase();
    const meaning = customMeaningInput.trim().slice(0, 120);

    if (!candidateByWordLower.has(key)) {
      const newCand: WeakWordCandidate = {
        id: `custom-${Date.now()}`,
        word: cleaned,
        ipa: '',
        meaningVi: meaning || 'Từ bạn tự thêm để luyện tập',
        levelId: targetLevel,
        source: 'custom',
        reasonVi: 'Tự thêm',
        priorityScore: 150,
      };
      setCustomWords((prev) => [newCand, ...prev]);
    }
    setSelectedWordKeys((prev) => {
      if (prev.includes(key)) return prev;
      if (prev.length >= 10) {
        addToast('info', 'Đã đạt giới hạn 10 từ mục tiêu.');
        return prev;
      }
      return [key, ...prev];
    });
    setCustomWordInput('');
    setCustomMeaningInput('');
  };

  // --- OPEN STORY HELPER ---
  const openStoryWorkspace = useCallback(
    (story: AdaptiveStoryPackage) => {
      stopStoryAudio();
      setActiveStory(story);
      setWorkspaceTab('reader');
      setShowHistory(false);
      setFocusedGlossaryWord(story.wordGlossary[0]?.word || null);
      setClozeAnswers({});
      setCompAnswers({});
      setSelectedPhrase(null);
      setMatchedPhrases({});
      setWrongMatchFlash(null);
      setShuffledMeanings(shuffleList(story.collocationMatches.map((m) => m.meaningVi)));
    },
    [stopStoryAudio]
  );

  // --- GENERATE STORY VIA /api/ai/adaptive-story ---
  const handleGenerateStory = useCallback(async () => {
    if (selectedCandidates.length < 3 || generating) {
      if (selectedCandidates.length < 3) {
        addToast('info', 'Hãy chọn ít nhất 3 từ vựng hay quên để AI sáng tạo truyện.');
      }
      return;
    }

    setGenerating(true);
    setGenerateError('');
    stopStoryAudio();

    try {
      const res = await fetch('/api/ai/adaptive-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          words: selectedCandidates.map((c) => ({
            word: c.word,
            meaningVi: c.meaningVi,
          })),
          level: targetLevel,
          genre,
          tone,
          customPlotHint: customPlotHint.trim(),
        }),
      });

      const raw = await res.text();
      let data: Record<string, unknown> | null = null;
      if (raw.trim()) {
        try {
          data = JSON.parse(raw);
        } catch {
          data = null;
        }
      }

      if (!res.ok || !data) {
        const fallback =
          res.status === 503 || res.status === 502 || res.status === 504
            ? 'Máy chủ AI đang bận hoặc khởi động lại. Vui lòng thử lại sau vài giây.'
            : 'Không thể sáng tạo truyện lúc này. Vui lòng thử lại.';
        throw new Error((typeof data?.error === 'string' && data.error) || fallback);
      }

      const pkg: AdaptiveStoryPackage = {
        id: `adaptive-${Date.now()}`,
        createdAt: Date.now(),
        titleEn: String(data.titleEn || 'Personalized Vocabulary Story'),
        titleVi: String(data.titleVi || 'Truyện ôn tập từ vựng cá nhân hóa'),
        summaryVi: String(data.summaryVi || ''),
        level: (data.level as CEFROption) || targetLevel,
        genre: (data.genre as GenreId) || genre,
        tone: (data.tone as ToneId) || tone,
        targetWords: Array.isArray(data.targetWords)
          ? (data.targetWords as string[])
          : selectedCandidates.map((c) => c.word),
        paragraphs: (data.paragraphs as AdaptiveParagraph[]) || [],
        wordGlossary: (data.wordGlossary as AdaptiveWordGlossary[]) || [],
        clozeExercises: (data.clozeExercises as AdaptiveClozeItem[]) || [],
        comprehensionQuestions: (data.comprehensionQuestions as AdaptiveComprehensionItem[]) || [],
        collocationMatches: (data.collocationMatches as AdaptiveCollocationMatch[]) || [],
      };

      const nextHistory = [pkg, ...history].slice(0, 12);
      setHistory(nextHistory);
      saveStoryHistory(uid, nextHistory);
      openStoryWorkspace(pkg);
      playCorrectBeep();
      addToast('success', 'Đã sáng tạo xong truyện & bộ bài tập từ chính các từ hay quên của bạn!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối máy chủ AI. Vui lòng thử lại.';
      setGenerateError(msg);
      addToast('error', msg);
    } finally {
      setGenerating(false);
    }
  }, [
    selectedCandidates,
    generating,
    targetLevel,
    genre,
    tone,
    customPlotHint,
    history,
    uid,
    openStoryWorkspace,
    stopStoryAudio,
    addToast,
  ]);

  // --- AUDIO PLAYBACK FOR PARAGRAPHS ---
  const playParagraphAt = useCallback(
    (idx: number, chainNext: boolean) => {
      if (!activeStory || idx < 0 || idx >= activeStory.paragraphs.length) {
        stopStoryAudio();
        return;
      }
      if (speechCtrlRef.current) {
        speechCtrlRef.current.stop();
        speechCtrlRef.current = null;
      }
      isPlayingAllRef.current = chainNext;
      setPlayingParaIdx(idx);
      setActiveWordIdx(-1);

      const para = activeStory.paragraphs[idx];
      speechCtrlRef.current = speakEnglishWithWordTracking(para.en, {
        accent: accentRef.current,
        rate: rateRef.current,
        onWordIndex: (wIdx) => setActiveWordIdx(wIdx),
        onEnd: () => {
          speechCtrlRef.current = null;
          setActiveWordIdx(-1);
          if (isPlayingAllRef.current && idx + 1 < activeStory.paragraphs.length) {
            window.setTimeout(() => {
              if (isPlayingAllRef.current) {
                playParagraphAt(idx + 1, true);
              }
            }, 320);
          } else {
            isPlayingAllRef.current = false;
            setPlayingParaIdx(null);
          }
        },
      });
    },
    [activeStory, stopStoryAudio]
  );

  const handleTogglePlayFullStory = useCallback(() => {
    if (playingParaIdx !== null) {
      stopStoryAudio();
    } else {
      playParagraphAt(0, true);
    }
  }, [playingParaIdx, stopStoryAudio, playParagraphAt]);

  // --- MARK CURRICULUM WORD LEARNED FROM STORY ---
  const handleMarkWordLearned = useCallback(
    async (word: string) => {
      if (!isOnline) {
        addToast('info', 'Cần kết nối mạng để đồng bộ trạng thái đã thuộc.');
        return;
      }
      const cand = candidateByWordLower.get(word.trim().toLowerCase());
      if (!cand?.lessonDoc || !cand?.vocabItem) return;
      const alreadyLearned = Boolean(vocabMap[cand.vocabItem.id]?.isLearned);
      setMarkingWordId(cand.vocabItem.id);
      try {
        await toggleVocabState(cand.lessonDoc, cand.vocabItem, { isLearned: !alreadyLearned });
        if (!alreadyLearned) playCorrectBeep();
      } catch {
        addToast('error', 'Không thể cập nhật trạng thái từ vựng.');
      } finally {
        setMarkingWordId(null);
      }
    },
    [isOnline, candidateByWordLower, vocabMap, toggleVocabState, addToast]
  );

  const handleMarkAllStoryWordsLearned = useCallback(async () => {
    if (!activeStory || !isOnline || batchMarking) return;
    const unlearnedTargets = activeStory.targetWords
      .map((w) => candidateByWordLower.get(w.trim().toLowerCase()))
      .filter(
        (c): c is WeakWordCandidate =>
          Boolean(c?.lessonDoc && c?.vocabItem && !vocabMap[c.vocabItem.id]?.isLearned)
      );
    if (unlearnedTargets.length === 0) {
      addToast('info', 'Tất cả từ trong giáo trình của truyện này đều đã được đánh dấu thuộc.');
      return;
    }
    setBatchMarking(true);
    try {
      for (const c of unlearnedTargets) {
        if (c.lessonDoc && c.vocabItem) {
          await toggleVocabState(c.lessonDoc, c.vocabItem, { isLearned: true });
        }
      }
      playCorrectBeep();
      addToast('success', `Đã đánh dấu thuộc ${unlearnedTargets.length} từ vựng trong truyện!`);
    } catch {
      addToast('error', 'Có lỗi khi cập nhật một số từ vựng.');
    } finally {
      setBatchMarking(false);
    }
  }, [activeStory, isOnline, batchMarking, candidateByWordLower, vocabMap, toggleVocabState, addToast]);

  // --- DRILL PROGRESS & EXP REWARD ---
  const drillStats = useMemo(() => {
    if (!activeStory) {
      return {
        clozeAnswered: 0,
        clozeCorrect: 0,
        clozeTotal: 0,
        compAnswered: 0,
        compCorrect: 0,
        compTotal: 0,
        matchDone: 0,
        matchTotal: 0,
        allQuizDone: false,
        overallPercent: 0,
      };
    }
    const clozeTotal = activeStory.clozeExercises.length;
    const clozeAnswered = activeStory.clozeExercises.filter(
      (c) => clozeAnswers[c.id] !== undefined
    ).length;
    const clozeCorrect = activeStory.clozeExercises.filter(
      (c) => clozeAnswers[c.id] === c.correctIndex
    ).length;

    const compTotal = activeStory.comprehensionQuestions.length;
    const compAnswered = activeStory.comprehensionQuestions.filter(
      (q) => compAnswers[q.id] !== undefined
    ).length;
    const compCorrect = activeStory.comprehensionQuestions.filter(
      (q) => compAnswers[q.id] === q.correctIndex
    ).length;

    const matchTotal = activeStory.collocationMatches.length;
    const matchDone = Object.keys(matchedPhrases).length;

    const totalQ = clozeTotal + compTotal;
    const answeredQ = clozeAnswered + compAnswered;
    const correctQ = clozeCorrect + compCorrect;
    const allQuizDone = totalQ > 0 && answeredQ === totalQ;
    const overallPercent = totalQ > 0 ? Math.round((correctQ / totalQ) * 100) : 0;

    return {
      clozeAnswered,
      clozeCorrect,
      clozeTotal,
      compAnswered,
      compCorrect,
      compTotal,
      matchDone,
      matchTotal,
      allQuizDone,
      overallPercent,
    };
  }, [activeStory, clozeAnswers, compAnswers, matchedPhrases]);

  // Award +15 Exp once when learner finishes all Cloze + Comprehension drills for this story
  useEffect(() => {
    if (!activeStory || !drillStats.allQuizDone || activeStory.rewardClaimed) return;
    const updatedStory: AdaptiveStoryPackage = {
      ...activeStory,
      rewardClaimed: true,
      bestDrillScorePercent: Math.max(
        activeStory.bestDrillScorePercent ?? 0,
        drillStats.overallPercent
      ),
    };
    setActiveStory(updatedStory);
    setHistory((prev) => {
      const next = prev.map((s) => (s.id === updatedStory.id ? updatedStory : s));
      saveStoryHistory(uid, next);
      return next;
    });
    playCorrectBeep();
    void awardBonusGems(0, 'Hoàn thành Truyện & Bài tập AI cá nhân hóa', 15);
    addToast(
      'success',
      `Hoàn thành xuất sắc (${drillStats.overallPercent}%)! Bạn nhận được +15 Exp ôn tập cá nhân hóa.`
    );
  }, [activeStory, drillStats.allQuizDone, drillStats.overallPercent, uid, awardBonusGems, addToast]);

  const handlePickMeaningForCollocation = (meaningVi: string) => {
    if (!activeStory || !selectedPhrase) return;
    const correctPair = activeStory.collocationMatches.find(
      (m) => m.phraseEn === selectedPhrase
    );
    if (!correctPair) return;
    if (correctPair.meaningVi === meaningVi) {
      playCorrectBeep();
      setMatchedPhrases((prev) => ({ ...prev, [selectedPhrase]: meaningVi }));
      setSelectedPhrase(null);
      setWrongMatchFlash(null);
    } else {
      setWrongMatchFlash(meaningVi);
      window.setTimeout(() => setWrongMatchFlash(null), 650);
    }
  };

  const handleDeleteHistoryItem = (id: string) => {
    const next = history.filter((item) => item.id !== id);
    setHistory(next);
    saveStoryHistory(uid, next);
    if (activeStory?.id === id) {
      stopStoryAudio();
      setActiveStory(null);
    }
  };

  const totalPriorityWeakCount =
    weakWordsResult.counts.pronunciation +
    weakWordsResult.counts.favorite +
    weakWordsResult.counts.quiz_weak;

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#07111F] via-[#0D1F38] to-[#132B4D] cockpit-grid border border-slate-700/80 rounded-2xl p-6 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#FF8524]">
              <Wand2 className="w-4 h-4" />
              <span>ADAPTIVE AI STORY &amp; DRILL GENERATOR</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              AI Sáng tạo Truyện &amp; Bài tập từ &ldquo;Từ hay quên&rdquo;
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Tự động gom các từ bạn phát âm chưa chuẩn, từ đã lưu chưa thuộc và bài kiểm tra điểm
              thấp — rồi dệt thành truyện song ngữ có âm thanh cùng bộ bài tập điền từ &amp; đọc
              hiểu riêng cho bạn.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300/90 pt-1 tabular-nums">
              <span>{totalPriorityWeakCount} từ ưu tiên ôn tập</span>
              <span aria-hidden="true">·</span>
              <span>Trình độ hiện tại: {learnerLevel}</span>
              <span aria-hidden="true">·</span>
              <span>{history.length} truyện đã sáng tạo</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0">
            {activeStory && (
              <button
                type="button"
                onClick={() => {
                  stopStoryAudio();
                  setActiveStory(null);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-600/80 bg-slate-900/70 hover:bg-slate-800 text-xs sm:text-sm font-bold text-white transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Chọn từ &amp; Tạo truyện mới</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                showHistory
                  ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                  : 'border-slate-600/80 bg-slate-900/70 hover:bg-slate-800 text-slate-100'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Kho truyện ({history.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Saved Adaptive Stories History Drawer */}
      {showHistory && (
        <section className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Kho truyện cá nhân hóa đã tạo
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mở lại để đọc song ngữ, nghe phát âm hoặc làm lại bộ bài tập từ vựng
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Đóng kho truyện"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {history.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Bạn chưa tạo truyện AI nào. Chọn 3–10 từ hay quên bên dưới để bắt đầu!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {history.map((item) => {
                const isCurrent = activeStory?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                      isCurrent
                        ? 'border-[#FF6B00] bg-[#FF6B00]/5 dark:bg-[#FF6B00]/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openStoryWorkspace(item)}
                          className="text-left font-bold text-sm text-slate-900 dark:text-white hover:text-[#FF6B00] transition-colors line-clamp-1"
                        >
                          {item.titleEn}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHistoryItem(item.id)}
                          title="Xóa truyện này"
                          className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                        {item.titleVi}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{item.level}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.targetWords.length} từ</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateVi(item.createdAt)}</span>
                        {item.bestDrillScorePercent !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Đạt {item.bestDrillScorePercent}%
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 pt-0.5">
                        Từ mục tiêu: {item.targetWords.join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openStoryWorkspace(item)}
                      className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#FF6B00] text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors"
                    >
                      Mở đọc &amp; Làm bài tập
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* PHASE 1: ADAPTIVE GENERATOR STUDIO */}
      {!activeStory && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT ZONE (7 cols): Weak-Word Radar */}
          <div className="xl:col-span-7 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  1. Radar &ldquo;Từ hay quên&rdquo; của bạn
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Chọn 3–10 từ bạn muốn AI lồng ghép vào truyện &amp; bài tập (đã chọn{' '}
                  <span className="font-bold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                    {selectedCandidates.length}/10
                  </span>
                  )
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAutoPickTop}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524] text-xs font-bold hover:bg-[#FF6B00]/15 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Chọn 6 từ yếu nhất</span>
                </button>
                <button
                  type="button"
                  onClick={handleRandomPick}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Đổi ngẫu nhiên</span>
                </button>
                {selectedCandidates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedWordKeys([])}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    Bỏ chọn
                  </button>
                )}
              </div>
            </div>

            {/* Source Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80">
              {(['all', 'pronunciation', 'favorite', 'quiz_weak', 'unlearned'] as const).map(
                (src) => {
                  const count =
                    src === 'all' ? allCandidates.length : weakWordsResult.counts[src];
                  const active = sourceFilter === src;
                  return (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setSourceFilter(src)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {SOURCE_LABELS[src]} ({count})
                    </button>
                  );
                }
              )}
            </div>

            {/* Add Custom Weak Word Form */}
            <form
              onSubmit={handleAddCustomWord}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5"
            >
              <input
                type="text"
                value={customWordInput}
                onChange={(e) => setCustomWordInput(e.target.value)}
                maxLength={40}
                placeholder="Tự thêm từ hay quên (vd: resilient, itinerary)..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
              <input
                type="text"
                value={customMeaningInput}
                onChange={(e) => setCustomMeaningInput(e.target.value)}
                maxLength={100}
                placeholder="Nghĩa tiếng Việt (tuỳ chọn)"
                className="sm:w-48 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
              <button
                type="submit"
                disabled={customWordInput.trim().length < 2}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-45 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm từ</span>
              </button>
            </form>

            {/* Candidate Words Grid */}
            {filteredCandidates.length === 0 ? (
              <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Chưa có từ nào trong nhóm lọc này
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Chuyển sang &ldquo;Tất cả ưu tiên&rdquo; hoặc tự nhập từ hay quên ở ô phía trên.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pr-1">
                {filteredCandidates.map((cand) => {
                  const key = cand.word.toLowerCase();
                  const selected = selectedWordKeys.includes(key);
                  return (
                    <div
                      key={`${cand.source}-${cand.id}-${key}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleSelectWord(cand.word)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSelectWord(cand.word);
                        }
                      }}
                      className={`group flex items-start justify-between gap-2.5 p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            selected
                              ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {cand.word}
                            </span>
                            {cand.ipa && (
                              <span className="text-[11px] font-mono text-slate-400 truncate">
                                {cand.ipa}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 mt-0.5">
                            {cand.meaningVi}
                          </div>
                          <div
                            className={`text-[11px] mt-1 font-medium tabular-nums ${
                              cand.source === 'pronunciation'
                                ? 'text-rose-600 dark:text-rose-400'
                                : cand.source === 'favorite'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : cand.source === 'quiz_weak'
                                    ? 'text-[#D94E00] dark:text-[#FF8524]'
                                    : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {cand.reasonVi}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakEnglish(cand.word, { accent });
                        }}
                        title={`Nghe phát âm "${cand.word}"`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#FF6B00] hover:bg-white/80 dark:hover:bg-slate-800 shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT ZONE (5 cols): Story Context Config & Primary CTA */}
          <div className="xl:col-span-5 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                2. Tùy chỉnh bối cảnh truyện &amp; bài tập
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                AI sẽ viết truyện song ngữ 4–5 đoạn kèm 5 câu điền từ, 3 câu đọc hiểu và bảng ghép
                cụm từ
              </p>
            </div>

            {/* CEFR Level Selector */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Độ khó ngữ pháp &amp; từ vựng nền (CEFR)
              </div>
              <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {LEVEL_OPTIONS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setTargetLevel(lvl)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      targetLevel === lvl
                        ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/35'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Genre Selector */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Thể loại truyện
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {GENRE_OPTIONS.map((g) => {
                  const active = genre === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setGenre(g.id);
                        if (g.id === 'esp_operation') setTargetLevel('ESP');
                      }}
                      className={`text-left p-2.5 rounded-xl border transition-colors ${
                        active
                          ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div
                        className={`text-xs font-bold ${
                          active
                            ? 'text-[#D94E00] dark:text-[#FF8524]'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {g.labelVi}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {g.hintVi}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tone Selector */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Phong cách kể chuyện
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {TONE_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTone(t.id)}
                    className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                      tone === t.id
                        ? 'border-[#FF6B00] bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.labelVi}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Custom Plot Hint */}
            <div className="space-y-1.5">
              <label
                htmlFor="adaptive-plot-hint"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Gợi ý bối cảnh riêng (không bắt buộc)
              </label>
              <input
                id="adaptive-plot-hint"
                type="text"
                value={customPlotHint}
                onChange={(e) => setCustomPlotHint(e.target.value)}
                maxLength={180}
                placeholder="Vd: Chuyến bay đêm gặp thời tiết xấu, hoặc buổi phỏng vấn tại Singapore..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
            </div>

            {/* Selected Target Words Summary */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  Từ mục tiêu sẽ đưa vào truyện ({selectedCandidates.length})
                </span>
                {selectedCandidates.length < 3 && (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">
                    Cần ít nhất 3 từ
                  </span>
                )}
              </div>
              {selectedCandidates.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  Nhấn chọn từ ở danh sách bên trái để thêm vào bộ mục tiêu.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedCandidates.map((c) => (
                    <button
                      key={c.word.toLowerCase()}
                      type="button"
                      onClick={() => toggleSelectWord(c.word)}
                      title="Nhấn để bỏ chọn từ này"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#FF6B00]/40 bg-[#FF6B00]/10 text-xs font-bold text-[#D94E00] dark:text-[#FF8524] hover:bg-rose-500/10 hover:border-rose-500/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      <span>{c.word}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {generateError && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{generateError}</span>
              </div>
            )}

            {/* Primary CTA */}
            <button
              type="button"
              disabled={generating || selectedCandidates.length < 3}
              onClick={() => void handleGenerateStory()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] disabled:opacity-50 text-white text-sm font-extrabold transition-colors shadow-[0_0_20px_rgba(255,107,0,0.28)]"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>AI đang dệt truyện &amp; soạn bài tập cho bạn...</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>
                    Tạo truyện &amp; Bài tập AI ({selectedCandidates.length} từ mục tiêu)
                  </span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* PHASE 2: INTERACTIVE STORY & DRILL WORKSPACE */}
      {activeStory && (
        <section className="space-y-5">
          {/* Story Title & Playback Controls Bar */}
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                    CEFR {activeStory.level}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeStory.targetWords.length} từ hay quên được lồng ghép</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeStory.paragraphs.length} đoạn song ngữ</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {activeStory.titleEn}
                </h3>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {activeStory.titleVi}
                </p>
                {activeStory.summaryVi && (
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                    {activeStory.summaryVi}
                  </p>
                )}
              </div>

              {/* Audio & Display Controls */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleTogglePlayFullStory}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                    playingParaIdx !== null
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white'
                  }`}
                >
                  {playingParaIdx !== null ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Dừng nghe</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Nghe cả truyện</span>
                    </>
                  )}
                </button>

                {/* Accent Toggle */}
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {(['en-US', 'en-GB'] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAccent(a)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                        accent === a
                          ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {a === 'en-US' ? 'US' : 'UK'}
                    </button>
                  ))}
                </div>

                {/* Speed Toggle */}
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {PLAYBACK_RATES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setPlaybackRate(r)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap tabular-nums ${
                        playbackRate === r
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowVi((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  {showVi ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showVi ? 'Ẩn dịch Việt' : 'Hiện dịch Việt'}</span>
                </button>
              </div>
            </div>

            {/* Workspace Sub-Navigation Tabs */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Chuyển giữa đọc truyện và bài tập"
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspaceTab === 'reader'}
                  onClick={() => setWorkspaceTab('reader')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    workspaceTab === 'reader'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Đọc &amp; Nghe truyện</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspaceTab === 'cloze'}
                  onClick={() => setWorkspaceTab('cloze')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                    workspaceTab === 'cloze'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    Điền từ ngữ cảnh ({drillStats.clozeAnswered}/{drillStats.clozeTotal})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspaceTab === 'comprehension'}
                  onClick={() => setWorkspaceTab('comprehension')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                    workspaceTab === 'comprehension'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    Đọc hiểu &amp; Ghép cụm ({drillStats.compAnswered}/{drillStats.compTotal})
                  </span>
                </button>
              </div>

              {drillStats.allQuizDone && (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đã hoàn thành bài tập · Đạt {drillStats.overallPercent}% (+15 Exp)</span>
                </div>
              )}
            </div>
          </div>

          {/* TAB 1: BILINGUAL STORY READER + CLICKABLE TARGET WORD GLOSSARY */}
          {workspaceTab === 'reader' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Story Paragraphs (8 cols) */}
              <div className="xl:col-span-8 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Mẹo: Các từ được tô cam là <strong className="text-slate-700 dark:text-slate-200">từ hay quên mục tiêu</strong> của bạn — nhấn trực tiếp vào từ để nghe phát âm &amp; xem ghi chú ghi nhớ bên phải.
                </div>

                <div className="space-y-5">
                  {activeStory.paragraphs.map((para, pIdx) => {
                    const tokens = tokenizeEnglishParagraph(para.en);
                    const isPlayingThis = playingParaIdx === pIdx;
                    return (
                      <article
                        key={para.id}
                        className={`rounded-xl border p-4 sm:p-5 space-y-3 transition-colors ${
                          isPlayingThis
                            ? 'border-[#FF6B00] bg-[#FF6B00]/5 dark:bg-[#FF6B00]/10'
                            : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold text-slate-400 tabular-nums">
                            Đoạn {pIdx + 1} / {activeStory.paragraphs.length}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              isPlayingThis ? stopStoryAudio() : playParagraphAt(pIdx, false)
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                              isPlayingThis
                                ? 'border-rose-500/60 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6B00] hover:text-[#FF6B00]'
                            }`}
                          >
                            {isPlayingThis ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                <span>Dừng</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Nghe đoạn</span>
                              </>
                            )}
                          </button>
                        </div>

                        <p className="text-[15px] sm:text-base leading-[1.85] text-slate-900 dark:text-slate-100">
                          {tokens.map((tok, wIdx) => {
                            const matchedTarget = findMatchingTargetWord(
                              tok.core,
                              activeStory.targetWords
                            );
                            const isSpokenActive = isPlayingThis && activeWordIdx === wIdx;
                            const isFocused =
                              matchedTarget &&
                              focusedGlossaryWord?.toLowerCase() === matchedTarget.toLowerCase();

                            return (
                              <React.Fragment key={`${para.id}-w-${wIdx}`}>
                                {wIdx > 0 && ' '}
                                {tok.prefix}
                                {matchedTarget ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFocusedGlossaryWord(matchedTarget);
                                      speakEnglish(matchedTarget, { accent });
                                    }}
                                    className={`inline px-1 py-0.5 rounded font-bold transition-colors cursor-pointer ${
                                      isSpokenActive
                                        ? 'bg-[#FF6B00] text-white'
                                        : isFocused
                                          ? 'bg-[#FF6B00]/25 text-[#B83E00] dark:text-[#FFA259] ring-1 ring-[#FF6B00]/60'
                                          : 'bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524] hover:bg-[#FF6B00]/22'
                                    }`}
                                  >
                                    {tok.core}
                                  </button>
                                ) : (
                                  <span
                                    onClick={() => speakEnglish(tok.core, { accent })}
                                    className={`rounded px-0.5 cursor-pointer transition-colors hover:bg-slate-200/70 dark:hover:bg-slate-700/70 ${
                                      isSpokenActive
                                        ? 'bg-amber-300/60 dark:bg-amber-500/35 text-slate-950 dark:text-white font-semibold'
                                        : ''
                                    }`}
                                  >
                                    {tok.core}
                                  </span>
                                )}
                                {tok.suffix}
                              </React.Fragment>
                            );
                          })}
                        </p>

                        {showVi && para.vi && (
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                            {para.vi}
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Next Step Prompt */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('cloze')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs sm:text-sm font-bold transition-colors"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Chuyển sang bài tập Điền từ ngữ cảnh</span>
                  </button>
                  <button
                    type="button"
                    disabled={batchMarking || !isOnline}
                    onClick={() => void handleMarkAllStoryWordsLearned()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 disabled:opacity-50 text-xs font-bold transition-colors"
                  >
                    {batchMarking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Đánh dấu đã thuộc các từ trong truyện</span>
                  </button>
                </div>
              </div>

              {/* Target Vocabulary Glossary Deck (4 cols) */}
              <div className="xl:col-span-4 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-3.5">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Bảng từ mục tiêu trong truyện ({activeStory.wordGlossary.length})
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Nhấn vào loa để nghe chuẩn US/UK và luyện ghi nhớ theo cụm từ
                  </p>
                </div>

                <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
                  {activeStory.wordGlossary.map((g, idx) => {
                    const isFocused =
                      focusedGlossaryWord?.toLowerCase() === g.word.toLowerCase();
                    const matchedCand = candidateByWordLower.get(g.word.trim().toLowerCase());
                    const curriculumVocabId = matchedCand?.vocabItem?.id;
                    const isLearned = curriculumVocabId
                      ? Boolean(vocabMap[curriculumVocabId]?.isLearned)
                      : false;

                    return (
                      <div
                        key={`${g.word}-${idx}`}
                        onClick={() => setFocusedGlossaryWord(g.word)}
                        className={`p-3.5 rounded-xl border space-y-2 transition-colors cursor-pointer ${
                          isFocused
                            ? 'border-[#FF6B00] bg-[#FF6B00]/8 dark:bg-[#FF6B00]/12'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {g.word}
                            </div>
                            {g.ipa && (
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {g.ipa}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakEnglish(g.word, { accent });
                            }}
                            title={`Nghe "${g.word}"`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-[#FF6B00] hover:border-[#FF6B00]/60 shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
                          {g.meaningVi}
                        </div>
                        {g.contextNoteVi && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {g.contextNoteVi}
                          </p>
                        )}
                        {g.collocationEn && (
                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-200 italic truncate">
                              Cụm từ: {g.collocationEn}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                speakEnglish(g.collocationEn, { accent });
                              }}
                              title="Nghe cụm từ"
                              className="p-1 rounded text-slate-400 hover:text-[#FF6B00] shrink-0"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {matchedCand?.lessonDoc && matchedCand?.vocabItem && (
                          <button
                            type="button"
                            disabled={markingWordId === curriculumVocabId}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleMarkWordLearned(g.word);
                            }}
                            className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                              isLearned
                                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600'
                            }`}
                          >
                            {markingWordId === curriculumVocabId ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            <span>{isLearned ? 'Đã thuộc trong giáo trình' : 'Đánh dấu đã thuộc'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CONTEXT CLOZE FILL-IN-THE-BLANK DRILLS */}
          {workspaceTab === 'cloze' && (
            <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    Bài tập Điền từ vào ngữ cảnh truyện
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Chọn đúng từ mục tiêu phù hợp với ngữ cảnh từng câu (Đúng{' '}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {drillStats.clozeCorrect}/{drillStats.clozeTotal}
                    </span>
                    )
                  </p>
                </div>
                {drillStats.clozeAnswered > 0 && (
                  <button
                    type="button"
                    onClick={() => setClozeAnswers({})}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Làm lại phần này</span>
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {activeStory.clozeExercises.map((ex, idx) => {
                  const picked = clozeAnswers[ex.id];
                  const answered = picked !== undefined;
                  const isCorrect = answered && picked === ex.correctIndex;
                  const completedSentence = ex.sentenceWithBlankEn.replace(
                    /_{2,}/g,
                    ex.options[ex.correctIndex] || ex.targetWord
                  );

                  return (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-xs font-mono font-bold text-slate-400 tabular-nums">
                            Câu {idx + 1} / {activeStory.clozeExercises.length}
                          </div>
                          <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-relaxed">
                            {answered ? completedSentence : ex.sentenceWithBlankEn}
                          </p>
                        </div>
                        {answered && (
                          <button
                            type="button"
                            onClick={() => speakEnglish(completedSentence, { accent })}
                            title="Nghe câu hoàn chỉnh"
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-[#FF6B00] shrink-0"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ex.options.map((opt, oIdx) => {
                          const isThisPicked = picked === oIdx;
                          const isRightOpt = oIdx === ex.correctIndex;
                          let btnClass =
                            'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-[#FF6B00]';
                          if (answered) {
                            if (isRightOpt) {
                              btnClass =
                                'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200';
                            } else if (isThisPicked && !isRightOpt) {
                              btnClass =
                                'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200';
                            } else {
                              btnClass =
                                'border-slate-200/70 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 text-slate-400';
                            }
                          }
                          return (
                            <button
                              key={`${ex.id}-opt-${oIdx}`}
                              type="button"
                              disabled={answered}
                              onClick={() => {
                                setClozeAnswers((prev) => ({ ...prev, [ex.id]: oIdx }));
                                if (oIdx === ex.correctIndex) playCorrectBeep();
                              }}
                              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-semibold transition-colors ${btnClass}`}
                            >
                              <span>
                                {String.fromCharCode(65 + oIdx)}. {opt}
                              </span>
                              {answered && isRightOpt && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              )}
                              {answered && isThisPicked && !isRightOpt && (
                                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {answered && (
                        <div
                          className={`rounded-lg px-3.5 py-2.5 text-xs space-y-1 border ${
                            isCorrect
                              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                              : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
                          }`}
                        >
                          <div className="font-bold">
                            {isCorrect
                              ? 'Chính xác!'
                              : `Đáp án đúng: ${ex.options[ex.correctIndex]}`}
                          </div>
                          {ex.sentenceVi && <p className="italic">{ex.sentenceVi}</p>}
                          {ex.explanationVi && <p>{ex.explanationVi}</p>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('comprehension')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <Award className="w-4 h-4" />
                  <span>Tiếp tục: Đọc hiểu &amp; Ghép cụm từ</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: READING COMPREHENSION + COLLOCATION MATCHER */}
          {workspaceTab === 'comprehension' && (
            <div className="space-y-5">
              {/* Reading Comprehension MCQs */}
              <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      Phần A · Câu hỏi Đọc hiểu &amp; Suy luận ngữ cảnh
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      Đúng {drillStats.compCorrect}/{drillStats.compTotal} câu
                    </p>
                  </div>
                  {drillStats.compAnswered > 0 && (
                    <button
                      type="button"
                      onClick={() => setCompAnswers({})}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Làm lại</span>
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  {activeStory.comprehensionQuestions.map((q, idx) => {
                    const picked = compAnswers[q.id];
                    const answered = picked !== undefined;
                    const isCorrect = answered && picked === q.correctIndex;

                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35 p-4 space-y-3"
                      >
                        <div className="space-y-1">
                          <div className="text-xs font-mono font-bold text-slate-400 tabular-nums">
                            Câu hỏi {idx + 1} / {activeStory.comprehensionQuestions.length}
                          </div>
                          <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                            {q.questionEn}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const isThisPicked = picked === oIdx;
                            const isRightOpt = oIdx === q.correctIndex;
                            let btnClass =
                              'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-[#FF6B00]';
                            if (answered) {
                              if (isRightOpt) {
                                btnClass =
                                  'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200';
                              } else if (isThisPicked && !isRightOpt) {
                                btnClass =
                                  'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200';
                              } else {
                                btnClass =
                                  'border-slate-200/70 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 text-slate-400';
                              }
                            }
                            return (
                              <button
                                key={`${q.id}-opt-${oIdx}`}
                                type="button"
                                disabled={answered}
                                onClick={() => {
                                  setCompAnswers((prev) => ({ ...prev, [q.id]: oIdx }));
                                  if (oIdx === q.correctIndex) playCorrectBeep();
                                }}
                                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors ${btnClass}`}
                              >
                                <span>
                                  <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                                </span>
                                {answered && isRightOpt && (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                )}
                                {answered && isThisPicked && !isRightOpt && (
                                  <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {answered && q.explanationVi && (
                          <div
                            className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                              isCorrect
                                ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                                : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
                            }`}
                          >
                            <span className="font-bold">Giải thích: </span>
                            {q.explanationVi}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Collocation Pair Matcher */}
              {activeStory.collocationMatches.length > 0 && (
                <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        Phần B · Ghép cụm từ tự nhiên trong truyện (Collocations)
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        Chọn 1 cụm tiếng Anh bên trái, sau đó chọn nghĩa tiếng Việt tương ứng bên
                        phải ({drillStats.matchDone}/{drillStats.matchTotal} cặp)
                      </p>
                    </div>
                    {drillStats.matchDone > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMatchedPhrases({});
                          setSelectedPhrase(null);
                          setShuffledMeanings(
                            shuffleList(activeStory.collocationMatches.map((m) => m.meaningVi))
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Xáo trộn &amp; Ghép lại</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      {activeStory.collocationMatches.map((pair) => {
                        const matched = Boolean(matchedPhrases[pair.phraseEn]);
                        const active = selectedPhrase === pair.phraseEn;
                        return (
                          <button
                            key={pair.phraseEn}
                            type="button"
                            disabled={matched}
                            onClick={() => {
                              setSelectedPhrase(pair.phraseEn);
                              speakEnglish(pair.phraseEn, { accent });
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-left text-xs sm:text-sm font-bold transition-colors ${
                              matched
                                ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : active
                                  ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524]'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-900 dark:text-white hover:border-[#FF6B00]/60'
                            }`}
                          >
                            <span>{pair.phraseEn}</span>
                            {matched ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2">
                      {shuffledMeanings.map((meaning) => {
                        const matched = Object.values(matchedPhrases).includes(meaning);
                        const isWrong = wrongMatchFlash === meaning;
                        return (
                          <button
                            key={meaning}
                            type="button"
                            disabled={matched || !selectedPhrase}
                            onClick={() => handlePickMeaningForCollocation(meaning)}
                            className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors ${
                              matched
                                ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : isWrong
                                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                  : selectedPhrase
                                    ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-[#FF6B00]'
                                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <span>{meaning}</span>
                            {matched && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Completion Summary Card */}
              {drillStats.allQuizDone && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/30 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
                      <Award className="w-4 h-4" />
                      <span>
                        Hoàn thành bộ bài tập cá nhân hóa · Đạt {drillStats.overallPercent}% (+15
                        Exp)
                      </span>
                    </div>
                    <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
                      Bạn có thể đánh dấu thuộc luôn các từ vừa ôn trong giáo trình hoặc tạo truyện
                      mới với bộ từ hay quên tiếp theo.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={batchMarking || !isOnline}
                      onClick={() => void handleMarkAllStoryWordsLearned()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Đánh dấu đã thuộc từ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopStoryAudio();
                        setActiveStory(null);
                        handleRandomPick();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Tạo truyện với bộ từ tiếp theo</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
