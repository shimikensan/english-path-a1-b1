import { useMemo } from 'react';
import { X, Printer, Award, Flame } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatTimestampVi } from '../utils/helpers';

interface ExportPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ExportPdfModal({ isOpen, onClose }: ExportPdfModalProps) {
  const { profile, levels, lessons, progressMap, quizResults, vocabMap } = useApp();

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

  const savedVocabList = useMemo(() => {
    return Object.values(vocabMap).filter((v) => v.isLearned || v.isFavorite);
  }, [vocabMap]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header (No Print) */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 no-print">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-[#FF6B00]" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Xuất Báo cáo Tiến độ & Từ vựng (PDF)
            </h3>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF6B00] hover:bg-[#E55900] text-white rounded-xl text-xs font-bold transition-colors shadow-sm"
            >
              <Printer className="w-4 h-4" />
              In / Lưu File PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Content Area */}
        <div className="p-8 overflow-y-auto space-y-8 bg-white text-slate-900" id="printable-pdf-report">
          {/* Report Header */}
          <div className="border-b-2 border-slate-900 pb-6 text-center space-y-2">
            <div className="text-xs font-mono font-bold tracking-widest text-[#FF6B00] uppercase">
              CẬU BÉ PILOT · ANH NGỮ CEFR A1–C1 & CẶP ĐÔI
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              BÁO CÁO TỔNG KẾT TIẾN ĐỘ HỌC TẬP & SỔ TAY TỪ VỰNG
            </h1>
            <p className="text-xs text-slate-600">
              Ngày xuất báo cáo: {new Date().toLocaleDateString('vi-VN')} · Cổng học tập trực tuyến
            </p>
          </div>

          {/* Student Profile Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs">
            <div>
              <span className="text-slate-500 block">Học viên:</span>
              <span className="font-bold text-sm text-slate-900">{profile?.fullName || 'Học viên'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Email đăng nhập:</span>
              <span className="font-bold text-slate-900 truncate block">{profile?.email || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Chuỗi học liên tục:</span>
              <span className="font-bold text-sm text-amber-600 flex items-center gap-1">
                <Flame className="w-4 h-4" /> {profile?.streakDays ?? 1} ngày
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Bài kiểm tra đã nộp:</span>
              <span className="font-bold text-sm text-blue-600 flex items-center gap-1">
                <Award className="w-4 h-4" /> {quizResults.length} bài
              </span>
            </div>
          </div>

          {/* Level Mastery Breakdown */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
              1. Tiến độ hoàn thành theo cấp độ (CEFR A1–C1 & Chuyên ngành)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {levelBreakdown.map((item) => (
                <div key={item.levelId} className="p-3 rounded-lg border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between font-bold">
                    <span>{item.name}</span>
                    <span className="text-[#FF6B00]">{item.pct}%</span>
                  </div>
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-[#FF6B00] h-full rounded-full" style={{ width: `${item.pct}%` }} />
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[11px] text-slate-600 pt-0.5">
                    <div>Bài học: <b>{item.completed}/{item.total}</b></div>
                    <div>Từ vựng: <b>{item.learnedVocab}/{item.totalVocab}</b></div>
                    <div>Điểm TB: <b>{item.avgScore > 0 ? `${item.avgScore}%` : '—'}</b></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quiz History Summary */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
              2. Lịch sử bài kiểm tra đã hoàn thành
            </h2>
            {quizResults.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Chưa có bài kiểm tra nào được nộp.</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-100 font-semibold text-slate-700">
                    <th className="py-2 px-3">Bài học</th>
                    <th className="py-2 px-2">Cấp độ</th>
                    <th className="py-2 px-2 text-right">Đúng / Tổng</th>
                    <th className="py-2 px-2 text-right">Điểm</th>
                    <th className="py-2 px-3">Xếp loại</th>
                    <th className="py-2 px-3 text-right">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {quizResults.map((res) => (
                    <tr key={res.id}>
                      <td className="py-2 px-3 font-semibold">{res.lessonTitle}</td>
                      <td className="py-2 px-2 font-mono">{res.levelId}</td>
                      <td className="py-2 px-2 text-right font-mono">{res.correctAnswers}/{res.totalQuestions}</td>
                      <td className="py-2 px-2 text-right font-mono font-bold">{res.score}%</td>
                      <td className="py-2 px-3 font-semibold text-emerald-700">{res.rating}</td>
                      <td className="py-2 px-3 text-right text-slate-500">{formatTimestampVi(res.completedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Saved Vocabulary Table */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
              3. Bảng từ vựng đã thuộc & yêu thích ({savedVocabList.length} từ)
            </h2>
            {savedVocabList.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Chưa có từ vựng nào trong sổ tay.</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-100 font-semibold text-slate-700">
                    <th className="py-2 px-3">Từ vựng (Word)</th>
                    <th className="py-2 px-2">IPA</th>
                    <th className="py-2 px-2">Từ loại</th>
                    <th className="py-2 px-4">Nghĩa tiếng Việt</th>
                    <th className="py-2 px-3">Cấp độ</th>
                    <th className="py-2 px-3 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {savedVocabList.map((vocab) => (
                    <tr key={vocab.vocabularyId}>
                      <td className="py-2 px-3 font-bold text-slate-900">{vocab.word}</td>
                      <td className="py-2 px-2 font-mono text-blue-700">{vocab.ipa}</td>
                      <td className="py-2 px-2 text-slate-600">({vocab.partOfSpeech})</td>
                      <td className="py-2 px-4 font-semibold text-slate-800">{vocab.meaningVi}</td>
                      <td className="py-2 px-3 font-mono">{vocab.levelId}</td>
                      <td className="py-2 px-3 text-center font-semibold">
                        {vocab.isLearned ? 'Đã thuộc' : 'Yêu thích'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Report Footer */}
          <div className="pt-8 border-t border-slate-200 text-center text-[11px] text-slate-500 space-y-1">
            <p>Cậu bé Pilot · Nền tảng học tiếng Anh toàn diện CEFR A1–C1 & Không gian cặp đôi</p>
            <p>Báo cáo được tạo tự động cho học viên {profile?.fullName || 'Học viên'}</p>
          </div>
        </div>

        {/* Modal Footer (No Print) */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 no-print">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FF6B00] hover:bg-[#E55900] text-white rounded-xl text-xs font-bold transition-colors shadow-md"
          >
            <Printer className="w-4 h-4" />
            In / Lưu File PDF
          </button>
        </div>
      </div>
    </div>
  );
}
