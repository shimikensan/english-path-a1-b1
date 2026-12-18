import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Square,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LessonDoc, VocabularyItem } from '../types';
import { playCorrectBeep } from '../utils/cockpitAudio';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';
import {
  evaluatePronunciation,
  isPronunciationCaptureSupported,
  loadPronunciationHistory,
  savePronunciationRecord,
  startPronunciationCapture,
  type PronunciationEvaluation,
  type PronunciationSessionController,
  type StoredPronunciationRecord,
} from '../utils/pronunciationScorer';

interface PronunciationCoachModalProps {
  isOpen: boolean;
  onClose: () => void;
  vocab: VocabularyItem | null;
  lesson?: LessonDoc | null;
  defaultAccent?: SpeechAccent;
  onScoreSaved?: (history: Record<string, StoredPronunciationRecord>) => void;
}

const PRONUNCIATION_PASS_EXP = 5;

function getGradeVisuals(score: number) {
  if (score >= 90) {
    return {
      stroke: '#059669',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      surfaceClass:
        'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/70',
      icon: CheckCircle2,
    };
  }
  if (score >= 75) {
    return {
      stroke: '#0284C7',
      textClass: 'text-sky-700 dark:text-sky-400',
      surfaceClass: 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900/70',
      icon: CheckCircle2,
    };
  }
  if (score >= 55) {
    return {
      stroke: '#D97706',
      textClass: 'text-amber-700 dark:text-amber-400',
      surfaceClass:
        'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70',
      icon: AlertTriangle,
    };
  }
  return {
    stroke: '#DC2626',
    textClass: 'text-rose-700 dark:text-rose-400',
    surfaceClass: 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/70',
    icon: XCircle,
  };
}

