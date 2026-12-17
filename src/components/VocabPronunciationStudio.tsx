import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Shuffle,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LessonDoc, VocabularyItem } from '../types';
import { playCorrectBeep } from '../utils/cockpitAudio';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';
import {
  computePronunciationStats,
  evaluatePronunciation,
  isPronunciationCaptureSupported,
  loadPronunciationHistory,
  savePronunciationRecord,
  startPronunciationCapture,
  type PronunciationEvaluation,
  type PronunciationSessionController,
  type StoredPronunciationRecord,
} from '../utils/pronunciationScorer';

export interface PronunciationDeckEntry {
  lesson: LessonDoc;
  vocab: VocabularyItem;
}

interface VocabPronunciationStudioProps {
  entries: PronunciationDeckEntry[];
  defaultAccent?: SpeechAccent;
  onHistoryChange?: (history: Record<string, StoredPronunciationRecord>) => void;
}

const PRONUNCIATION_PASS_EXP = 5;

function getScoreTone(score: number) {
  if (score >= 90) {
    return {
      stroke: '#059669',
      text: 'text-emerald-700 dark:text-emerald-400',
      surface:
        'bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/70',
      icon: CheckCircle2,
    };
  }
  if (score >= 75) {
    return {
      stroke: '#0284C7',
      text: 'text-sky-700 dark:text-sky-400',
      surface: 'bg-sky-50/75 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900/70',
      icon: CheckCircle2,
    };
  }
  if (score >= 55) {
    return {
      stroke: '#D97706',
      text: 'text-amber-700 dark:text-amber-400',
      surface: 'bg-amber-50/75 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70',
      icon: AlertTriangle,
    };
  }
  return {
    stroke: '#DC2626',
    text: 'text-rose-700 dark:text-rose-400',
    surface: 'bg-rose-50/75 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/70',
    icon: XCircle,
  };
}

