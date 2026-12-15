import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { formatTimestampVi, getQuizRatingVi } from '../utils/helpers';
import { ExportPdfModal } from '../components/ExportPdfModal';
import { ExpGrowthChart } from '../components/ExpGrowthChart';

interface ProgressPageProps {
  onOpenLesson: (lessonId: string) => void;
}

export function ProgressPage({ onOpenLesson }: ProgressPageProps) {
  const { profile, levels, lessons, progressMap, quizResults, vocabMap } = useApp();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [showExportModal, setShowExportModal] = useState(false);

  const levelBreakdown = useMemo(() => {
    return levels.map((lvl) => {
      const levelLessons = lessons.filter((l) => l.levelId === lvl.levelId);
      const completed = levelLessons.filter((l) => progressMap[l.lessonId]?.lessonCompleted).length;
      const totalVocab = levelLessons.reduce((sum, l) => sum + l.vocabulary.length, 0);
      const learnedVocab = levelLessons.reduce(
        (sum, l) => sum + l.vocabulary.filter((v) => vocabMap[v.id]?.isLearned).length,
        0
      );
      const levelResults = quizResults.filter((r) => r.levelId === lvl.levelId);
      const avgScore =
        levelResults.length > 0
          ? Math.round(levelResults.reduce((sum, r) => sum + r.score, 0) / levelResults.length)
          : 0;
      const pct = levelLessons.length > 0 ? Math.round((completed / levelLessons.length) * 100) : 0;

      return {
        levelId: lvl.levelId,
        name: lvl.name,
        completed,
        total: levelLessons.length,
        learnedVocab,
        totalVocab,
        avgScore,
        pct,
      };
    });
  }, [levels, lessons, progressMap, quizResults, vocabMap]);

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Top Export Banner */}
      <div className="bg-white dark:bg-slate-950 cockpit-radar-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Báo cáo Tiến độ & Sổ tay Từ vựng Học tập
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Xem tổng kết chi tiết tiến độ các cấp độ A1–C1 và xuất toàn bộ ra file PDF để lưu trữ hoặc in ấn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowExportModal(true)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#FF6B00] hover:bg-[#E55900] text-white rounded-xl text-xs font-bold transition-colors shadow-sm sm:self-start whitespace-nowrap cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Xuất Báo cáo PDF
        </button>
      </div>

      <ExportPdfModal isOpen={showExportModal} onClose={() => setShowExportModal(false)} />

      {/* Daily & Weekly EXP Growth Recharts Visualization */}
      <ExpGrowthChart />

      {/* Level Mastery Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {levelBreakdown.map((item) => (
          <div
            key={item.levelId}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 sm:space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{item.name}</h3>
              <span className="text-sm font-extrabold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                {item.pct}%
              </span>
            </div>

            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FF9A3C] rounded-full transition-all"
                style={{ width: `${item.pct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {item.completed}/{item.total}
                </div>
                <div className="text-slate-500 dark:text-slate-400">Bài học</div>
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {item.learnedVocab}/{item.totalVocab}
                </div>
                <div className="text-slate-500 dark:text-slate-400">Từ vựng</div>
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {item.avgScore > 0 ? `${item.avgScore}%` : '—'}
                </div>
                <div className="text-slate-500 dark:text-slate-400">Điểm TB</div>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Streak & Avg Summary + Bar Chart */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Biểu đồ hoàn thành từ vựng & bài học theo cấp độ
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dữ liệu cập nhật theo thời gian thực từ Cloud Firestore
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <Flame className="w-4 h-4" />
              Chuỗi {profile?.streakDays ?? 1} ngày
            </span>
            <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
              <Award className="w-4 h-4" />
              {quizResults.length} bài thi đã nộp
            </span>
          </div>
        </div>

        <div className="h-52 sm:h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={levelBreakdown} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? '#2E445E' : '#94a3b8'}
                strokeOpacity={isDark ? 0.5 : 0.25}
              />
              <XAxis dataKey="levelId" tick={{ fontSize: 11 }} interval={0} stroke={isDark ? '#93A8C0' : '#4C627B'} />
              <YAxis tick={{ fontSize: 11 }} width={36} stroke={isDark ? '#93A8C0' : '#4C627B'} />
              <Tooltip
                contentStyle={{
                  borderRadius: 10,
                  backgroundColor: isDark ? '#0D1C30' : '#FFFFFF',
                  border: isDark ? '1px solid #2E445E' : '1px solid #D1DCE8',
                  color: isDark ? '#F1F5F9' : '#0D1C30',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="learnedVocab" name="Từ đã học" fill="#3381E0" radius={[6, 6, 0, 0]} maxBarSize={44} />
              <Bar dataKey="avgScore" name="Điểm TB (%)" fill="#FF6B00" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Full Quiz History Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Lịch sử bài kiểm tra đã nộp
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mỗi lượt nộp bài kiểm tra đều được lưu trữ cố định để bạn theo dõi tiến bộ qua thời gian.
          </p>
        </div>

        {quizResults.length === 0 ? (
          <div className="p-8 sm:p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Bạn chưa nộp bài kiểm tra nào. Hãy mở một bài học và hoàn thành phần Kiểm tra 15 câu!
          </div>
        ) : (
          <>
            {/* Mobile Quiz Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
              {quizResults.map((res) => {
                const info = getQuizRatingVi(res.rating);
                return (
                  <div key={res.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenLesson(res.lessonId)}
                        className="text-left text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 leading-snug"
                      >
                        {res.lessonTitle}
                      </button>
                      <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white shrink-0">
                        {res.score}%
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-blue-700 dark:text-blue-400">
                          {res.levelId}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {res.correctAnswers}/{res.totalQuestions} câu
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`font-semibold ${
                            info.tone === 'emerald'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : info.tone === 'blue'
                                ? 'text-blue-600 dark:text-blue-400'
                                : info.tone === 'amber'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {res.rating}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatTimestampVi(res.completedAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60">
                  <th className="py-3 px-5">Bài học</th>
                  <th className="py-3 px-4">Cấp độ</th>
                  <th className="py-3 px-4 text-right">Đúng / Tổng</th>
                  <th className="py-3 px-4 text-right">Điểm số</th>
                  <th className="py-3 px-4">Xếp loại</th>
                  <th className="py-3 px-5 text-right">Thời gian nộp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {quizResults.map((res) => {
                  const info = getQuizRatingVi(res.rating);
                  return (
                    <tr
                      key={res.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-white">
                        <button
                          type="button"
                          onClick={() => onOpenLesson(res.lessonId)}
                          className="text-left hover:text-blue-600 dark:hover:text-blue-400 hover:underline"
                        >
                          {res.lessonTitle}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {res.levelId}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                        {res.correctAnswers}/{res.totalQuestions}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {res.score}%
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold">
                        <span
                          className={
                            info.tone === 'emerald'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : info.tone === 'blue'
                                ? 'text-blue-600 dark:text-blue-400'
                                : info.tone === 'amber'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                          {res.rating}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatTimestampVi(res.completedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