export function PronunciationCoachModal({
  isOpen,
  onClose,
  vocab,
  lesson,
  defaultAccent = 'en-US',
  onScoreSaved,
}: PronunciationCoachModalProps) {
  const { profile, firebaseUser, vocabMap, isOnline, toggleVocabState, awardBonusGems, addToast } =
    useApp();
  const uid = profile?.uid || firebaseUser?.uid || null;

  const [accent, setAccent] = useState<SpeechAccent>(defaultAccent);
  const [practiceMode, setPracticeMode] = useState<'word' | 'example'>('word');
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<PronunciationEvaluation | null>(null);
  const [record, setRecord] = useState<StoredPronunciationRecord | null>(null);
  const [expJustEarned, setExpJustEarned] = useState(false);
  const [savingLearned, setSavingLearned] = useState(false);

  const controllerRef = useRef<PronunciationSessionController | null>(null);
  const supported = isPronunciationCaptureSupported();
  const vocabId = vocab?.id ?? null;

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
    setAccent(defaultAccent);
  }, [defaultAccent]);

  useEffect(() => {
    if (!isOpen || !vocabId) {
      stopCapture();
      stopSpeaking();
      return;
    }
    stopCapture();
    setPracticeMode('word');
    setInterimText('');
    setErrorMessage(null);
    setEvaluation(null);
    setExpJustEarned(false);
    const history = loadPronunciationHistory(uid);
    setRecord(history[vocabId] || null);
  }, [isOpen, vocabId, uid, stopCapture]);

  useEffect(() => {
    return () => {
      if (controllerRef.current) {
        controllerRef.current.abort();
        controllerRef.current = null;
      }
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!isOpen || !vocab) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCapture();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, vocab, onClose, stopCapture]);

  if (!isOpen || !vocab || typeof document === 'undefined') return null;

  const hasExample = Boolean(vocab.exampleEn && vocab.exampleEn.trim().length > 0);
  const targetText = practiceMode === 'example' && hasExample ? vocab.exampleEn : vocab.word;
  const isLearned = Boolean(vocabMap[vocab.id]?.isLearned);

  const handleListenSample = (rate: number) => {
    stopCapture();
    speakEnglish(targetText, { accent, rate });
  };

  const handleToggleRecording = () => {
    if (isProcessing) return;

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

    controllerRef.current = startPronunciationCapture({
      accent,
      timeoutMs: practiceMode === 'example' ? 11000 : 7500,
      onAudioStart: () => {
        setIsProcessing(false);
        setIsListening(true);
      },
      onSoundStart: () => {
        setVoiceActive(true);
      },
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
          ipa: practiceMode === 'word' ? vocab.ipa : undefined,
          accent,
        });
        setEvaluation(result);

        if (result.passed) {
          playCorrectBeep();
        }

        // Persist best pronunciation score for this vocabulary item
        const saved = savePronunciationRecord({
          uid,
          vocabId: vocab.id,
          word: vocab.word,
          evaluation: result,
        });
        setRecord(saved.record);
        onScoreSaved?.(saved.history);

        if (saved.newlyPassedForExp) {
          setExpJustEarned(true);
          awardBonusGems(0, `Phát âm chuẩn từ "${vocab.word}"`, PRONUNCIATION_PASS_EXP);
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
  };

  const handleMarkLearned = async () => {
    if (!lesson || !isOnline) return;
    setSavingLearned(true);
    try {
      await toggleVocabState(lesson, vocab, { isLearned: true });
      playCorrectBeep();
    } catch {
      addToast('error', 'Không thể cập nhật trạng thái từ vựng.');
    } finally {
      setSavingLearned(false);
    }
  };

  const gradeVisual = evaluation ? getGradeVisuals(evaluation.score) : null;
  const GradeIcon = gradeVisual?.icon || CheckCircle2;
  const circumference = 2 * Math.PI * 36;
  const dashOffset = evaluation ? circumference * (1 - evaluation.score / 100) : circumference;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-hidden"
      onClick={() => {
        stopCapture();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Luyện phát âm từ ${vocab.word}`}
        className="w-full max-w-xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] bg-white dark:bg-slate-900 cockpit-radar-panel overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Chấm điểm phát âm bằng giọng nói
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lesson ? `${lesson.levelId === 'ESP' ? 'Chuyên ngành' : lesson.levelId} · ${lesson.topic}` : 'Luyện ngữ âm chuẩn'}
              {record ? ` · Cao nhất: ${record.bestScore}% (${record.attempts} lần đọc)` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCapture();
              onClose();
            }}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            aria-label="Đóng cửa sổ chấm phát âm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
          {/* Controls bar: Word vs Example & US vs UK */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {hasExample ? (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    stopCapture();
                    setPracticeMode('word');
                    setEvaluation(null);
                    setErrorMessage(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    practiceMode === 'word'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Đọc từ đơn
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCapture();
                    setPracticeMode('example');
                    setEvaluation(null);
                    setErrorMessage(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    practiceMode === 'example'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Đọc câu ví dụ
                </button>
              </div>
            ) : (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Chế độ đọc từ đơn
              </span>
            )}

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  stopCapture();
                  setAccent('en-US');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  accent === 'en-US'
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Anh – Mỹ (US)
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCapture();
                  setAccent('en-GB');
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  accent === 'en-GB'
                    ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Anh – Anh (UK)
              </button>
            </div>
          </div>

          {/* Target Prompt Display */}
          <div className="text-center space-y-2 py-3 border-y border-slate-100 dark:border-slate-800">
            {practiceMode === 'word' ? (
              <>
                <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {vocab.word}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
                  <span className="font-mono text-[#D94E00] dark:text-[#FF8524]">{vocab.ipa}</span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">{vocab.partOfSpeech}</span>
                  <span className="text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {vocab.meaningVi}
                  </span>
                </div>
              </>
            ) : (
              <>
                <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                  "{vocab.exampleEn}"
                </p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {vocab.exampleVi}
                </p>
              </>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleListenSample(0.95)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#FF6B00]" />
                Nghe mẫu (1.0x)
              </button>
              <button
                type="button"
                onClick={() => handleListenSample(0.68)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                Nghe chậm (0.7x)
              </button>
            </div>
          </div>

          {/* Interactive Voice Capture Area */}
          {!supported ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
              <MicOff className="w-4 h-4 shrink-0 mt-0.5" />
              <p>
                Trình duyệt hiện tại chưa hỗ trợ Web Speech Recognition. Vui lòng sử dụng Google Chrome, Microsoft Edge hoặc Safari mới nhất để sử dụng chấm điểm giọng nói.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleToggleRecording}
                className={`inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl text-sm font-bold transition-all whitespace-nowrap cursor-pointer disabled:opacity-75 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#FF6B00] ${
                  isProcessing
                    ? 'bg-slate-700 text-white'
                    : isListening
                      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_0_24px_rgba(225,29,72,0.35)]'
                      : 'bg-[#FF6B00] hover:bg-[#E55900] text-white shadow-[0_0_18px_rgba(255,107,0,0.28)]'
                }`}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang chấm điểm phát âm...
                  </>
                ) : isListening ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    Đang lắng nghe — Nhấn để dừng
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    {evaluation ? 'Đọc lại để cải thiện điểm' : 'Nhấn để bắt đầu đọc'}
                  </>
                )}
              </button>

              {/* Acoustic Waveform Indicator while listening */}
              {isListening && (
                <div className="flex flex-col items-center gap-2 w-full">
                  <div className="flex items-center justify-center gap-1.5 h-7" aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5, 6].map((bar) => (
                      <span
                        key={bar}
                        className={`w-1.5 rounded-full transition-all duration-150 ${
                          voiceActive ? 'bg-[#FF6B00]' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                        style={{
                          height: voiceActive
                            ? `${12 + ((bar * 7) % 16)}px`
                            : '6px',
                          animation: voiceActive
                            ? `pulse 0.7s ease-in-out ${bar * 90}ms infinite alternate`
                            : undefined,
                        }}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 text-center">
                    {interimText ? (
                      <>
                        Đang nhận diện:{' '}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          "{interimText}"
                        </span>
                      </>
                    ) : (
                      'Hãy đọc to và rõ từ tiếng Anh ở trên...'
                    )}
                  </p>
                </div>
              )}

              {errorMessage && (
                <div className="w-full rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/75 dark:bg-rose-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>
          )}

          {/* Evaluation Result */}
          {evaluation && gradeVisual && (
            <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${gradeVisual.surfaceClass}`}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {/* Score Gauge */}
                <div className="relative w-20 h-20 shrink-0 mx-auto sm:mx-0">
                  <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
                    <circle
                      cx="44"
                      cy="44"
                      r="36"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      className="text-slate-200 dark:text-slate-800"
                    />
                    <circle
                      cx="44"
                      cy="44"
                      r="36"
                      fill="none"
                      stroke={gradeVisual.stroke}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-500 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
                      {evaluation.score}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      / 100
                    </span>
                  </div>
                </div>

                {/* Grade & Transcript Summary */}
                <div className="flex-1 min-w-0 space-y-1.5 text-center sm:text-left">
                  <div className={`inline-flex items-center gap-1.5 text-sm font-bold ${gradeVisual.textClass}`}>
                    <GradeIcon className="w-4 h-4 shrink-0" />
                    <span>{evaluation.gradeLabelVi}</span>
                    {expJustEarned && (
                      <span className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524] ml-1">
                        · +{PRONUNCIATION_PASS_EXP} Exp
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {evaluation.feedbackVi}
                  </p>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Hệ thống nghe được:{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      "{evaluation.transcript || '—'}"
                    </span>
                  </div>
                </div>
              </div>

              {/* Word-by-word alignment breakdown */}
              {evaluation.wordBreakdown.length > 0 && (
                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Chi tiết khớp âm từng từ:
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                </div>
              )}

              {/* Actionable Phonetic Tip */}
              <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {evaluation.phoneticTipVi}
              </div>

              {/* Quick actions */}
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleToggleRecording}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Thử lại
                </button>

                {evaluation.passed && lesson && !isLearned && isOnline && (
                  <button
                    type="button"
                    disabled={savingLearned}
                    onClick={() => void handleMarkLearned()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    {savingLearned ? 'Đang lưu...' : 'Đánh dấu đã thuộc từ này'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
