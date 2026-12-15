import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  RotateCcw,
  RotateCw,
  Timer,
  Volume2,
  XCircle,
} from 'lucide-react';
import { VocabSpeedTest } from '../components/VocabSpeedTest';
import { useApp } from '../context/AppContext';
import type { VocabularyItem } from '../types';
import {
  playCardFlipBeep,
  playCorrectBeep,
  playMissionCompleteChime,
  playWrongTone,
} from '../utils/cockpitAudio';
import { shuffleArray } from '../utils/helpers';
import { speakEnglish } from '../utils/speech';

type PracticeSource = 'ALL' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'ESP' | 'TOEIC' | 'IELTS' | 'learned' | 'favorite';
type PracticeMode = 'speed_quiz' | 'speed_test' | 'flashcard';

const SOURCE_LABELS: Record<PracticeSource, string> = {
  ALL: 'Tất cả cấp độ',
  A1: 'Level A1',
  A2: 'Level A2',
  B1: 'Level B1',
  B2: 'Level B2',
  C1: 'Level C1',
  ESP: 'Chuyên ngành',
  TOEIC: 'TOEIC',
  IELTS: 'IELTS',
  learned: 'Từ đã học',
  favorite: 'Từ yêu thích',
};

interface SpeedQuestion {
  vocab: VocabularyItem;
  options: string[];
  correctIndex: number;
}

