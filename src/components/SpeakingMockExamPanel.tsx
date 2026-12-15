import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  History,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  SPEAKING_MOCK_PACKS,
  SPEAKING_TRACK_META,
  type SpeakingMockTestPack,
  type SpeakingMockTrack,
} from '../data/speakingMockTests';
import { playCorrectBeep } from '../utils/cockpitAudio';
import { parseApiJsonResponse } from '../utils/safeJsonResponse';
import {
  isSpeechRecognitionSupported,
  startContinuousSpeechCapture,
  type ContinuousSpeechController,
} from '../utils/pronunciationScorer';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';

interface RecordedAnswer {
  questionIndex: number;
  partLabel: string;
  question: string;
  transcript: string;
  durationSec: number;
  avgConfidence: number;
}

interface SpeakingCriterionScore {
  score: number;
  band: number;
  commentVi: string;
}

interface SpeakingQuestionFeedback {
  questionIndex: number;
  feedbackVi: string;
  upgradedAnswerEn: string;
}

interface SpeakingEvaluationResult {
  overallScore: number;
  speakingBand: number;
  estimatedCefr: string;
  totalWords: number;
  totalDurationSec: number;
  estimatedWpm: number;
  meanConfidence: number;
  summaryVi: string;
  pronunciationAdviceVi: string;
  criteria: {
    fluencyCoherence: SpeakingCriterionScore;
    pronunciationClarity: SpeakingCriterionScore;
    lexicalResource: SpeakingCriterionScore;
    grammarRange: SpeakingCriterionScore;
  };
  questionFeedback: SpeakingQuestionFeedback[];
}

interface StoredSpeakingMock {
  id: string;
  track: SpeakingMockTrack;
  packId: string;
  packTitle: string;
  accent: SpeechAccent;
  answers: RecordedAnswer[];
  evaluation: SpeakingEvaluationResult;
  createdAt: number;
}

interface SpeakingMockExamPanelProps {
  accent: SpeechAccent;
  onChangeAccent: (accent: SpeechAccent) => void;
}

const HISTORY_KEY_PREFIX = 'pilot_ai_speaking_mock_v1';
const MOCK_SPEAKING_REWARD_EXP = 20;

