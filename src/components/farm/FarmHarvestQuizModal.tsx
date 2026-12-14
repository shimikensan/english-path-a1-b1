import { useCallback, useEffect, useRef, useState } from 'react';
import confetti from '../../utils/safeConfetti';
import {
  CheckCircle2,
  Gem,
  Loader2,
  RefreshCw,
  Sparkles,
  Sun,
  Volume2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  buildFarmHarvestQuizQuestion,
  SUNFLOWER_SEED_BY_LEVEL,
  type FarmHarvestQuizQuestion,
} from '../../data/sunflowerFarm';
import type { LearnerCEFRLevel, LessonDoc } from '../../types';
import { playCorrectChime, playGemCascade, playWrongBuzz } from '../../utils/gameSfx';
import { speakEnglish } from '../../utils/speech';

interface FarmHarvestQuizModalProps {
  open: boolean;
  plotIndex: number;
  levelId: LearnerCEFRLevel;
  expectedRewardGems: number;
  expectedRewardExp: number;
  multiplier: 2 | 1;
  lessons: LessonDoc[];
  onClose: () => void;
  onConfirmHarvest: () => Promise<{
    ok: boolean;
    rewardGems: number;
    rewardExp: number;
    multiplier: 2 | 1 | 0;
  }>;
}

export function FarmHarvestQuizModal({
  open,
  plotIndex,
  levelId,
  expectedRewardGems,
  expectedRewardExp,
  multiplier,
  lessons,
  onClose,
  onConfirmHarvest,
}: FarmHarvestQuizModalProps) {
  const [question, setQuestion] = useState<FarmHarvestQuizQuestion | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [status, setStatus] = useState<'answering' | 'submitting' | 'harvested' | 'wrong' | 'failed'>(
    'answering'
  );
  const [actualRewardGems, setActualRewardGems] = useState<number>(expectedRewardGems);
  const [actualRewardExp, setActualRewardExp] = useState<number>(expectedRewardExp);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const usedWordIdsRef = useRef<Set<string>>(new Set());

  const loadFreshQuestion = useCallback(() => {
    const nextQ = buildFarmHarvestQuizQuestion(lessons, levelId, usedWordIdsRef.current);
    if (nextQ) {
      usedWordIdsRef.current.add(nextQ.vocab.id);
    }
    setQuestion(nextQ);
    setSelectedIndex(null);
    setStatus('answering');
    setErrorMessage(null);
  }, [lessons, levelId]);

  useEffect(() => {
    if (!open) return;
    usedWordIdsRef.current = new Set();
    setActualRewardGems(expectedRewardGems);
    setActualRewardExp(expectedRewardExp);
    loadFreshQuestion();
  }, [open, plotIndex, levelId, expectedRewardGems, expectedRewardExp, loadFreshQuestion]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && status !== 'submitting') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, status, onClose]);

  if (!open) return null;

  const seed = SUNFLOWER_SEED_BY_LEVEL[levelId];

  const handleSelectOption = async (optionIdx: number) => {
    if (!question || status !== 'answering') return;
    setSelectedIndex(optionIdx);

    if (optionIdx !== question.correctIndex) {
      playWrongBuzz();
      setStatus('wrong');
      return;
    }

    playCorrectChime();
    setStatus('submitting');
    setErrorMessage(null);

    try {
      const result = await onConfirmHarvest();
      if (result.ok) {
        setActualRewardGems(result.rewardGems);
        setActualRewardExp(result.rewardExp);
        setStatus('harvested');
        playGemCascade();
        void confetti({
          particleCount: 70,
          spread: 68,
          origin: { y: 0.6 },
          colors: ['#FACC15', '#FF6B00', '#38BDF8', '#34D399'],
        });
      } else {
        setStatus('failed');
        setErrorMessage('Không thể hoàn tất thu hoạch. Cây có thể đã thay đổi trạng thái hoặc quá 72 giờ.');
      }
    } catch {
      setStatus('failed');
      setErrorMessage('Đã xảy ra lỗi khi lưu thu hoạch. Vui lòng thử lại.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="farm-harvest-quiz-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3 bg-slate-950/60">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
              <Sun className="w-4 h-4 shrink-0" />
              <span>
                Thu hoạch Ô #{plotIndex + 1} · {seed.nameVi}
              </span>
            </div>
            <h3 id="farm-harvest-quiz-title" className="text-lg font-extrabold text-white">
              Trả lời nghĩa từ vựng cấp độ {levelId}
            </h3>
            <p className="text-xs text-slate-400">
              {multiplier === 2
                ? `Cây đang chín vàng (24–48 giờ): trả lời đúng để nhận ngay +${expectedRewardGems.toLocaleString('vi-VN')} Ngọc (x2 giá hạt giống) và +${expectedRewardExp.toLocaleString('vi-VN')} Exp.`
                : `Cây đã quá 48 giờ (48–72 giờ): trả lời đúng để thu hồi +${expectedRewardGems.toLocaleString('vi-VN')} Ngọc (hoàn vốn x1) và +${expectedRewardExp.toLocaleString('vi-VN')} Exp trước khi cây héo chết.`}
            </p>
          </div>
          <button
            type="button"
            disabled={status === 'submitting'}
            onClick={onClose}
            aria-label="Đóng cửa sổ thu hoạch"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {!question ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-6 text-center space-y-3">
              <p className="text-sm text-slate-300">
                Hiện chưa tải được danh sách từ vựng cho cấp độ {levelId}.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white cursor-pointer"
              >
                Quay lại nông trại
              </button>
            </div>
          ) : status === 'harvested' ? (
            <div className="space-y-5 text-center py-2">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Thu hoạch thành công · Ô #{plotIndex + 1}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 tabular-nums">
                  <h4 className="text-2xl font-extrabold text-white">
                    +{actualRewardGems.toLocaleString('vi-VN')} Ngọc
                  </h4>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-300 text-base font-extrabold">
                    <Zap className="w-4 h-4 shrink-0" />+{actualRewardExp.toLocaleString('vi-VN')} Exp
                  </span>
                </div>
                <p className="text-sm text-slate-300">
                  Chính xác!{' '}
                  <strong className="text-white">{question.vocab.word}</strong> có nghĩa là{' '}
                  <strong className="text-amber-300">{question.vocab.meaningVi}</strong>.
                </p>
              </div>

              {question.vocab.exampleEn && (
                <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 text-left space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Ví dụ ghi nhớ ({levelId})
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(question.vocab.exampleEn)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Nghe câu
                    </button>
                  </div>
                  <p className="text-sm text-slate-100">{question.vocab.exampleEn}</p>
                  {question.vocab.exampleVi && (
                    <p className="text-xs text-slate-400">{question.vocab.exampleVi}</p>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-xl bg-[#FF6B00] hover:bg-[#FF7D1F] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                Quay lại Nông trại vui vẻ
              </button>
            </div>
          ) : (
            <>
              {/* Word prompt card */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:p-5 flex items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="font-bold text-amber-300">CEFR {levelId}</span>
                    {question.vocab.partOfSpeech && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{question.vocab.partOfSpeech}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-bold text-sky-300 tabular-nums">
                      <Gem className="w-3.5 h-3.5" />+{expectedRewardGems.toLocaleString('vi-VN')} Ngọc
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-300 tabular-nums">
                      <Zap className="w-3.5 h-3.5" />+{expectedRewardExp.toLocaleString('vi-VN')} Exp
                    </span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white break-words">
                    {question.vocab.word}
                  </div>
                  {question.vocab.ipa && (
                    <div className="text-sm font-mono text-sky-400">{question.vocab.ipa}</div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => speakEnglish(question.vocab.word)}
                  aria-label={`Nghe phát âm từ ${question.vocab.word}`}
                  className="w-11 h-11 rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
              </div>

              {/* 4 meaning choices */}
              <div className="grid grid-cols-1 gap-2.5">
                {question.options.map((meaning, idx) => {
                  const letter = ['A', 'B', 'C', 'D'][idx] || '?';
                  const isSelected = selectedIndex === idx;
                  const isCorrect = idx === question.correctIndex;
                  const revealState = status === 'wrong' || status === 'submitting' || status === 'failed';

                  let buttonClass =
                    'border-slate-700/80 bg-slate-800/60 hover:border-amber-400/70 hover:bg-slate-800 text-slate-100';
                  if (revealState && isCorrect) {
                    buttonClass =
                      'border-emerald-500 bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/40';
                  } else if (revealState && isSelected && !isCorrect) {
                    buttonClass =
                      'border-rose-500 bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/40';
                  } else if (revealState) {
                    buttonClass = 'border-slate-800 bg-slate-900/50 text-slate-500';
                  }

                  return (
                    <button
                      key={`${question.vocab.id}-${idx}`}
                      type="button"
                      disabled={status !== 'answering'}
                      onClick={() => void handleSelectOption(idx)}
                      className={`w-full text-left px-4 py-3 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${buttonClass}`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-slate-950/70 border border-slate-700 text-xs font-extrabold flex items-center justify-center shrink-0">
                          {letter}
                        </span>
                        <span className="text-sm sm:text-base font-semibold leading-snug">
                          {meaning}
                        </span>
                      </span>
                      {revealState && isCorrect && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      )}
                      {revealState && isSelected && !isCorrect && (
                        <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Submitting spinner */}
              {status === 'submitting' && (
                <div className="flex items-center justify-center gap-2 text-sm font-semibold text-amber-300 py-1">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Chính xác! Đang thu hoạch hoa hướng dương và cộng Ngọc + Exp...</span>
                </div>
              )}

              {/* Wrong answer learning feedback & retry with another word */}
              {status === 'wrong' && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-rose-300">
                      Chưa chính xác! Hãy ghi nhớ từ này rồi thử một từ khác để thu hoạch.
                    </p>
                    <p className="text-xs text-slate-300">
                      <strong className="text-white">{question.vocab.word}</strong>:{' '}
                      <span className="text-emerald-300 font-semibold">
                        {question.vocab.meaningVi}
                      </span>
                    </p>
                    {question.vocab.exampleEn && (
                      <p className="text-xs text-slate-400 pt-1">
                        VD: {question.vocab.exampleEn}
                        {question.vocab.exampleVi ? ` — ${question.vocab.exampleVi}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={loadFreshQuestion}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7D1F] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Thử từ vựng {levelId} khác
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Để sau
                    </button>
                  </div>
                </div>
              )}

              {/* Failure banner */}
              {status === 'failed' && errorMessage && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 space-y-3">
                  <p className="text-sm text-rose-200">{errorMessage}</p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