export function PracticePage() {
  const { lessons, vocabMap } = useApp();
  const [source, setSource] = useState<PracticeSource>('A1');
  const [mode, setMode] = useState<PracticeMode>('speed_quiz');
  const [sessionSeed, setSessionSeed] = useState(0);

  // Flashcard states
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Speed Quiz states
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [mistakes, setMistakes] = useState<
    Array<{ questionNumber: number; question: SpeedQuestion; chosenIndex: number }>
  >([]);
  const [showReviewMistakes, setShowReviewMistakes] = useState(false);

  const pool = useMemo<VocabularyItem[]>(() => {
    const all: VocabularyItem[] = [];
    lessons.forEach((l) => {
      if (source === 'ALL') {
        all.push(...l.vocabulary);
      } else if (
        source === 'A1' ||
        source === 'A2' ||
        source === 'B1' ||
        source === 'B2' ||
        source === 'C1' ||
        source === 'ESP' ||
        source === 'TOEIC' ||
        source === 'IELTS'
      ) {
        if (l.levelId === source) all.push(...l.vocabulary);
      } else if (source === 'learned') {
        l.vocabulary.forEach((v) => {
          if (vocabMap[v.id]?.isLearned) all.push(v);
        });
      } else if (source === 'favorite') {
        l.vocabulary.forEach((v) => {
          if (vocabMap[v.id]?.isFavorite) all.push(v);
        });
      }
    });
    return shuffleArray(all);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessons, vocabMap, source, sessionSeed]);

  const speedQuestions = useMemo<SpeedQuestion[]>(() => {
    if (pool.length < 4) return [];
    const selected = pool.slice(0, Math.min(10, pool.length));
    return selected.map((target) => {
      const distractors = shuffleArray(pool.filter((v) => v.id !== target.id))
        .slice(0, 3)
        .map((v) => v.meaningVi);
      const mixed = shuffleArray([target.meaningVi, ...distractors]);
      return {
        vocab: target,
        options: mixed,
        correctIndex: mixed.indexOf(target.meaningVi),
      };
    });
  }, [pool]);

  const resetSession = (nextSource?: PracticeSource, nextMode?: PracticeMode) => {
    if (nextSource) setSource(nextSource);
    if (nextMode) setMode(nextMode);
    setSessionSeed((s) => s + 1);
    setCardIdx(0);
    setFlipped(false);
    setQIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setFinished(false);
    setMistakes([]);
    setShowReviewMistakes(false);
  };

  const currentQuestion = speedQuestions[qIdx];
  const currentCard = pool[cardIdx];

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            Nguồn ôn tập:
          </span>
          {(
            [
              { id: 'ALL', label: 'Tất cả' },
              { id: 'A1', label: 'Level A1' },
              { id: 'A2', label: 'Level A2' },
              { id: 'B1', label: 'Level B1' },
              { id: 'B2', label: 'Level B2' },
              { id: 'C1', label: 'Level C1' },
              { id: 'ESP', label: 'Chuyên ngành' },
              { id: 'TOEIC', label: 'TOEIC' },
              { id: 'IELTS', label: 'IELTS' },
              { id: 'learned', label: 'Từ đã học' },
              { id: 'favorite', label: 'Từ yêu thích' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => resetSession(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                source === item.id
                  ? 'bg-[#FF6B00] text-white shadow-[0_0_12px_rgba(255,107,0,0.22)]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl self-start shrink-0">
          <button
            type="button"
            onClick={() => resetSession(undefined, 'speed_quiz')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'speed_quiz'
                ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Phản xạ nhanh 10 từ
          </button>
          <button
            type="button"
            onClick={() => resetSession(undefined, 'speed_test')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'speed_test'
                ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Timer className="w-3.5 h-3.5 shrink-0" />
            Thi thử tốc độ (Speed Test)
          </button>
          <button
            type="button"
            onClick={() => resetSession(undefined, 'flashcard')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'flashcard'
                ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Lật thẻ Flashcard trộn
          </button>
        </div>
      </div>

      {/* Mode Content */}
      {mode === 'speed_test' ? (
        <VocabSpeedTest
          pool={pool}
          sourceKey={`practice_${source}`}
          sourceLabel={SOURCE_LABELS[source]}
        />
      ) : pool.length < (mode === 'speed_quiz' ? 4 : 1) ? (
        <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-10 text-center space-y-2">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Chưa đủ từ vựng trong nhóm "{SOURCE_LABELS[source]}"
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {mode === 'speed_quiz'
              ? 'Cần ít nhất 4 từ vựng để tạo bài luyện phản xạ. Hãy đánh dấu thêm từ trong bài học hoặc chọn luyện theo cấp độ A1–C1.'
              : 'Hãy đánh dấu ít nhất 1 từ vựng để bắt đầu ôn thẻ Flashcard.'}
          </p>
        </div>
      ) : mode === 'speed_quiz' ? (
        finished ? (
          <div className="max-w-2xl mx-auto space-y-5">
            <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-8 text-center space-y-5">
              <div className="text-sm font-semibold text-[#D94E00] dark:text-[#FF8524]">
                Hoàn thành phiên luyện tập nhanh
              </div>
              <div className="text-5xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {score} / {speedQuestions.length}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Tỷ lệ chính xác {Math.round((score / speedQuestions.length) * 100)}%. Luyện lặp lại 5 phút mỗi ngày sẽ giúp bạn phản xạ từ vựng tức thì.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {mistakes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowReviewMistakes((v) => !v)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/80 text-sm font-bold transition-colors whitespace-nowrap"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {showReviewMistakes
                      ? 'Ẩn danh sách câu sai'
                      : `Ôn lại câu sai (${mistakes.length})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => resetSession()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold transition-colors whitespace-nowrap shadow-[0_0_16px_rgba(255,107,0,0.22)]"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  Luyện vòng mới (trộn ngẫu nhiên)
                </button>
              </div>
            </div>

            {showReviewMistakes && mistakes.length > 0 && (
              <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
                <div className="space-y-0.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Ôn lại câu trả lời sai ({mistakes.length} từ)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Chỉ hiển thị các từ bạn chọn chưa chính xác trong phiên luyện vừa rồi.
                  </p>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {mistakes.map((m) => (
                    <div
                      key={`${m.questionNumber}-${m.question.vocab.id}`}
                      className="py-3.5 first:pt-1 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                            Câu {m.questionNumber}
                          </span>
                          <span className="text-base font-bold text-slate-900 dark:text-white">
                            {m.question.vocab.word}
                          </span>
                          <span className="text-xs font-mono text-[#D94E00] dark:text-[#FF8524]">
                            {m.question.vocab.ipa}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Bạn chọn:{' '}
                          <span className="font-semibold text-rose-600 dark:text-rose-400 line-through decoration-rose-400/70">
                            {m.question.options[m.chosenIndex]}
                          </span>
                          {' · '}Đáp án đúng:{' '}
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {m.question.options[m.question.correctIndex]}
                          </span>
                        </p>
                        {m.question.vocab.exampleEn && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-serif text-slate-800 dark:text-slate-200">
                              {m.question.vocab.exampleEn}
                            </span>{' '}
                            · {m.question.vocab.exampleVi}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakEnglish(m.question.vocab.word)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 shrink-0"
                        aria-label={`Nghe phát âm ${m.question.vocab.word}`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : currentQuestion ? (
          <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 cockpit-radar-panel p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                Câu {qIdx + 1} / {speedQuestions.length}
              </span>
              <span>Điểm hiện tại: {score}</span>
            </div>

            <div className="text-center space-y-2 py-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Chọn nghĩa tiếng Việt đúng cho từ sau:
              </div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
                {currentQuestion.vocab.word}
              </div>
              <div className="flex items-center justify-center gap-3">
                <span className="text-sm font-mono text-[#D94E00] dark:text-[#FF8524]">
                  {currentQuestion.vocab.ipa}
                </span>
                <button
                  type="button"
                  onClick={() => speakEnglish(currentQuestion.vocab.word)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-[#FF6B00]/30 text-[#D94E00] dark:text-[#FF8524] text-xs font-semibold"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {currentQuestion.options.map((opt, idx) => {
                const answered = selectedOpt !== null;
                const isRight = idx === currentQuestion.correctIndex;
                const isChosen = idx === selectedOpt;

                let cls =
                  'border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-slate-800';
                if (answered) {
                  if (isRight) {
                    cls =
                      'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-semibold';
                  } else if (isChosen) {
                    cls =
                      'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200';
                  } else {
                    cls = 'border-slate-200 dark:border-slate-800 opacity-50';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={answered}
                    onClick={() => {
                      setSelectedOpt(idx);
                      if (idx === currentQuestion.correctIndex) {
                        playCorrectBeep();
                        setScore((s) => s + 1);
                      } else {
                        playWrongTone();
                        setMistakes((prev) => [
                          ...prev,
                          { questionNumber: qIdx + 1, question: currentQuestion, chosenIndex: idx },
                        ]);
                      }
                    }}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors flex items-center justify-between ${cls}`}
                  >
                    <span>{opt}</span>
                    {answered && isRight && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {answered && isChosen && !isRight && (
                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOpt !== null && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Ví dụ: <span className="font-serif text-slate-900 dark:text-slate-200">{currentQuestion.vocab.exampleEn}</span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (qIdx + 1 < speedQuestions.length) {
                      setQIdx((i) => i + 1);
                      setSelectedOpt(null);
                    } else {
                      playMissionCompleteChime();
                      setFinished(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold whitespace-nowrap transition-colors"
                >
                  {qIdx + 1 < speedQuestions.length ? 'Câu tiếp theo' : 'Xem kết quả'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : null
      ) : currentCard ? (
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex justify-between tabular-nums">
            <span>
              Thẻ {cardIdx + 1} / {Math.min(20, pool.length)}
            </span>
            <button
              type="button"
              onClick={() => resetSession()}
              className="text-[#D94E00] dark:text-[#FF8524] font-semibold hover:underline"
            >
              Trộn bộ thẻ mới
            </button>
          </div>

          <div className="flashcard-scene">
            <div
              onClick={() => {
                playCardFlipBeep();
                setFlipped((f) => !f);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  playCardFlipBeep();
                  setFlipped((f) => !f);
                }
              }}
              className={`flashcard-inner relative w-full min-h-[290px] cursor-pointer ${
                flipped ? 'is-flipped' : ''
              }`}
            >
              <div className="flashcard-face absolute inset-0 bg-white dark:bg-slate-900 cockpit-radar-panel p-8 flex flex-col justify-between text-center">
                <div className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">{currentCard.partOfSpeech}</div>
                <div className="space-y-3">
                  <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
                    {currentCard.word}
                  </div>
                  <div className="text-sm font-mono text-[#D94E00] dark:text-[#FF8524]">
                    {currentCard.ipa}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakEnglish(currentCard.word);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-[#FF6B00]/30 text-[#D94E00] dark:text-[#FF8524] text-xs font-semibold"
                  >
                    <Volume2 className="w-4 h-4" />
                    Nghe phát âm
                  </button>
                </div>
                <div className="text-xs text-slate-400 inline-flex items-center justify-center gap-1">
                  <RotateCw className="w-3.5 h-3.5" />
                  Nhấn để lật thẻ
                </div>
              </div>

              <div className="flashcard-face flashcard-back absolute inset-0 bg-amber-50/50 dark:bg-slate-900 cockpit-radar-panel p-8 flex flex-col justify-between text-center">
                <div className="text-xs text-[#D94E00] dark:text-[#FF8524] font-semibold">
                  {currentCard.word} · {currentCard.ipa}
                </div>
                <div className="space-y-3">
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    {currentCard.meaningVi}
                  </div>
                  <p className="text-sm font-serif text-slate-800 dark:text-slate-200">
                    "{currentCard.exampleEn}"
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {currentCard.exampleVi}
                  </p>
                </div>
                <div className="text-xs text-slate-400">Nhấn để lật lại</div>
              </div>
            </div>
          </div>

          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setCardIdx((i) => (i > 0 ? i - 1 : Math.min(19, pool.length - 1)));
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Thẻ trước
            </button>
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setCardIdx((i) => (i + 1 < Math.min(20, pool.length) ? i + 1 : 0));
              }}
              className="px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-sm font-bold transition-colors"
            >
              Thẻ tiếp theo
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
