import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, ClipboardCheck, Sparkles, Timer } from 'lucide-react';
import { AITopicVocabQuiz } from '../components/AITopicVocabQuiz';
import { AiFeatureGate } from '../components/AiFeatureGate';
import { VocabSpeedTest } from '../components/VocabSpeedTest';
import { useApp } from '../context/AppContext';
import type { VocabularyItem } from '../types';
import { getQuizRating } from '../utils/helpers';

interface QuizzesHubPageProps {
  onStartLessonQuiz: (lessonId: string) => void;
  onOpenAdmin?: () => void;
}

export function QuizzesHubPage({ onStartLessonQuiz, onOpenAdmin }: QuizzesHubPageProps) {
  const { lessons, progressMap, isAiFeatureEnabled } = useApp();
  const aiTopicQuizEnabled = isAiFeatureEnabled('aiTopicQuiz');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<'lesson_quizzes' | 'speed_test' | 'ai_topic_quiz'>(
    'lesson_quizzes'
  );

  const filteredLessons = useMemo(() => {
    if (levelFilter === 'ALL') return lessons;
    return lessons.filter((l) => l.levelId === levelFilter);
  }, [lessons, levelFilter]);

  const speedTestPool = useMemo<VocabularyItem[]>(() => {
    const list: VocabularyItem[] = [];
    filteredLessons.forEach((l) => {
      if (l.isPublished !== false && l.vocabulary.length > 0) {
        list.push(...l.vocabulary);
      }
    });
    return list;
  }, [filteredLessons]);

  const levelLabel =
    levelFilter === 'ALL'
      ? 'Tất cả cấp độ'
      : levelFilter === 'ESP'
        ? 'Chuyên ngành'
        : `Trình độ ${levelFilter}`;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Ngân hàng {lessons.length} bài kiểm tra &amp; Thi thử tốc độ từ vựng
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Làm bài kiểm tra theo bài học, thi thử tốc độ đếm ngược (Speed Test) hoặc để AI tạo bộ đề trắc nghiệm từ vựng theo chủ đề bất kỳ.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-xl self-start shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('lesson_quizzes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'lesson_quizzes'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
              Kiểm tra theo bài học
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('speed_test')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'speed_test'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              Thi thử tốc độ (Speed Test)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ai_topic_quiz')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'ai_topic_quiz'
                  ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>AI Tạo đề theo chủ đề</span>
              {!aiTopicQuizEnabled && (
                <span className="text-[10px] font-semibold opacity-70">(Tạm tắt)</span>
              )}
            </button>
          </div>
        </div>

        {activeTab !== 'ai_topic_quiz' && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
              Lọc cấp độ:
            </span>
            {['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'ESP', 'TOEIC', 'IELTS'].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  levelFilter === lvl
                    ? 'bg-[#FF6B00] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {lvl === 'ALL' ? 'Tất cả' : lvl === 'ESP' ? 'Chuyên ngành' : lvl}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'ai_topic_quiz' ? (
        <AiFeatureGate featureKey="aiTopicQuiz" compact onOpenAdmin={onOpenAdmin}>
          <AITopicVocabQuiz />
        </AiFeatureGate>
      ) : activeTab === 'speed_test' ? (
        <VocabSpeedTest
          pool={speedTestPool}
          sourceKey={`quizzes_${levelFilter}`}
          sourceLabel={levelLabel}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredLessons.map((lesson) => {
            const prog = progressMap[lesson.lessonId];
            const done = Boolean(prog?.lessonCompleted);
            const best = prog?.quizBestScore ?? 0;
            const attempts = prog?.quizAttempts ?? 0;

            return (
              <div
                key={lesson.lessonId}
                className="bg-white dark:bg-slate-900 cockpit-radar-panel cockpit-radar-panel-interactive p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#D94E00] dark:text-[#FF8524]">
                      {lesson.levelId} · {lesson.topic}
                    </span>
                    {done && (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {best}%
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {lesson.title}
                  </h3>

                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {lesson.quiz.length} câu hỏi ·{' '}
                    {attempts > 0 ? `Đã thi ${attempts} lần (${getQuizRating(best)})` : 'Chưa làm bài'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartLessonQuiz(lesson.lessonId)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  {done ? 'Làm lại bài kiểm tra' : 'Bắt đầu kiểm tra'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