export function VocabPronunciationStudio({
  entries,
  defaultAccent = 'en-US',
  onHistoryChange,
}: VocabPronunciationStudioProps) {
  const { profile, firebaseUser, vocabMap, isOnline, toggleVocabState, awardBonusGems, addToast } =
    useApp();
  const uid = profile?.uid || firebaseUser?.uid || null;

  const [history, setHistory] = useState<Record<string, StoredPronunciationRecord>>(() =>
    loadPronunciationHistory(uid)
  );
  const [accent, setAccent] = useState<SpeechAccent>(defaultAccent);
  const [practiceMode, setPracticeMode] = useState<'word' | 'example'>('word');
  const [deckFilter, setDeckFilter] = useState<'all' | 'needs_work' | 'mastered'>('all');
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);
  const [selectedVocabId, setSelectedVocabId] = useState<string | null>(
    entries[0]?.vocab.id ?? null
  );

  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<PronunciationEvaluation | null>(null);
  const [sessionStreak, setSessionStreak] = useState(0);
  const [expJustEarned, setExpJustEarned] = useState(false);
  const [savingLearned, setSavingLearned] = useState(false);

  const controllerRef = useRef<PronunciationSessionController | null>(null);
  const supported = isPronunciationCaptureSupported();

  useEffect(() => {
    setHistory(loadPronunciationHistory(uid));
  }, [uid]);

  useEffect(() => {
    setAccent(defaultAccent);
  }, [defaultAccent]);

  const stopCapture = useCallback(() => {
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    setIsListening(false);
    setIsProcessing(false);
    setVoiceActive(false);
  }, []);

  useEffect(() => {
    return () => {
      if (controllerRef.current) {
        controllerRef.current.abort();
        controllerRef.current = null;
      }
      stopSpeaking();
    };
  }, []);

  const entryIdSet = useMemo(() => new Set(entries.map((e) => e.vocab.id)), [entries]);

  const deckStats = useMemo(
    () => computePronunciationStats(history, entryIdSet),
    [history, entryIdSet]
  );

  const orderedEntries = useMemo(() => {
    const filtered = entries.filter(({ vocab }) => {
      const rec = history[vocab.id];
      if (deckFilter === 'mastered') return Boolean(rec && rec.bestScore >= 80);
      if (deckFilter === 'needs_work') return !rec || rec.bestScore < 80;
      return true;
    });

    if (!shuffledOrder) return filtered;
    const rank = new Map<string, number>();
    shuffledOrder.forEach((id, idx) => rank.set(id, idx));
    return [...filtered].sort((a, b) => {
      const ra = rank.get(a.vocab.id) ?? Number.MAX_SAFE_INTEGER;
      const rb = rank.get(b.vocab.id) ?? Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }, [entries, history, deckFilter, shuffledOrder]);

  const activeIndex = useMemo(() => {
    if (orderedEntries.length === 0) return -1;
    if (!selectedVocabId) return 0;
    const idx = orderedEntries.findIndex((e) => e.vocab.id === selectedVocabId);
    return idx >= 0 ? idx : 0;
  }, [orderedEntries, selectedVocabId]);

  const activeEntry = activeIndex >= 0 ? orderedEntries[activeIndex] : null;

  const selectEntryByIndex = useCallback(
    (nextIndex: number) => {
      if (orderedEntries.length === 0) return;
      const bounded = ((nextIndex % orderedEntries.length) + orderedEntries.length) % orderedEntries.length;
      stopCapture();
      stopSpeaking();
      setSelectedVocabId(orderedEntries[bounded].vocab.id);
      setEvaluation(null);
      setErrorMessage(null);
      setInterimText('');
      setExpJustEarned(false);
      setPracticeMode('word');
    },
    [orderedEntries, stopCapture]
  );

  const handleShuffle = () => {
    const ids = entries.map((e) => e.vocab.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    stopCapture();
    setShuffledOrder(ids);
    setSelectedVocabId(ids[0] ?? null);
    setEvaluation(null);
    setErrorMessage(null);
    setInterimText('');
    setExpJustEarned(false);
  };

  const hasExample = Boolean(
    activeEntry?.vocab.exampleEn && activeEntry.vocab.exampleEn.trim().length > 0
  );
  const targetText = activeEntry
    ? practiceMode === 'example' && hasExample
      ? activeEntry.vocab.exampleEn
      : activeEntry.vocab.word
    : '';

  const handleToggleRecording = useCallback(() => {
    if (!activeEntry || isProcessing) return;

    if (isListening) {
      controllerRef.current?.stop();
      setIsListening(false);
      setVoiceActive(false);
      setIsProcessing(true);
      return;
    }

    stopSpeaking();
    setErrorMessage(null);
    setInterimText('');
    setEvaluation(null);
    setExpJustEarned(false);
    setIsProcessing(false);
    setIsListening(true);
    setVoiceActive(false);

    const currentVocab = activeEntry.vocab;

    controllerRef.current = startPronunciationCapture({
      accent,
      timeoutMs: practiceMode === 'example' ? 11000 : 7500,
      onAudioStart: () => {
        setIsProcessing(false);
        setIsListening(true);
      },
      onSoundStart: () => setVoiceActive(true),
      onInterimTranscript: (text) => {
        setVoiceActive(true);
        setInterimText(text);
      },
      onProcessingStart: () => {
        setIsListening(false);
        setVoiceActive(false);
        setIsProcessing(true);
      },
      onFinalResult: (alternatives) => {
        setIsListening(false);
        setIsProcessing(false);
        setVoiceActive(false);
        controllerRef.current = null;

        const result = evaluatePronunciation({
          targetText,
          alternatives,
          ipa: practiceMode === 'word' ? currentVocab.ipa : undefined,
          accent,
        });
        setEvaluation(result);

        if (result.passed) {
          playCorrectBeep();
          setSessionStreak((s) => s + 1);
        } else {
          setSessionStreak(0);
        }

        const saved = savePronunciationRecord({
          uid,
          vocabId: currentVocab.id,
          word: currentVocab.word,
          evaluation: result,
        });
        setHistory(saved.history);
        onHistoryChange?.(saved.history);

        if (saved.newlyPassedForExp) {
          setExpJustEarned(true);
          awardBonusGems(0, `Phát âm chuẩn từ "${currentVocab.word}"`, PRONUNCIATION_PASS_EXP);
        }
      },
      onError: (code, messageVi) => {
        setIsListening(false);
        setIsProcessing(false);
        setVoiceActive(false);
        controllerRef.current = null;
        if (code !== 'aborted') {
          setErrorMessage(messageVi);
        }
      },
      onEnd: () => {
        setIsListening(false);
        setIsProcessing(false);
        setVoiceActive(false);
        controllerRef.current = null;
      },
    });
  }, [activeEntry, isListening, isProcessing, accent, practiceMode, targetText, uid, onHistoryChange, awardBonusGems]);

  const handleMarkLearned = async () => {
    if (!activeEntry || !isOnline) return;
    setSavingLearned(true);
    try {
      await toggleVocabState(activeEntry.lesson, activeEntry.vocab, { isLearned: true });
      playCorrectBeep();
    } catch {
      addToast('error', 'Không thể lưu trạng thái đã thuộc.');
    } finally {
      setSavingLearned(false);
    }
  };

  if (entries.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Không có từ vựng nào phù hợp với bộ lọc hiện tại để luyện phát âm.
      </div>
    );
  }

  const currentRecord = activeEntry ? history[activeEntry.vocab.id] : undefined;
  const isCurrentLearned = activeEntry ? Boolean(vocabMap[activeEntry.vocab.id]?.isLearned) : false;
  const scoreTone = evaluation ? getScoreTone(evaluation.score) : null;
  const GradeIcon = scoreTone?.icon || CheckCircle2;
  const circumference = 2 * Math.PI * 40;
  const dashOffset = evaluation ? circumference * (1 - evaluation.score / 100) : circumference;

  return (
    <div className="space-y-5">
      {/* Compact Performance KPI Strip */}
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-4 sm:p-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800">
          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Đã luyện phát âm</div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {deckStats.practicedCount}{' '}
              <span className="text-xs font-medium text-slate-400">/ {entries.length} từ</span>
            </div>
          </div>
          <div className="space-y-1 pt-3 md:pt-0 md:pl-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Đạt chuẩn ≥ 80%</div>
            <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {deckStats.masteredCount}{' '}
              <span className="text-xs font-medium text-slate-400">từ</span>
            </div>
          </div>
          <div className="space-y-1 pt-3 md:pt-0 md:pl-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Điểm trung bình</div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {deckStats.practicedCount > 0 ? `${deckStats.averageBestScore}%` : '—'}
            </div>
          </div>
          <div className="space-y-1 pt-3 md:pt-0 md:pl-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Chuỗi đạt chuẩn phiên này</div>
            <div className="text-xl font-extrabold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
              {sessionStreak}
            </div>
          </div>
        </div>
      </div>

      {/* Two-Zone Sandbox Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Zone (Interactive Pronunciation Stage) */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-7 space-y-6">
          {!activeEntry ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-base font-bold text-slate-900 dark:text-white">
                {deckFilter === 'needs_work'
                  ? 'Tuyệt vời! Bạn đã phát âm đạt chuẩn ≥ 80% tất cả các từ trong nhóm này.'
                  : 'Chưa có từ nào đạt chuẩn ≥ 80% trong nhóm này.'}
              </p>
              <button
                type="button"
                onClick={() => setDeckFilter('all')}
                className="px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Xem toàn bộ danh sách
              </button>
            </div>
          ) : (
            <>
              {/* Top Stage Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Từ {activeIndex + 1} / {orderedEntries.length} ·{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {activeEntry.lesson.levelId === 'ESP'
                      ? 'Chuyên ngành'
                      : activeEntry.lesson.levelId}
                  </span>{' '}
                  · {activeEntry.lesson.topic}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasExample && (
                    <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => {
                          stopCapture();
                          setPracticeMode('word');
                          setEvaluation(null);
                          setErrorMessage(null);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          practiceMode === 'word'
                            ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Từ đơn
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopCapture();
                          setPracticeMode('example');
                          setEvaluation(null);
                          setErrorMessage(null);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          practiceMode === 'example'
                            ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Câu ví dụ
                      </button>
                    </div>
                  )}

                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => {
                        stopCapture();
                        setAccent('en-US');
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        accent === 'en-US'
                          ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      US
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopCapture();
                        setAccent('en-GB');
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        accent === 'en-GB'
                          ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      UK
                    </button>
                  </div>
                </div>
              </div>

              {/* Target Vocabulary Display */}
              <div className="text-center space-y-2.5 py-2">
                {practiceMode === 'word' ? (
                  <>
                    <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {activeEntry.vocab.word}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
                      <span className="font-mono text-[#D94E00] dark:text-[#FF8524]">
                        {activeEntry.vocab.ipa}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {activeEntry.vocab.partOfSpeech}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {activeEntry.vocab.meaningVi}
                      </span>
                    </div>
                    {currentRecord && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Kỷ lục từ này: <strong className="text-slate-800 dark:text-slate-200">{currentRecord.bestScore}%</strong> · {currentRecord.attempts} lần đọc
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug max-w-xl mx-auto">
                      "{activeEntry.vocab.exampleEn}"
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      {activeEntry.vocab.exampleVi}
                    </p>
                  </>
                )}

                {/* Audio Reference Controls */}
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      stopCapture();
                      speakEnglish(targetText, { accent, rate: 0.95 });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-[#FF6B00]" />
                    Nghe mẫu (1.0x)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopCapture();
                      speakEnglish(targetText, { accent, rate: 0.68 });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    Nghe chậm (0.7x)
                  </button>
                </div>
              </div>

              {/* Primary Mic Interaction Area */}
              {!supported ? (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/75 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
                  <MicOff className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>
                    Trình duyệt hiện tại chưa hỗ trợ Web Speech Recognition. Hãy mở ứng dụng bằng Chrome, Edge hoặc Safari để luyện chấm điểm phát âm trực tiếp bằng micro.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 py-1">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleToggleRecording}
                    className={`inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl text-sm font-bold transition-all whitespace-nowrap cursor-pointer disabled:opacity-75 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#FF6B00] ${
                      isProcessing
                        ? 'bg-slate-700 text-white'
                        : isListening
                          ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_0_26px_rgba(225,29,72,0.35)]'
                          : 'bg-[#FF6B00] hover:bg-[#E55900] text-white shadow-[0_0_20px_rgba(255,107,0,0.28)]'
                    }`}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Đang chấm điểm phát âm...
                      </>
                    ) : isListening ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        Đang lắng nghe — Nhấn để dừng
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5" />
                        {evaluation ? 'Đọc lại từ này' : 'Nhấn để nói & chấm điểm'}
                      </>
                    )}
                  </button>

                  {isListening && (
                    <div className="flex flex-col items-center gap-2 w-full">
                      <div className="flex items-center justify-center gap-1.5 h-7" aria-hidden="true">
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((bar) => (
                          <span
                            key={bar}
                            className={`w-1.5 rounded-full transition-all duration-150 ${
                              voiceActive ? 'bg-[#FF6B00]' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                            style={{
                              height: voiceActive ? `${10 + ((bar * 9) % 18)}px` : '6px',
                              animation: voiceActive
                                ? `pulse 0.65s ease-in-out ${bar * 80}ms infinite alternate`
                                : undefined,
                            }}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {interimText ? (
                          <>
                            Đang nhận diện:{' '}
                            <strong className="text-slate-900 dark:text-white">
                              "{interimText}"
                            </strong>
                          </>
                        ) : (
                          'Hãy phát âm to và rõ ràng vào micro...'
                        )}
                      </p>
                    </div>
                  )}

                  {!isListening && !isProcessing && !evaluation && !errorMessage && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Đạt từ 80 điểm trở lên lần đầu cho mỗi từ sẽ được thưởng +{PRONUNCIATION_PASS_EXP} Exp.
                    </p>
                  )}

                  {errorMessage && (
                    <div className="w-full rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/75 dark:bg-rose-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMessage}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Instant Pronunciation Evaluation Result */}
              {evaluation && scoreTone && (
                <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${scoreTone.surface}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="relative w-24 h-24 shrink-0 mx-auto sm:mx-0">
                      <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
                        <circle
                          cx="48"
                          cy="48"
                          r="40"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="8"
                          className="text-slate-200 dark:text-slate-800"
                        />
                        <circle
                          cx="48"
                          cy="48"
                          r="40"
                          fill="none"
                          stroke={scoreTone.stroke}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          className="transition-all duration-500 ease-out"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
                          {evaluation.score}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          điểm
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5 text-center sm:text-left">
                      <div className={`inline-flex items-center gap-1.5 text-base font-bold ${scoreTone.text}`}>
                        <GradeIcon className="w-4 h-4 shrink-0" />
                        <span>{evaluation.gradeLabelVi}</span>
                        {expJustEarned && (
                          <span className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524] ml-1">
                            · +{PRONUNCIATION_PASS_EXP} Exp
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                        {evaluation.feedbackVi}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Hệ thống nghe được:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          "{evaluation.transcript || '—'}"
                        </strong>
                      </p>
                    </div>
                  </div>

                  {/* Word-level feedback */}
                  {evaluation.wordBreakdown.length > 0 && (
                    <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap gap-2">
                      {evaluation.wordBreakdown.map((item, idx) => {
                        const isExact = item.status === 'exact';
                        const isClose = item.status === 'close';
                        return (
                          <span
                            key={`${item.target}-${idx}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                              isExact
                                ? 'bg-emerald-100/80 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                : isClose
                                  ? 'bg-amber-100/80 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                                  : 'bg-rose-100/80 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                            }`}
                          >
                            {isExact ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : isClose ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{item.target}</span>
                            {!isExact && item.spoken && (
                              <span className="opacity-75 font-normal">({item.spoken})</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Tailored phonetic tip */}
                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {evaluation.phoneticTipVi}
                  </div>

                  {evaluation.passed && !isCurrentLearned && isOnline && (
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        disabled={savingLearned}
                        onClick={() => void handleMarkLearned()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        {savingLearned ? 'Đang lưu...' : 'Đánh dấu đã thuộc từ này'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Navigation Footer */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => selectEntryByIndex(activeIndex - 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Từ trước
                </button>

                <div className="flex items-center gap-2">
                  {evaluation && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={handleToggleRecording}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Đọc lại
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => selectEntryByIndex(activeIndex + 1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs sm:text-sm font-semibold transition-opacity whitespace-nowrap cursor-pointer"
                  >
                    Từ tiếp theo
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Zone (Control & Word List Deck) */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 cockpit-radar-panel overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Danh sách luyện tập
              </h3>
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Xáo trộn
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/70">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'needs_work', label: 'Chưa đạt' },
                { id: 'mastered', label: 'Đạt ≥80%' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDeckFilter(tab.id as typeof deckFilter)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    deckFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
            {orderedEntries.slice(0, 120).map((entry, idx) => {
              const rec = history[entry.vocab.id];
              const isSelected = activeEntry?.vocab.id === entry.vocab.id;
              return (
                <button
                  key={entry.vocab.id}
                  type="button"
                  onClick={() => selectEntryByIndex(idx)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-50/75 dark:bg-amber-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span
                        className={`text-sm font-bold truncate ${
                          isSelected
                            ? 'text-[#D94E00] dark:text-[#FF8524]'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {entry.vocab.word}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 truncate">
                        {entry.vocab.ipa}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {entry.vocab.meaningVi}
                    </p>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    {rec ? (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold ${
                          rec.bestScore >= 80
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : rec.bestScore >= 55
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {rec.bestScore >= 80 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Mic className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {rec.bestScore}%
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Chưa thử</span>
                    )}
                  </div>
                </button>
              );
            })}
            {orderedEntries.length > 120 && (
              <div className="p-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                Đang hiển thị 120 từ đầu tiên. Lọc theo cấp độ để tập trung luyện chuyên sâu hơn.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
