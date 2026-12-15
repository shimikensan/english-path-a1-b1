import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { AiFeatureKey, AiFeatureSettingsDoc } from '../types';

export const APP_SETTINGS_COLLECTION = 'app_settings';
export const AI_FEATURES_DOC_ID = 'ai_features';

export const DEFAULT_DISABLED_AI_NOTICE_VI =
  'Tính năng AI này đang tạm tắt bởi Quản trị viên để tối ưu hạn mức hệ thống. Bạn vẫn có thể tiếp tục các bài học, từ vựng và trò chơi khác bình thường.';

export interface AiFeatureMeta {
  key: AiFeatureKey;
  labelVi: string;
  descriptionVi: string;
  quotaImpact: 'low' | 'medium' | 'high';
  quotaLabelVi: string;
  surfaceVi: string;
}

export const AI_FEATURE_CATALOG: AiFeatureMeta[] = [
  {
    key: 'aiChat',
    labelVi: 'Hội thoại AI 2 chiều',
    descriptionVi: 'Nhắn tin và luyện nói phản xạ 2 chiều cùng trợ lý Captain Pilot AI.',
    quotaImpact: 'medium',
    quotaLabelVi: 'Hạn mức Trung bình',
    surfaceVi: 'Phòng luyện AI · Hội thoại & Nói AI',
  },
  {
    key: 'aiSpeakingMock',
    labelVi: 'Thi thử Speaking AI (IELTS / TOEIC)',
    descriptionVi: 'Giám khảo AI chấm điểm bài nói Part 1–3 và gợi ý nâng cấp Band.',
    quotaImpact: 'medium',
    quotaLabelVi: 'Hạn mức Trung bình',
    surfaceVi: 'Phòng luyện AI · Hội thoại & Nói AI',
  },
  {
    key: 'aiWriting',
    labelVi: 'AI Chấm & Nâng cấp Bài Viết',
    descriptionVi: 'Phân tích bài luận IELTS/TOEIC/Email, sửa lỗi ngữ pháp và viết lại bản Band cao.',
    quotaImpact: 'medium',
    quotaLabelVi: 'Hạn mức Trung bình',
    surfaceVi: 'Phòng luyện AI · Chấm bài viết AI',
  },
  {
    key: 'aiAdaptiveStory',
    labelVi: 'Truyện & Bài tập AI từ "Từ hay quên"',
    descriptionVi: 'AI tự động sáng tác truyện song ngữ và bài tập điền từ từ danh sách từ yếu.',
    quotaImpact: 'medium',
    quotaLabelVi: 'Hạn mức Trung bình',
    surfaceVi: 'Phòng luyện AI · Truyện AI từ yếu',
  },
  {
    key: 'aiListeningLab',
    labelVi: 'AI Luyện Nghe & Chép Chính Tả (Tạo bài)',
    descriptionVi: 'Tạo đoạn hội thoại/bản tin chép chính tả kèm phân tích nối âm & câu hỏi hiểu bài.',
    quotaImpact: 'medium',
    quotaLabelVi: 'Hạn mức Trung bình',
    surfaceVi: 'Phòng luyện AI · Nghe & Chép AI',
  },
  {
    key: 'aiListeningTts',
    labelVi: 'Giọng đọc AI Studio tự nhiên (Gemini TTS)',
    descriptionVi:
      'Tạo giọng đọc phòng thu cho phần Nghe & Chép. Khi tắt, hệ thống tự chuyển sang giọng trình duyệt miễn phí.',
    quotaImpact: 'high',
    quotaLabelVi: 'Hạn mức Cao · Audio TTS',
    surfaceVi: 'Nghe & Chép AI (Giọng đọc nâng cao)',
  },
  {
    key: 'aiVisualSnap',
    labelVi: 'AI Học Tiếng Anh qua Hình Ảnh Thực Tế',
    descriptionVi: 'Phân tích ảnh chụp/tải lên để trích xuất từ vựng và chấm điểm mô tả ảnh đa phương thức.',
    quotaImpact: 'high',
    quotaLabelVi: 'Hạn mức Cao · Thị giác Ảnh',
    surfaceVi: 'Phòng luyện AI · Học qua Ảnh AI',
  },
  {
    key: 'aiTopicQuiz',
    labelVi: 'AI Tạo Đề Trắc Nghiệm Từ Vựng Theo Chủ Đề',
    descriptionVi: 'Tự động sinh bộ câu hỏi trắc nghiệm từ vựng 5–15 câu cho bất kỳ chủ đề nào.',
    quotaImpact: 'medium',
    quotaLabelVi: 'Hạn mức Trung bình',
    surfaceVi: 'Kiểm tra & Phòng luyện AI',
  },
  {
    key: 'aiTranslate',
    labelVi: 'Từ điển & Dịch câu thông minh AI',
    descriptionVi:
      'Dịch từ/câu bằng AI khi bôi đen văn bản hoặc đọc truyện. Khi tắt, vẫn dùng từ điển nội bộ miễn phí.',
    quotaImpact: 'low',
    quotaLabelVi: 'Hạn mức Thấp · Gọi thường xuyên',
    surfaceVi: 'Tra từ nhanh & Học qua truyện',
  },
];