function loadSpeakingHistory(uid?: string | null): StoredSpeakingMock[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = uid ? `${HISTORY_KEY_PREFIX}_${uid}` : `${HISTORY_KEY_PREFIX}_guest`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredSpeakingMock[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveSpeakingHistory(uid: string | null | undefined, list: StoredSpeakingMock[]): void {
  if (typeof window === 'undefined') return;
  try {
    const key = uid ? `${HISTORY_KEY_PREFIX}_${uid}` : `${HISTORY_KEY_PREFIX}_guest`;
    window.localStorage.setItem(key, JSON.stringify(list.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function getScoreStroke(score: number): string {
  if (score >= 85) return '#059669';
  if (score >= 70) return '#0284C7';
  if (score >= 55) return '#D97706';
  return '#DC2626';
}

export function SpeakingMockExamPanel({
  accent,
  onChangeAccent,
}: SpeakingMockExamPanelProps) {
  const { profile, firebaseUser, awardBonusGems, addToast } = useApp();
  const uid = profile?.uid || firebaseUser?.uid || null;

  const [track, setTrack] = useState<SpeakingMockTrack>('ielts_full');
  const [selectedPackId, setSelectedPackId] = useState<string>(SPEAKING_MOCK_PACKS[0].id);
  const [phase, setPhase] = useState<'lobby' | 'exam' | 'result'>('lobby');
  const [blindListening, setBlindListening] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<StoredSpeakingMock[]>(() => loadSpeakingHistory(uid));

  // In-exam state
  const [currentIdx, setCurrentIdx] = useState(0);
  const [prepRemaining, setPrepRemaining] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [draftTranscript, setDraftTranscript] = useState('');
  const [draftConfidence, setDraftConfidence] = useState(0.85);
  const [draftDurationSec, setDraftDurationSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [recordedAnswers, setRecordedAnswers] = useState<Record<number, RecordedAnswer>>({});

  // Grading & result state
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [resultData, setResultData] = useState<{
    packTitle: string;
    answers: RecordedAnswer[];
    evaluation: SpeakingEvaluationResult;
  } | null>(null);

  const speechControllerRef = useRef<ContinuousSpeechController | null>(null);
  const supported = isSpeechRecognitionSupported();

  useEffect(() => {
    setHistory(loadSpeakingHistory(uid));
  }, [uid]);

  const stopRecordingSafely = useCallback(() => {
    if (speechControllerRef.current) {
      speechControllerRef.current.abort();
      speechControllerRef.current = null;
    }
    setIsRecording(false);
    setVoiceActive(false);
  }, []);

  useEffect(() => {
    return () => {
      if (speechControllerRef.current) {
        speechControllerRef.current.abort();
        speechControllerRef.current = null;
      }
      stopSpeaking();
    };
  }, []);

  const trackPacks = useMemo<SpeakingMockTestPack[]>(
    () => SPEAKING_MOCK_PACKS.filter((p) => p.track === track),
    [track]
  );

  const activePack = useMemo<SpeakingMockTestPack>(
    () => trackPacks.find((p) => p.id === selectedPackId) || trackPacks[0],
    [trackPacks, selectedPackId]
  );

  const activeQuestion = activePack.questions[currentIdx] || activePack.questions[0];

  // Prep countdown timer (for IELTS Part 2 Cue Card)
  useEffect(() => {
    if (phase !== 'exam' || prepRemaining <= 0) return;
    const id = window.setInterval(() => {
      setPrepRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, prepRemaining]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setRecordElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const loadQuestionIntoStage = useCallback(
    (pack: SpeakingMockTestPack, idx: number, existingMap: Record<number, RecordedAnswer>) => {
      stopRecordingSafely();
      stopSpeaking();
      const q = pack.questions[idx];
      if (!q) return;

      const existing = existingMap[idx];
      setCurrentIdx(idx);
      setPrepRemaining(existing ? 0 : q.prepSeconds ?? 0);
      setDraftTranscript(existing?.transcript ?? '');
      setDraftConfidence(existing?.avgConfidence ?? 0.85);
      setDraftDurationSec(existing?.durationSec ?? 0);
      setRecordElapsedSec(0);
      setMicError(null);

      // Examiner speaks the question aloud automatically
      window.setTimeout(() => {
        speakEnglish(q.questionEn, { accent, rate: 0.94 });
      }, 200);
    },
    [accent, stopRecordingSafely]
  );

  const handleStartExam = () => {
    setRecordedAnswers({});
    setEvalError(null);
    setResultData(null);
    setPhase('exam');
    loadQuestionIntoStage(activePack, 0, {});
  };

  const handleSelectTrack = (nextTrack: SpeakingMockTrack) => {
    stopRecordingSafely();
    stopSpeaking();
    setTrack(nextTrack);
    const first = SPEAKING_MOCK_PACKS.find((p) => p.track === nextTrack);
    if (first) setSelectedPackId(first.id);
    if (phase === 'exam') setPhase('lobby');
  };

  const handleToggleRecording = () => {
    if (!activeQuestion) return;

    if (isRecording) {
      speechControllerRef.current?.stop();
      setIsRecording(false);
      setVoiceActive(false);
      return;
    }

    stopSpeaking();
    setPrepRemaining(0);
    setMicError(null);
    setRecordElapsedSec(0);
    setIsRecording(true);
    setVoiceActive(false);

    const baseText = draftTranscript.trim();

    speechControllerRef.current = startContinuousSpeechCapture({
      accent,
      autoRestartOnSilence: true,
      maxDurationMs: (activeQuestion.speakSeconds + 15) * 1000,
      onStart: () => setIsRecording(true),
      onSound: () => setVoiceActive(true),
      onTranscriptChange: ({ combinedText, avgConfidence }) => {
        setVoiceActive(true);
        const merged = [baseText, combinedText].filter(Boolean).join(' ').trim();
        setDraftTranscript(merged);
        setDraftConfidence(avgConfidence);
      },
      onComplete: ({ transcript, avgConfidence, durationSec }) => {
        setIsRecording(false);
        setVoiceActive(false);
        speechControllerRef.current = null;
        const merged = [baseText, transcript].filter(Boolean).join(' ').trim();
        if (merged) {
          setDraftTranscript(merged);
          setDraftConfidence(avgConfidence);
          setDraftDurationSec((prev) => prev + durationSec);
        }
      },
      onError: (code, msgVi) => {
        setIsRecording(false);
        setVoiceActive(false);
        speechControllerRef.current = null;
        if (code !== 'aborted') {
          setMicError(msgVi);
        }
      },
    });
  };

  const persistCurrentDraft = useCallback((): Record<number, RecordedAnswer> => {
    if (!activeQuestion) return recordedAnswers;
    const cleaned = draftTranscript.trim();
    if (!cleaned) return recordedAnswers;
    const effectiveSec = Math.max(
      draftDurationSec,
      recordElapsedSec,
      Math.max(4, Math.round(cleaned.split(/\s+/).filter(Boolean).length / 2.2))
    );
    const entry: RecordedAnswer = {
      questionIndex: currentIdx,
      partLabel: activeQuestion.partLabel,
      question: activeQuestion.questionEn,
      transcript: cleaned,
      durationSec: effectiveSec,
      avgConfidence: draftConfidence,
    };
    const nextMap = { ...recordedAnswers, [currentIdx]: entry };
    setRecordedAnswers(nextMap);
    return nextMap;
  }, [
    activeQuestion,
    recordedAnswers,
    draftTranscript,
    draftDurationSec,
    recordElapsedSec,
    currentIdx,
    draftConfidence,
  ]);

  const handleNextQuestion = () => {
    stopRecordingSafely();
    const updatedMap = persistCurrentDraft();
    if (currentIdx + 1 < activePack.questions.length) {
      loadQuestionIntoStage(activePack, currentIdx + 1, updatedMap);
    }
  };

  const handleSubmitExam = async () => {
    stopRecordingSafely();
    stopSpeaking();
    const finalMap = persistCurrentDraft();
    const answerList = activePack.questions
      .map((_, idx) => finalMap[idx])
      .filter((a): a is RecordedAnswer => Boolean(a && a.transcript.trim().length > 0));

    if (answerList.length === 0) {
      setEvalError('Bạn cần trả lời ít nhất 1 câu hỏi trước khi nộp bài chấm Speaking.');
      return;
    }

    setEvalError(null);
    setIsEvaluating(true);

    try {
      const res = await fetch('/api/ai/speaking-evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track: activePack.track,
          packTitle: activePack.titleVi,
          targetLevel: activePack.targetLevel,
          accent,
          answers: answerList,
        }),
      });

      const data = await parseApiJsonResponse<SpeakingEvaluationResult>(
        res,
        'Không thể chấm bài Speaking lúc này. Vui lòng thử lại.'
      );

      playCorrectBeep();
      setResultData({
        packTitle: activePack.titleVi,
        answers: answerList,
        evaluation: data,
      });
      setPhase('result');

      const stored: StoredSpeakingMock = {
        id: `sp_${Date.now()}`,
        track: activePack.track,
        packId: activePack.id,
        packTitle: activePack.titleVi,
        accent,
        answers: answerList,
        evaluation: data,
        createdAt: Date.now(),
      };
      setHistory((prev) => {
        const next = [stored, ...prev].slice(0, 12);
        saveSpeakingHistory(uid, next);
        return next;
      });

      awardBonusGems(0, 'Hoàn thành Thi thử Speaking AI', MOCK_SPEAKING_REWARD_EXP);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Lỗi kết nối máy chủ chấm Speaking. Vui lòng thử lại.';
      setEvalError(msg);
      addToast('error', msg);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleLoadHistoryItem = (item: StoredSpeakingMock) => {
    stopRecordingSafely();
    stopSpeaking();
    setResultData({
      packTitle: item.packTitle,
      answers: item.answers,
      evaluation: item.evaluation,
    });
    setPhase('result');
    setShowHistory(false);
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveSpeakingHistory(uid, next);
      return next;
    });
  };

  const answeredCount = useMemo(() => {
    const set = new Set<number>(Object.keys(recordedAnswers).map(Number));
    if (draftTranscript.trim().length > 0) set.add(currentIdx);
    return set.size;
  }, [recordedAnswers, draftTranscript, currentIdx]);

  const draftWordCount = draftTranscript.trim()
    ? draftTranscript.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="space-y-5">
      {/* Top Track & Accent Controls */}
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl self-start">
            {SPEAKING_TRACK_META.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTrack(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  track === t.id
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.shortLabelVi}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => onChangeAccent('en-US')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  accent === 'en-US'
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Anh – Mỹ (US)
              </button>
              <button
                type="button"
                onClick={() => onChangeAccent('en-GB')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  accent === 'en-GB'
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Anh – Anh (UK)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                showHistory
                  ? 'border-[#FF6B00] bg-amber-50 dark:bg-amber-950/50 text-[#D94E00] dark:text-[#FF8524]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Lịch sử thi ({history.length})
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {SPEAKING_TRACK_META.find((t) => t.id === track)?.descriptionVi}
        </p>
      </div>

      {/* History Drawer */}
      {showHistory && (
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Lịch sử bài thi thử Speaking
          </h3>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
              Chưa có lịch sử thi Speaking. Hãy hoàn thành một đề thi thử để theo dõi tiến bộ Band điểm!
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadHistoryItem(item)}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {item.packTitle}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Band{' '}
                      <strong className="text-[#D94E00] dark:text-[#FF8524]">
                        {item.evaluation.speakingBand.toFixed(1)}
                      </strong>{' '}
                      · {item.evaluation.overallScore}/100 · {item.evaluation.estimatedCefr} ·{' '}
                      {item.evaluation.estimatedWpm} WPM ·{' '}
                      {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadHistoryItem(item)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Xem bảng điểm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistoryItem(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Xóa lịch sử thi"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PHASE 1: EXAM LOBBY */}
      {phase === 'lobby' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Pack selector */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Chọn bộ đề thi thử ({trackPacks.length} đề)
            </h3>
            <div className="space-y-2.5">
              {trackPacks.map((pack) => {
                const selected = pack.id === activePack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setSelectedPackId(pack.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#FF6B00] bg-amber-50/60 dark:bg-amber-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40'
                    }`}
                  >
                    <div
                      className={`text-sm font-bold ${
                        selected
                          ? 'text-[#D94E00] dark:text-[#FF8524]'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {pack.titleVi}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                      {pack.subtitleVi} · ~{pack.estimatedMinutes} phút · Mục tiêu {pack.targetLevel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Preview & Launch */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
                Cấu trúc phòng thi mô phỏng · {activePack.questions.length} câu hỏi
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {activePack.titleVi}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Giám khảo AI sẽ đọc câu hỏi bằng giọng nói chuẩn, bạn trả lời qua Micro và nhận bảng điểm 4 tiêu chí kèm câu mẫu nâng cấp Band cao (+{MOCK_SPEAKING_REWARD_EXP} Exp).
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800">
              {activePack.questions.map((q, idx) => (
                <div key={q.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Câu {idx + 1} · {q.partLabel}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {q.questionEn}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                    {q.speakSeconds}s
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setBlindListening((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#D94E00] dark:hover:text-[#FF8524] cursor-pointer"
              >
                {blindListening ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {blindListening
                  ? 'Chế độ phòng thi: Ẩn chữ câu hỏi (chỉ nghe)'
                  : 'Hiển thị kèm chữ câu hỏi giám khảo'}
              </button>

              <button
                type="button"
                onClick={handleStartExam}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-sm font-bold transition-colors shadow-[0_0_18px_rgba(255,107,0,0.28)] whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Bắt đầu phòng thi Speaking
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: ACTIVE SPEAKING EXAM STAGE */}
      {phase === 'exam' && activeQuestion && (
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-7 space-y-6">
          {/* Progress Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                Câu {currentIdx + 1} / {activePack.questions.length} · {activeQuestion.partLabel}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {activePack.titleVi}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBlindListening((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {blindListening ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {blindListening ? 'Hiện câu hỏi' : 'Ẩn câu hỏi'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopRecordingSafely();
                  stopSpeaking();
                  setPhase('lobby');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Thoát đề
              </button>
            </div>
          </div>

          {/* Stepper Bar */}
          <div className="flex items-center gap-1.5">
            {activePack.questions.map((q, idx) => {
              const isDone = Boolean(recordedAnswers[idx]?.transcript);
              const isCurr = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    const saved = persistCurrentDraft();
                    loadQuestionIntoStage(activePack, idx, saved);
                  }}
                  className={`flex-1 h-2 rounded-full transition-colors cursor-pointer ${
                    isCurr
                      ? 'bg-[#FF6B00]'
                      : isDone
                        ? 'bg-emerald-500'
                        : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                  title={`Chuyển tới Câu ${idx + 1}`}
                  aria-label={`Chuyển tới Câu ${idx + 1}`}
                />
              );
            })}
          </div>

          {/* Examiner Question Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Giám khảo AI hỏi:
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakEnglish(activeQuestion.questionEn, { accent, rate: 0.94 })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B00]/50 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#FF6B00]" />
                  Nghe lại (1.0x)
                </button>
                <button
                  type="button"
                  onClick={() => speakEnglish(activeQuestion.questionEn, { accent, rate: 0.74 })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-500/50 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Nghe chậm (0.75x)
                </button>
              </div>
            </div>

            {blindListening ? (
              <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Chế độ luyện nghe thuần đang bật — nhấn "Nghe lại" để nghe giám khảo đọc câu hỏi hoặc "Hiện câu hỏi" khi cần.
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
                  &ldquo;{activeQuestion.questionEn}&rdquo;
                </p>

                {activeQuestion.cueCardBullets && activeQuestion.cueCardBullets.length > 0 && (
                  <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 p-4 space-y-1.5">
                    <div className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
                      Gợi ý Cue Card (You should say):
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                      {activeQuestion.cueCardBullets.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gợi ý chiến thuật: {activeQuestion.hintVi}
                </p>
              </div>
            )}
          </div>

          {/* Part 2 Prep Countdown (if active) */}
          {prepRemaining > 0 && (
            <div className="rounded-xl border border-sky-200 dark:border-sky-900/70 bg-sky-50/70 dark:bg-sky-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-800 dark:text-sky-200 tabular-nums">
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  Thời gian chuẩn bị ý tưởng Part 2: <strong>{formatClock(prepRemaining)}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPrepRemaining(0)}
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
              >
                Bỏ qua chuẩn bị · Bắt đầu nói ngay
              </button>
            </div>
          )}

          {/* Voice Recording Zone */}
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-3 py-2">
              {!supported ? (
                <div className="w-full rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                  <MicOff className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Trình duyệt này chưa hỗ trợ ghi âm Speech Recognition. Bạn vẫn có thể gõ câu trả lời tiếng Anh vào khung bên dưới để Giám khảo AI chấm điểm!
                  </span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleToggleRecording}
                    className={`inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                      isRecording
                        ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_0_26px_rgba(225,29,72,0.35)]'
                        : 'bg-[#FF6B00] hover:bg-[#E55900] text-white shadow-[0_0_20px_rgba(255,107,0,0.28)]'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        Đang ghi âm ({formatClock(recordElapsedSec)} / {formatClock(activeQuestion.speakSeconds)}) · Nhấn để dừng
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5" />
                        {draftTranscript.trim()
                          ? 'Nói bổ sung / Ghi âm tiếp'
                          : 'Nhấn Micro để trả lời câu hỏi'}
                      </>
                    )}
                  </button>

                  {isRecording && (
                    <div className="flex items-center justify-center gap-1.5 h-6" aria-hidden="true">
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((bar) => (
                        <span
                          key={bar}
                          className={`w-1.5 rounded-full transition-all duration-150 ${
                            voiceActive ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                          style={{
                            height: voiceActive ? `${10 + ((bar * 9) % 16)}px` : '6px',
                            animation: voiceActive
                              ? `pulse 0.65s ease-in-out ${bar * 75}ms infinite alternate`
                              : undefined,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}

              {micError && (
                <div className="w-full rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/75 dark:bg-rose-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{micError}</span>
                </div>
              )}
            </div>

            {/* Live Transcript Box (Editable) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Bản ghi câu trả lời của bạn (tự động chuyển giọng nói thành chữ):</span>
                <div className="flex items-center gap-3">
                  <span>{draftWordCount} từ</span>
                  {draftTranscript.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        stopRecordingSafely();
                        setDraftTranscript('');
                        setDraftDurationSec(0);
                      }}
                      className="text-slate-400 hover:text-rose-600 font-medium cursor-pointer"
                    >
                      Xóa trả lời này
                    </button>
                  )}
                </div>
              </div>
              <textarea
                rows={4}
                value={draftTranscript}
                onChange={(e) => setDraftTranscript(e.target.value)}
                placeholder="Nhấn nút Micro ở trên để trả lời bằng giọng nói (hoặc gõ trực tiếp nếu bạn không tiện dùng Micro)..."
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#FF6B00] resize-y"
              />
            </div>

            {evalError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/75 dark:bg-rose-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{evalError}</span>
              </div>
            )}

            {/* Navigation & Submit Row */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Đã trả lời: <strong>{answeredCount}</strong> / {activePack.questions.length} câu
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {currentIdx + 1 < activePack.questions.length && (
                  <button
                    type="button"
                    disabled={isEvaluating}
                    onClick={handleNextQuestion}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs sm:text-sm font-bold transition-opacity whitespace-nowrap cursor-pointer"
                  >
                    Lưu &amp; Câu tiếp theo
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={isEvaluating || answeredCount === 0}
                  onClick={() => void handleSubmitExam()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shadow-[0_0_16px_rgba(255,107,0,0.24)] cursor-pointer"
                >
                  {isEvaluating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Giám khảo AI đang chấm Speaking...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      {currentIdx + 1 === activePack.questions.length
                        ? 'Hoàn tất & Chấm điểm AI'
                        : 'Nộp sớm & Chấm điểm AI'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 3: SPEAKING SCORECARD */}
      {phase === 'result' && resultData && (
        <div className="space-y-5">
          {/* Overall Band & 4 Criteria */}
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-5">
                {(() => {
                  const circ = 2 * Math.PI * 40;
                  const offset = circ * (1 - resultData.evaluation.overallScore / 100);
                  return (
                    <div className="relative w-24 h-24 shrink-0">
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
                          stroke={getScoreStroke(resultData.evaluation.overallScore)}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={circ}
                          strokeDashoffset={offset}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
                          {resultData.evaluation.overallScore}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          / 100
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-1 tabular-nums">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Speaking Band dự kiến · {resultData.packTitle}
                  </div>
                  <div className="text-3xl font-extrabold text-[#D94E00] dark:text-[#FF8524] leading-none">
                    Band {resultData.evaluation.speakingBand.toFixed(1)}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    CEFR {resultData.evaluation.estimatedCefr} · {resultData.evaluation.estimatedWpm} từ/phút ·{' '}
                    {resultData.evaluation.totalWords} từ trong {resultData.evaluation.totalDurationSec}s
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleStartExam}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Thi lại đề này
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('lobby')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55900] text-white text-xs font-bold cursor-pointer"
                >
                  Chọn đề thi khác
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <Award className="w-4 h-4" />
                <span>Nhận xét tổng quan từ Giám khảo Speaking AI</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {resultData.evaluation.summaryVi}
              </p>
              {resultData.evaluation.pronunciationAdviceVi && (
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong>Lời khuyên ngữ điệu &amp; nhịp nói:</strong>{' '}
                  {resultData.evaluation.pronunciationAdviceVi}
                </p>
              )}
            </div>

            {/* 4 Criteria Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  key: 'fluencyCoherence',
                  label: 'Độ trôi chảy & Mạch lạc (Fluency)',
                  data: resultData.evaluation.criteria.fluencyCoherence,
                },
                {
                  key: 'pronunciationClarity',
                  label: 'Phát âm & Độ rõ ràng (Pronunciation)',
                  data: resultData.evaluation.criteria.pronunciationClarity,
                },
                {
                  key: 'lexicalResource',
                  label: 'Vốn từ vựng & Diễn đạt (Lexical)',
                  data: resultData.evaluation.criteria.lexicalResource,
                },
                {
                  key: 'grammarRange',
                  label: 'Ngữ pháp & Cấu trúc câu (Grammar)',
                  data: resultData.evaluation.criteria.grammarRange,
                },
              ].map((crit) => (
                <div
                  key={crit.key}
                  className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 tabular-nums">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {crit.label}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {crit.data.score}/100 · Band {crit.data.band.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${crit.data.score}%`,
                        backgroundColor: getScoreStroke(crit.data.score),
                      }}
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {crit.data.commentVi}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Per-Question Coaching & Upgraded Spoken Samples */}
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF6B00]" />
              Phân tích từng câu &amp; Câu trả lời mẫu chuẩn Band cao (Nhấn loa để luyện Shadowing)
            </h3>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {resultData.answers.map((ans, idx) => {
                const fb =
                  resultData.evaluation.questionFeedback.find(
                    (f) => f.questionIndex === ans.questionIndex
                  ) || resultData.evaluation.questionFeedback[idx];

                return (
                  <div key={`${ans.questionIndex}-${idx}`} className="py-5 first:pt-2 last:pb-0 space-y-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
                        Câu {idx + 1} · {ans.partLabel}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ans.question}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
                        <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                          Câu trả lời của bạn ({ans.durationSec}s):
                        </div>
                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                          &ldquo;{ans.transcript}&rdquo;
                        </p>
                        {fb?.feedbackVi && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200/70 dark:border-slate-800 leading-relaxed">
                            {fb.feedbackVi}
                          </p>
                        )}
                      </div>

                      {fb?.upgradedAnswerEn && (
                        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Gợi ý nói tự nhiên chuẩn Band cao:
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                speakEnglish(fb.upgradedAnswerEn, { accent, rate: 0.92 })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 shrink-0 cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              Nghe mẫu
                            </button>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                            &ldquo;{fb.upgradedAnswerEn}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