export const DEFAULT_AI_FEATURE_SETTINGS: AiFeatureSettingsDoc = {
  configId: 'ai_features',
  masterEnabled: true,
  aiChat: true,
  aiSpeakingMock: true,
  aiWriting: true,
  aiAdaptiveStory: true,
  aiListeningLab: true,
  aiListeningTts: true,
  aiVisualSnap: true,
  aiTopicQuiz: true,
  aiTranslate: true,
  disabledNoticeVi: DEFAULT_DISABLED_AI_NOTICE_VI,
  updatedBy: '',
  updatedByName: '',
};

export function normalizeAiFeatureSettings(
  raw?: Partial<AiFeatureSettingsDoc> | null
): AiFeatureSettingsDoc {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AI_FEATURE_SETTINGS };
  }
  const notice =
    typeof raw.disabledNoticeVi === 'string' && raw.disabledNoticeVi.trim().length > 0
      ? raw.disabledNoticeVi.trim().slice(0, 220)
      : DEFAULT_DISABLED_AI_NOTICE_VI;

  return {
    configId: 'ai_features',
    masterEnabled: typeof raw.masterEnabled === 'boolean' ? raw.masterEnabled : true,
    aiChat: typeof raw.aiChat === 'boolean' ? raw.aiChat : true,
    aiSpeakingMock: typeof raw.aiSpeakingMock === 'boolean' ? raw.aiSpeakingMock : true,
    aiWriting: typeof raw.aiWriting === 'boolean' ? raw.aiWriting : true,
    aiAdaptiveStory: typeof raw.aiAdaptiveStory === 'boolean' ? raw.aiAdaptiveStory : true,
    aiListeningLab: typeof raw.aiListeningLab === 'boolean' ? raw.aiListeningLab : true,
    aiListeningTts: typeof raw.aiListeningTts === 'boolean' ? raw.aiListeningTts : true,
    aiVisualSnap: typeof raw.aiVisualSnap === 'boolean' ? raw.aiVisualSnap : true,
    aiTopicQuiz: typeof raw.aiTopicQuiz === 'boolean' ? raw.aiTopicQuiz : true,
    aiTranslate: typeof raw.aiTranslate === 'boolean' ? raw.aiTranslate : true,
    disabledNoticeVi: notice,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
    updatedByName: typeof raw.updatedByName === 'string' ? raw.updatedByName : '',
    updatedAt: raw.updatedAt,
  };
}

export function checkAiFeatureEnabled(
  settings: AiFeatureSettingsDoc,
  key: AiFeatureKey
): boolean {
  return Boolean(settings.masterEnabled && settings[key]);
}

export function subscribeAiFeatureSettings(
  onData: (settings: AiFeatureSettingsDoc) => void
): Unsubscribe {
  const ref = doc(db, APP_SETTINGS_COLLECTION, AI_FEATURES_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_AI_FEATURE_SETTINGS });
        return;
      }
      onData(normalizeAiFeatureSettings(snap.data() as Partial<AiFeatureSettingsDoc>));
    },
    (error) => {
      console.warn('AI feature settings subscription warning:', error);
      onData({ ...DEFAULT_AI_FEATURE_SETTINGS });
    }
  );
}

export async function adminSaveAiFeatureSettings(params: {
  settings: AiFeatureSettingsDoc;
  adminUid: string;
  adminName: string;
}): Promise<AiFeatureSettingsDoc> {
  const path = `${APP_SETTINGS_COLLECTION}/${AI_FEATURES_DOC_ID}`;
  try {
    const cleanNotice = (params.settings.disabledNoticeVi || '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 220);
    const cleanAdminName = (params.adminName || 'Admin').trim().slice(0, 100) || 'Admin';

    const payload = {
      configId: 'ai_features' as const,
      masterEnabled: Boolean(params.settings.masterEnabled),
      aiChat: Boolean(params.settings.aiChat),
      aiSpeakingMock: Boolean(params.settings.aiSpeakingMock),
      aiWriting: Boolean(params.settings.aiWriting),
      aiAdaptiveStory: Boolean(params.settings.aiAdaptiveStory),
      aiListeningLab: Boolean(params.settings.aiListeningLab),
      aiListeningTts: Boolean(params.settings.aiListeningTts),
      aiVisualSnap: Boolean(params.settings.aiVisualSnap),
      aiTopicQuiz: Boolean(params.settings.aiTopicQuiz),
      aiTranslate: Boolean(params.settings.aiTranslate),
      disabledNoticeVi: cleanNotice || DEFAULT_DISABLED_AI_NOTICE_VI,
      updatedBy: params.adminUid,
      updatedByName: cleanAdminName,
      updatedAt: serverTimestamp(),
    };

    const ref = doc(db, APP_SETTINGS_COLLECTION, AI_FEATURES_DOC_ID);
    await setDoc(ref, payload);

    return {
      ...payload,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}
