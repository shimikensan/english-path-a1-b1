import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import airportSampleImg from '../assets/images/visual_airport_terminal_1797344706924.jpg';
import officeSampleImg from '../assets/images/visual_office_meeting_1797344707006.jpg';
import cafeSampleImg from '../assets/images/visual_street_cafe_1797344716710.jpg';
import { useApp } from '../context/AppContext';
import type { LearnerCEFRLevel } from '../types';
import { playCorrectBeep } from '../utils/cockpitAudio';
import {
  isSpeechRecognitionSupported,
  startContinuousSpeechCapture,
  type ContinuousSpeechController,
} from '../utils/pronunciationScorer';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';

type CEFROption = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'ESP';
type VisualFocusMode = 'general' | 'toeic_speaking' | 'ielts_cue' | 'esp_workplace';
type ExamStyleMode = 'toeic_q3' | 'ielts_visual' | 'everyday';
type StudioTab = 'explore' | 'describe';

interface DetectedVisualObject {
  id: string;
  word: string;
  ipa: string;
  partOfSpeech: string;
  meaningVi: string;
  collocationEn: string;
  exampleEn: string;
  spatialHintVi: string;
}

interface SpatialPhraseItem {
  phraseEn: string;
  meaningVi: string;
  usageExampleEn: string;
}

interface PracticePromptItem {
  questionEn: string;
  hintVi: string;
}

interface VisualEvalGrammarFix {
  original: string;
  fixed: string;
  explanationVi: string;
}

interface VisualEvalVocabUpgrade {
  simpleWord: string;
  betterPhrase: string;
  meaningVi: string;
}

interface VisualDescriptionEvaluation {
  overallScore: number;
  estimatedCefr: string;
  visualAccuracyScore: number;
  vocabScore: number;
  grammarScore: number;
  summaryVi: string;
  visualDetailsCaught: string[];
  missedDetailsVi: string[];
  grammarFixes: VisualEvalGrammarFix[];
  upgradedVocab: VisualEvalVocabUpgrade[];
  modelDescriptionEn: string;
  modelDescriptionVi: string;
}

interface VisualSnapSession {
  id: string;
  createdAt: number;
  sourceLabel: string;
  thumbnailDataUrl: string;
  sceneTitleEn: string;
  sceneTitleVi: string;
  sceneSummaryEn: string;
  sceneSummaryVi: string;
  level: CEFROption;
  focusMode: VisualFocusMode;
  detectedObjects: DetectedVisualObject[];
  spatialPhrases: SpatialPhraseItem[];
  practicePrompts: PracticePromptItem[];
  lastDescription?: string;
  lastEvaluation?: VisualDescriptionEvaluation;
  bestScore?: number;
  rewardClaimed?: boolean;
}

interface CuratedPhotoPreset {
  id: string;
  titleVi: string;
  subtitleVi: string;
  altText: string;
  recommendedFocus: VisualFocusMode;
  imageUrl: string;
}

const LEVEL_OPTIONS: CEFROption[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'ESP'];

const FOCUS_OPTIONS: Array<{ id: VisualFocusMode; labelVi: string; hintVi: string }> = [
  {
    id: 'general',
    labelVi: 'Đời sống thực tế',
    hintVi: 'Từ vựng đồ vật, hành động & bối cảnh xung quanh',
  },
  {
    id: 'toeic_speaking',
    labelVi: 'TOEIC Speaking Q3–4',
    hintVi: 'Tối ưu thì hiện tại tiếp diễn & mô tả vị trí chuẩn thi',
  },
  {
    id: 'ielts_cue',
    labelVi: 'IELTS Mô tả sâu',
    hintVi: 'Tính từ miêu tả sống động & collocation Band 7.0+',
  },
  {
    id: 'esp_workplace',
    labelVi: 'Công sở & Chuyên ngành',
    hintVi: 'Thuật ngữ môi trường làm việc, thiết bị & vận hành',
  },
];

const EXAM_STYLE_OPTIONS: Array<{ id: ExamStyleMode; labelVi: string; descVi: string }> = [
  {
    id: 'toeic_q3',
    labelVi: 'TOEIC Speaking (45s)',
    descVi: 'Chấm bố cục bao quát → hành động chính → chi tiết hậu cảnh',
  },
  {
    id: 'ielts_visual',
    labelVi: 'IELTS Mô tả ảnh',
    descVi: 'Chấm vốn từ miêu tả sinh động, liên kết mạch lạc & tự nhiên',
  },
  {
    id: 'everyday',
    labelVi: 'Giao tiếp tự nhiên',
    descVi: 'Chấm độ rõ ràng, đúng chi tiết ảnh và cấu trúc dễ dùng hàng ngày',
  },
];

const CURATED_PHOTOS: CuratedPhotoPreset[] = [
  {
    id: 'airport',
    titleVi: 'Nhà ga sân bay quốc tế',
    subtitleVi: 'Luyện từ vựng du lịch, hành lý, bảng giờ bay & TOEIC Speaking',
    altText:
      'Busy international airport departure terminal with travelers rolling suitcases near Gate B45 and overhead flight status displays',
    recommendedFocus: 'toeic_speaking',
    imageUrl: airportSampleImg,
  },
  {
    id: 'office',
    titleVi: 'Phòng họp chiến lược công sở',
    subtitleVi: 'Luyện mô tả thuyết trình, biểu đồ, thiết bị họp & tiếng Anh công sở',
    altText:
      'Modern office conference room with a presenter pointing at a project roadmap chart while colleagues take notes with laptops',
    recommendedFocus: 'esp_workplace',
    imageUrl: officeSampleImg,
  },
  {
    id: 'cafe',
    titleVi: 'Góc phố cà phê buổi sáng',
    subtitleVi: 'Luyện miêu tả khung cảnh đời sống, trang phục & IELTS Speaking',
    altText:
      'Sunlit European street cafe terrace with customers drinking iced coffee and croissants beside a vintage green bicycle',
    recommendedFocus: 'ielts_cue',
    imageUrl: cafeSampleImg,
  },
];

const MAX_HISTORY_ITEMS = 6;
const TOEIC_COUNTDOWN_SECONDS = 45;
const ALLOWED_UPLOAD_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024;

function mapLearnerLevel(level?: LearnerCEFRLevel): CEFROption {
  if (level && LEVEL_OPTIONS.includes(level)) return level;
  return 'B1';
}

function loadVisualHistory(uid: string): VisualSnapSession[] {
  try {
    const raw = window.localStorage.getItem(`pilot_visual_snap_v1_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is VisualSnapSession =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.sceneTitleEn === 'string' &&
          Array.isArray(item.detectedObjects)
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function saveVisualHistory(uid: string, sessions: VisualSnapSession[]): void {
  try {
    window.localStorage.setItem(
      `pilot_visual_snap_v1_${uid}`,
      JSON.stringify(sessions.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore storage quota errors safely
  }
}

function extractBase64FromDataUrl(dataUrl: string): { base64: string; mimeType: string } | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể tải hình ảnh này. Vui lòng thử ảnh khác.'));
    img.src = src;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxEdge: number,
  quality: number
): { dataUrl: string; base64: string } {
  const naturalW = img.naturalWidth || img.width || 800;
  const naturalH = img.naturalHeight || img.height || 600;
  const scale = Math.min(1, maxEdge / Math.max(naturalW, naturalH));
  const targetW = Math.max(1, Math.round(naturalW * scale));
  const targetH = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý hình ảnh.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
  return { dataUrl, base64 };
}

async function prepareImageFromSource(
  source: File | string
): Promise<{
  apiBase64: string;
  mimeType: 'image/jpeg';
  previewDataUrl: string;
  thumbnailDataUrl: string;
}> {
  let objectUrl: string | null = null;
  try {
    let imgSrc: string;
    if (typeof source === 'string') {
      imgSrc = source;
    } else {
      if (source.type && !ALLOWED_UPLOAD_MIMES.has(source.type.toLowerCase())) {
        throw new Error('Định dạng ảnh chưa hỗ trợ. Hãy chọn ảnh JPG, PNG hoặc WebP.');
      }
      if (source.size > MAX_RAW_FILE_BYTES) {
        throw new Error('Ảnh gốc lớn hơn 12 MB. Vui lòng chọn ảnh nhẹ hơn.');
      }
      objectUrl = URL.createObjectURL(source);
      imgSrc = objectUrl;
    }

    const img = await loadImageElement(imgSrc);
    const main = renderResizedJpeg(img, 960, 0.8);
    const thumb = renderResizedJpeg(img, 460, 0.68);
    return {
      apiBase64: main.base64,
      mimeType: 'image/jpeg',
      previewDataUrl: main.dataUrl,
      thumbnailDataUrl: thumb.dataUrl,
    };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function getScoreTone(score: number): {
  textClass: string;
  barClass: string;
  labelVi: string;
} {
  if (score >= 85) {
    return {
      textClass: 'text-emerald-600 dark:text-emerald-400',
      barClass: 'bg-emerald-500',
      labelVi: 'Xuất sắc',
    };
  }
  if (score >= 70) {
    return {
      textClass: 'text-sky-600 dark:text-sky-400',
      barClass: 'bg-sky-500',
      labelVi: 'Tốt · Tự nhiên',
    };
  }
  if (score >= 55) {
    return {
      textClass: 'text-amber-600 dark:text-amber-400',
      barClass: 'bg-amber-500',
      labelVi: 'Khá · Cần thêm chi tiết',
    };
  }
  return {
    textClass: 'text-rose-600 dark:text-rose-400',
    barClass: 'bg-rose-500',
    labelVi: 'Cần luyện thêm',
  };
}

export function VisualSnapPage() {
  const { profile, firebaseUser, awardBonusGems, addToast } = useApp();
  const uid = firebaseUser?.uid || 'guest';

  const [level, setLevel] = useState<CEFROption>(() => mapLearnerLevel(profile?.currentLevel));
  const [focusMode, setFocusMode] = useState<VisualFocusMode>('general');
  const [accent, setAccent] = useState<SpeechAccent>('en-US');
  const [examStyle, setExamStyle] = useState<ExamStyleMode>('toeic_q3');

  const [history, setHistory] = useState<VisualSnapSession[]>(() => loadVisualHistory(uid));
  const [showHistory, setShowHistory] = useState(false);

  // Active image buffer (kept in memory at 1024px for sharp preview + accurate grading)
  const [stagedImage, setStagedImage] = useState<{
    apiBase64: string;
    mimeType: 'image/jpeg';
    previewDataUrl: string;
    thumbnailDataUrl: string;
    sourceLabel: string;
  } | null>(null);

  const [activeSession, setActiveSession] = useState<VisualSnapSession | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('explore');
  const [showSummaryVi, setShowSummaryVi] = useState(false);
  const [showModelVi, setShowModelVi] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Record<string, boolean>>({});
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  // Loading & error states
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [evaluatingDesc, setEvaluatingDesc] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Picture Description Challenge state
  const [descriptionText, setDescriptionText] = useState('');
  const [evaluation, setEvaluation] = useState<VisualDescriptionEvaluation | null>(null);
  const [use45sTimer, setUse45sTimer] = useState(true);
  const [timerRunning, setTimerRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(TOEIC_COUNTDOWN_SECONDS);

  // Voice recording state
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const [isRecording, setIsRecording] = useState(false);
  const [liveInterim, setLiveInterim] = useState('');
  const speechCtrlRef = useRef<ContinuousSpeechController | null>(null);
  const baseTextBeforeMicRef = useRef('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Reload history if user changes
  useEffect(() => {
    setHistory(loadVisualHistory(uid));
  }, [uid]);

  // Cleanup speech/audio on unmount
  useEffect(() => {
    return () => {
      speechCtrlRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  // 45-second TOEIC countdown effect
  useEffect(() => {
    if (!timerRunning) return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      if (isRecording) {
        speechCtrlRef.current?.stop();
        setIsRecording(false);
        setLiveInterim('');
      }
      addToast('info', 'Hết 45 giây chuẩn TOEIC! Bạn có thể bấm Chấm điểm ngay.');
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft, isRecording, addToast]);

  const handleSpeak = useCallback(
    (text: string, key: string, rate = 0.94) => {
      if (!text.trim()) return;
      if (speakingKey === key) {
        stopSpeaking();
        setSpeakingKey(null);
        return;
      }
      setSpeakingKey(key);
      speakEnglish(text, {
        accent,
        rate,
        onEnd: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
      });
    },
    [accent, speakingKey]
  );

  const persistSessionUpdate = useCallback(
    (updated: VisualSnapSession) => {
      setActiveSession(updated);
      setHistory((prev) => {
        const next = [updated, ...prev.filter((item) => item.id !== updated.id)].slice(
          0,
          MAX_HISTORY_ITEMS
        );
        saveVisualHistory(uid, next);
        return next;
      });
    },
    [uid]
  );

  const runPhotoAnalysis = useCallback(
    async (
      prepared: {
        apiBase64: string;
        mimeType: 'image/jpeg';
        previewDataUrl: string;
        thumbnailDataUrl: string;
        sourceLabel: string;
      },
      overrideFocus?: VisualFocusMode
    ) => {
      const targetFocus = overrideFocus ?? focusMode;
      setAnalyzingPhoto(true);
      setErrorMsg(null);
      stopSpeaking();
      setSpeakingKey(null);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 40000);
      try {
        const res = await fetch('/api/ai/visual-snap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: prepared.apiBase64,
            mimeType: prepared.mimeType,
            level,
            focusMode: targetFocus,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok) {
          const fallbackMsg =
            res.status === 413
              ? 'Ảnh có dung lượng quá lớn. Vui lòng chọn ảnh nhẹ hơn.'
              : res.status === 503 || res.status === 504
                ? 'Máy chủ AI đang bận hoặc phản hồi chậm. Vui lòng thử lại sau vài giây.'
                : 'Không thể phân tích hình ảnh lúc này. Vui lòng thử lại.';
          throw new Error(typeof data.error === 'string' ? data.error : fallbackMsg);
        }

        const newSession: VisualSnapSession = {
          id: `vsnap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          createdAt: Date.now(),
          sourceLabel: prepared.sourceLabel,
          thumbnailDataUrl: prepared.thumbnailDataUrl,
          sceneTitleEn: String(data.sceneTitleEn || 'Visual Scene'),
          sceneTitleVi: String(data.sceneTitleVi || 'Phân tích khung cảnh'),
          sceneSummaryEn: String(data.sceneSummaryEn || ''),
          sceneSummaryVi: String(data.sceneSummaryVi || ''),
          level,
          focusMode: targetFocus,
          detectedObjects: Array.isArray(data.detectedObjects)
            ? (data.detectedObjects as DetectedVisualObject[])
            : [],
          spatialPhrases: Array.isArray(data.spatialPhrases)
            ? (data.spatialPhrases as SpatialPhraseItem[])
            : [],
          practicePrompts: Array.isArray(data.practicePrompts)
            ? (data.practicePrompts as PracticePromptItem[])
            : [],
        };

        setStagedImage(prepared);
        setMasteredIds({});
        setDescriptionText('');
        setEvaluation(null);
        setShowSummaryVi(false);
        setShowModelVi(false);
        setActiveTab('explore');
        setTimerRunning(false);
        setSecondsLeft(TOEIC_COUNTDOWN_SECONDS);
        persistSessionUpdate(newSession);
        addToast(
          'success',
          `AI đã nhận diện ${newSession.detectedObjects.length} từ vựng thực tế từ ảnh!`
        );
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        const msg = isAbort
          ? 'Yêu cầu phân tích ảnh mất quá nhiều thời gian. Vui lòng thử lại.'
          : err instanceof Error
            ? err.message
            : 'Có lỗi khi phân tích hình ảnh. Vui lòng thử lại.';
        setErrorMsg(msg);
        addToast('error', msg);
      } finally {
        window.clearTimeout(timeoutId);
        setAnalyzingPhoto(false);
      }
    },
    [focusMode, level, persistSessionUpdate, addToast]
  );

  const handleSelectFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      setErrorMsg(null);
      try {
        const compressed = await prepareImageFromSource(file);
        const prepared = {
          ...compressed,
          sourceLabel: file.name || 'Ảnh chụp thực tế',
        };
        setStagedImage(prepared);
        await runPhotoAnalysis(prepared);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể đọc tệp ảnh này.';
        setErrorMsg(msg);
        addToast('error', msg);
      }
    },
    [runPhotoAnalysis, addToast]
  );

  const handleSelectCurated = useCallback(
    async (preset: CuratedPhotoPreset) => {
      setErrorMsg(null);
      setFocusMode(preset.recommendedFocus);
      try {
        const compressed = await prepareImageFromSource(preset.imageUrl);
        const prepared = {
          ...compressed,
          sourceLabel: preset.titleVi,
        };
        setStagedImage(prepared);
        await runPhotoAnalysis(prepared, preset.recommendedFocus);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể nạp ảnh mẫu.';
        setErrorMsg(msg);
        addToast('error', msg);
      }
    },
    [runPhotoAnalysis, addToast]
  );

  const handleOpenHistoryItem = useCallback((item: VisualSnapSession) => {
    const extracted = extractBase64FromDataUrl(item.thumbnailDataUrl);
    if (extracted) {
      setStagedImage({
        apiBase64: extracted.base64,
        mimeType: 'image/jpeg',
        previewDataUrl: item.thumbnailDataUrl,
        thumbnailDataUrl: item.thumbnailDataUrl,
        sourceLabel: item.sourceLabel,
      });
    } else {
      setStagedImage(null);
    }
    setActiveSession(item);
    setLevel(item.level);
    setFocusMode(item.focusMode);
    setDescriptionText(item.lastDescription || '');
    setEvaluation(item.lastEvaluation || null);
    setMasteredIds({});
    setActiveTab('explore');
    setTimerRunning(false);
    setSecondsLeft(TOEIC_COUNTDOWN_SECONDS);
    setShowHistory(false);
    setErrorMsg(null);
  }, []);

  const handleDeleteHistoryItem = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveVisualHistory(uid, next);
        return next;
      });
      if (activeSession?.id === id) {
        setActiveSession(null);
        setStagedImage(null);
      }
    },
    [uid, activeSession]
  );

  const handleToggleRecording = useCallback(() => {
    if (isRecording) {
      speechCtrlRef.current?.stop();
      setIsRecording(false);
      setLiveInterim('');
      setTimerRunning(false);
      return;
    }

    stopSpeaking();
    setSpeakingKey(null);
    setErrorMsg(null);
    baseTextBeforeMicRef.current = descriptionText.trim();

    if (use45sTimer && secondsLeft <= 0) {
      setSecondsLeft(TOEIC_COUNTDOWN_SECONDS);
    }
    if (use45sTimer) {
      setTimerRunning(true);
    }

    const controller = startContinuousSpeechCapture({
      accent,
      autoRestartOnSilence: true,
      maxDurationMs: use45sTimer ? TOEIC_COUNTDOWN_SECONDS * 1000 : 90_000,
      onStart: () => {
        setIsRecording(true);
      },
      onTranscriptChange: ({ finalText, interimText }) => {
        const prefix = baseTextBeforeMicRef.current;
        const combinedFinal = [prefix, finalText].filter(Boolean).join(' ').trim();
        setDescriptionText(combinedFinal);
        setLiveInterim(interimText);
      },
      onComplete: ({ transcript }) => {
        const prefix = baseTextBeforeMicRef.current;
        const merged = [prefix, transcript].filter(Boolean).join(' ').trim();
        if (merged) {
          setDescriptionText(merged);
        }
        setLiveInterim('');
        setIsRecording(false);
        setTimerRunning(false);
      },
      onError: (_code, messageVi) => {
        setIsRecording(false);
        setLiveInterim('');
        setTimerRunning(false);
        addToast('error', messageVi);
      },
    });

    speechCtrlRef.current = controller;
  }, [isRecording, descriptionText, use45sTimer, secondsLeft, accent, addToast]);

  const handleEvaluateDescription = useCallback(async () => {
    if (!activeSession) return;
    if (isRecording) {
      speechCtrlRef.current?.stop();
      setIsRecording(false);
      setLiveInterim('');
    }
    setTimerRunning(false);

    const cleanedDesc = descriptionText.trim();
    if (cleanedDesc.length < 10) {
      addToast('error', 'Hãy nói hoặc viết ít nhất 1–2 câu tiếng Anh mô tả ảnh nhé.');
      return;
    }

    // Resolve image base64 (either high-res stagedImage or thumbnail fallback)
    let imgBase64 = stagedImage?.apiBase64 || '';
    let imgMime = stagedImage?.mimeType || 'image/jpeg';
    if (!imgBase64 && activeSession.thumbnailDataUrl) {
      const extracted = extractBase64FromDataUrl(activeSession.thumbnailDataUrl);
      if (extracted) {
        imgBase64 = extracted.base64;
        imgMime = extracted.mimeType as 'image/jpeg';
      }
    }
    if (!imgBase64) {
      addToast('error', 'Không tìm thấy dữ liệu ảnh để đối chiếu. Hãy tải lại ảnh nhé.');
      return;
    }

    setEvaluatingDesc(true);
    setErrorMsg(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 40000);
    try {
      const res = await fetch('/api/ai/visual-describe-eval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: imgBase64,
          mimeType: imgMime,
          description: cleanedDesc,
          level,
          examStyle,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const fallbackMsg =
          res.status === 413
            ? 'Ảnh gửi đối chiếu có dung lượng quá lớn. Hãy tải lại ảnh nhẹ hơn.'
            : res.status === 503 || res.status === 504
              ? 'Máy chủ AI đang bận hoặc phản hồi chậm. Vui lòng thử chấm lại sau vài giây.'
              : 'Không thể chấm bài mô tả ảnh lúc này. Vui lòng thử lại.';
        throw new Error(typeof data.error === 'string' ? data.error : fallbackMsg);
      }

      const evalResult = data as unknown as VisualDescriptionEvaluation;
      setEvaluation(evalResult);
      setShowModelVi(false);

      const shouldAward = !activeSession.rewardClaimed;
      const updatedSession: VisualSnapSession = {
        ...activeSession,
        lastDescription: cleanedDesc,
        lastEvaluation: evalResult,
        bestScore: Math.max(activeSession.bestScore ?? 0, evalResult.overallScore),
        rewardClaimed: true,
      };
      persistSessionUpdate(updatedSession);

      if (shouldAward) {
        playCorrectBeep();
        void awardBonusGems(0, 'Hoàn thành Học Tiếng Anh qua Hình Ảnh AI', 15);
        addToast('success', 'Xuất sắc! Bạn nhận +15 Exp khi hoàn thành thử thách mô tả ảnh AI.');
      } else {
        addToast('success', `AI đã chấm điểm mô tả ảnh: ${evalResult.overallScore}/100!`);
      }
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const msg = isAbort
        ? 'Yêu cầu chấm bài mô tả ảnh mất quá nhiều thời gian. Vui lòng thử lại.'
        : err instanceof Error
          ? err.message
          : 'Lỗi khi chấm bài mô tả ảnh. Vui lòng thử lại.';
      setErrorMsg(msg);
      addToast('error', msg);
    } finally {
      window.clearTimeout(timeoutId);
      setEvaluatingDesc(false);
    }
  }, [
    activeSession,
    isRecording,
    descriptionText,
    stagedImage,
    level,
    examStyle,
    persistSessionUpdate,
    awardBonusGems,
    addToast,
  ]);

  const masteredCount = useMemo(() => {
    if (!activeSession) return 0;
    return activeSession.detectedObjects.filter((obj) => masteredIds[obj.id]).length;
  }, [activeSession, masteredIds]);

  const activePreviewUrl = stagedImage?.previewDataUrl || activeSession?.thumbnailDataUrl || '';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Hidden native inputs for Upload & Mobile/Desktop Camera */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleSelectFile(f);
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleSelectFile(f);
        }}
      />

      {/* Top Studio Header & Configuration Strip */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                AI Học Tiếng Anh qua Hình Ảnh Thực Tế
              </h1>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                Chụp hoặc chọn bất kỳ bức ảnh nào để AI bóc tách từ vựng thực tế, luyện phản xạ mô tả ảnh TOEIC/IELTS và chấm độ chính xác thị giác.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Accent switcher */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/80">
              {(['en-US', 'en-GB'] as SpeechAccent[]).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => setAccent(acc)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    accent === acc
                      ? 'bg-white text-sky-700 shadow-xs dark:bg-slate-700 dark:text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {acc === 'en-US' ? 'Giọng Mỹ (US)' : 'Giọng Anh (UK)'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <History className="h-3.5 w-3.5" />
              Lịch sử ({history.length})
            </button>

            {activeSession && (
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  speechCtrlRef.current?.abort();
                  setIsRecording(false);
                  setTimerRunning(false);
                  setActiveSession(null);
                  setEvaluation(null);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Chọn ảnh khác
              </button>
            )}
          </div>
        </div>

        {/* Compact Level & Focus Controls */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Trình độ:
            </span>
            {LEVEL_OPTIONS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevel(lvl)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  level === lvl
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Mục tiêu:
            </span>
            {FOCUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                title={opt.hintVi}
                onClick={() => setFocusMode(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  focusMode === opt.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {opt.labelVi}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Collapsible History Drawer */}
      {showHistory && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <History className="h-4 w-4 text-sky-600" />
              Ảnh đã phân tích gần đây
            </h2>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {history.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
              Chưa có ảnh nào trong lịch sử. Hãy tải ảnh của bạn hoặc chọn 1 ảnh mẫu bên dưới để bắt đầu.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 transition-colors hover:border-sky-300 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-sky-700"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenHistoryItem(item)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <img
                      src={item.thumbnailDataUrl}
                      alt={item.sceneTitleEn}
                      referrerPolicy="no-referrer"
                      className="h-14 w-16 shrink-0 rounded-lg object-cover bg-slate-200 dark:bg-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {item.sceneTitleVi}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.level} · {item.detectedObjects.length} từ vựng
                        {typeof item.bestScore === 'number' ? ` · ${item.bestScore}/100` : ''}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label="Xóa ảnh khỏi lịch sử"
                    onClick={() => handleDeleteHistoryItem(item.id)}
                    className="rounded-lg p-1.5 text-slate-400 opacity-70 transition-colors hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="flex-1">{errorMsg}</div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="rounded p-0.5 hover:bg-rose-100 dark:hover:bg-rose-900/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Analyzing State */}
      {analyzingPhoto && (
        <section className="rounded-2xl border border-sky-200 bg-white p-8 shadow-sm dark:border-sky-900/50 dark:bg-slate-900">
          <div className="mx-auto flex max-w-md flex-col items-center text-center">
            {stagedImage?.previewDataUrl && (
              <div className="relative mb-5 w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                <img
                  src={stagedImage.previewDataUrl}
                  alt="Ảnh đang được AI phân tích"
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full object-cover opacity-80"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/35">
                  <div className="flex items-center gap-2 rounded-xl bg-slate-900/90 px-4 py-2 text-sm font-semibold text-white shadow-lg">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                    AI Thị giác đang quan sát từng chi tiết...
                  </div>
                </div>
              </div>
            )}
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Đang bóc tách từ vựng & ngữ cảnh thực tế ({level})
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Captain Pilot AI đang nhận diện đồ vật, hành động, cụm từ chỉ vị trí và tạo câu hỏi luyện nói trực tiếp từ ảnh của bạn.
            </p>
          </div>
        </section>
      )}

      {/* STAGE 1: PHOTO PICKER (UPLOAD / CAMERA + 3 CURATED SCENES) */}
      {!analyzingPhoto && !activeSession && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Upload / Camera Dropzone */}
          <div className="lg:col-span-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                void handleSelectFile(dropped);
              }}
              className={`flex h-full flex-col justify-between rounded-2xl border-2 border-dashed p-6 transition-colors ${
                isDragging
                  ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/30'
                  : 'border-slate-300 bg-white hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-sky-600'
              }`}
            >
              <div className="flex flex-col items-center py-6 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                  <ImageIcon className="h-7 w-7" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Chụp hoặc tải ảnh thực tế của bạn
                </h2>
                <p className="mt-1.5 max-w-xs text-sm text-slate-600 dark:text-slate-400">
                  Bàn làm việc, thực đơn quán ăn, đường phố, thiết bị chuyên ngành hay bất kỳ khung cảnh nào bạn muốn nói bằng tiếng Anh.
                </p>

                <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-700"
                  >
                    <Upload className="h-4 w-4" />
                    Chọn ảnh từ máy
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <Camera className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    Chụp bằng Camera
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  Ảnh được tối ưu thông minh & riêng tư:
                </p>
                <p className="mt-1">
                  Hỗ trợ JPG, PNG, WebP (tự động nén gọn dưới 1024px trên máy trước khi gửi AI phân tích tức thì, không lưu công khai).
                </p>
              </div>
            </div>
          </div>

          {/* 3 Curated Editorial Practice Photos */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Hoặc luyện ngay với 3 bối cảnh thực tế chọn lọc
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nhấn vào bất kỳ bức ảnh nào để AI phân tích từ vựng và mở thử thách mô tả ảnh ngay lập tức.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {CURATED_PHOTOS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => void handleSelectCurated(preset)}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 text-left transition-all hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-sky-600"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                      <img
                        src={preset.imageUrl}
                        alt={preset.altText}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent p-3">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
                          <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                          Phân tích ngay
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-3">
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-sky-700 dark:text-white dark:group-hover:text-sky-400">
                        {preset.titleVi}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {preset.subtitleVi}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: ACTIVE VISUAL WORKSPACE */}
      {!analyzingPhoto && activeSession && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* LEFT COLUMN: Active Photo + Guided Prompts */}
          <div className="space-y-4 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800">
                {activePreviewUrl ? (
                  <img
                    src={activePreviewUrl}
                    alt={activeSession.sceneTitleEn}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-400">
                    <ImageIcon className="h-10 w-10" />
                  </div>
                )}
              </div>

              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {activeSession.sceneTitleEn}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {activeSession.sceneTitleVi}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {activeSession.level}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {stagedImage && (
                    <button
                      type="button"
                      onClick={() => void runPhotoAnalysis(stagedImage)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Phân tích lại ({level})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Tải ảnh mới
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Chụp ảnh mới
                  </button>
                </div>
              </div>
            </div>

            {/* Guided Observation Questions */}
            {activeSession.practicePrompts.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Câu hỏi gợi ý quan sát & trả lời nhanh
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Thử trả lời thành tiếng từng câu trước khi vào phần mô tả ảnh đầy đủ.
                </p>
                <div className="mt-3 space-y-2.5">
                  {activeSession.practicePrompts.map((item, idx) => {
                    const key = `prompt_${idx}`;
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {idx + 1}. {item.questionEn}
                          </p>
                          <button
                            type="button"
                            aria-label="Nghe câu hỏi"
                            onClick={() => handleSpeak(item.questionEn, key, 0.92)}
                            className={`shrink-0 rounded-lg p-1.5 transition-colors ${
                              speakingKey === key
                                ? 'bg-sky-600 text-white'
                                : 'bg-white text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:bg-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          Gợi ý: {item.hintVi}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Two-Tab Learning & Picture Description Studio */}
          <div className="space-y-4 lg:col-span-7">
            {/* Clean Tab Switcher */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setActiveTab('explore')}
                className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                  activeTab === 'explore'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Layers className="h-4 w-4" />
                <span>Từ vựng & Bối cảnh ({activeSession.detectedObjects.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('describe')}
                className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                  activeTab === 'describe'
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Mic className="h-4 w-4" />
                <span>Thử thách Mô tả Ảnh</span>
                {typeof activeSession.bestScore === 'number' && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      activeTab === 'describe'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    {activeSession.bestScore}
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: VOCABULARY & SCENE EXPLORER */}
            {activeTab === 'explore' && (
              <div className="space-y-4">
                {/* Scene Description Card */}
                {activeSession.sceneSummaryEn && (
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Mô tả tổng quan khung cảnh ({activeSession.level})
                      </h3>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSpeak(activeSession.sceneSummaryEn, 'summary_en', 0.92)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            speakingKey === 'summary_en'
                              ? 'bg-sky-600 text-white'
                              : 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60'
                          }`}
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          {speakingKey === 'summary_en' ? 'Đang đọc...' : 'Nghe đoạn mẫu'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowSummaryVi((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {showSummaryVi ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          {showSummaryVi ? 'Ẩn dịch' : 'Xem nghĩa Việt'}
                        </button>
                      </div>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {activeSession.sceneSummaryEn}
                    </p>
                    {showSummaryVi && activeSession.sceneSummaryVi && (
                      <p className="mt-2.5 rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                        {activeSession.sceneSummaryVi}
                      </p>
                    )}
                  </div>
                )}

                {/* Detected Real-World Vocabulary Cards */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Từ vựng nhận diện trực tiếp trong ảnh
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Bấm loa để nghe phát âm chuẩn và tích chọn từng từ bạn đã ghi nhớ.
                      </p>
                    </div>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      Đã ôn: {masteredCount}/{activeSession.detectedObjects.length}
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {activeSession.detectedObjects.map((obj) => {
                      const isMastered = Boolean(masteredIds[obj.id]);
                      const wordKey = `word_${obj.id}`;
                      const exKey = `ex_${obj.id}`;
                      return (
                        <div
                          key={obj.id}
                          className={`flex flex-col justify-between rounded-xl border p-3.5 transition-colors ${
                            isMastered
                              ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
                              : 'border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/50'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-baseline gap-1.5">
                                  <span className="text-base font-bold text-slate-900 dark:text-white">
                                    {obj.word}
                                  </span>
                                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    ({obj.partOfSpeech})
                                  </span>
                                </div>
                                {obj.ipa && (
                                  <p className="text-xs font-mono text-sky-700 dark:text-sky-400">
                                    {obj.ipa}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Nghe phát âm ${obj.word}`}
                                  onClick={() => handleSpeak(obj.word, wordKey, 0.88)}
                                  className={`rounded-lg p-1.5 transition-colors ${
                                    speakingKey === wordKey
                                      ? 'bg-sky-600 text-white'
                                      : 'bg-white text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:bg-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Đánh dấu đã nhớ"
                                  onClick={() =>
                                    setMasteredIds((prev) => ({
                                      ...prev,
                                      [obj.id]: !prev[obj.id],
                                    }))
                                  }
                                  className={`rounded-lg p-1.5 transition-colors ${
                                    isMastered
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-white text-slate-400 hover:text-emerald-600 dark:bg-slate-700 dark:text-slate-400'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <p className="mt-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                              {obj.meaningVi}
                            </p>

                            {obj.spatialHintVi && (
                              <p className="mt-1.5 flex items-start gap-1 text-xs text-slate-600 dark:text-slate-400">
                                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                                <span>{obj.spatialHintVi}</span>
                              </p>
                            )}

                            {obj.collocationEn && (
                              <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                                <span className="font-semibold text-slate-500 dark:text-slate-400">
                                  Cụm tự nhiên:{' '}
                                </span>
                                <span className="font-semibold">{obj.collocationEn}</span>
                              </p>
                            )}
                          </div>

                          {obj.exampleEn && (
                            <div className="mt-2.5 flex items-start justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-700/70">
                              <p className="text-xs italic leading-relaxed text-slate-600 dark:text-slate-300">
                                “{obj.exampleEn}”
                              </p>
                              <button
                                type="button"
                                aria-label="Nghe câu ví dụ"
                                onClick={() => handleSpeak(obj.exampleEn, exKey, 0.92)}
                                className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-sky-600 dark:hover:bg-slate-700"
                              >
                                <Volume2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Spatial & Action Phrases Cheat-Sheet */}
                {activeSession.spatialPhrases.length > 0 && (
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Cụm từ chỉ vị trí & hành động ăn điểm (TOEIC / IELTS)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('describe')}
                        className="text-xs font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400"
                      >
                        Dùng để mô tả ảnh →
                      </button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {activeSession.spatialPhrases.map((sp, idx) => {
                        const spKey = `sp_${idx}`;
                        return (
                          <div
                            key={spKey}
                            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold text-sky-700 dark:text-sky-400">
                                  {sp.phraseEn}
                                </p>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  {sp.meaningVi}
                                </p>
                              </div>
                              <button
                                type="button"
                                aria-label="Nghe cụm từ"
                                onClick={() => handleSpeak(sp.usageExampleEn || sp.phraseEn, spKey, 0.9)}
                                className="rounded-lg bg-white p-1.5 text-slate-600 hover:text-sky-600 dark:bg-slate-700 dark:text-slate-200"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {sp.usageExampleEn && (
                              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                                {sp.usageExampleEn}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: PICTURE DESCRIPTION CHALLENGE (VOICE + TEXT + MULTIMODAL AI GRADING) */}
            {activeTab === 'describe' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Thử thách Mô tả Ảnh (AI đối chiếu trực tiếp với hình)
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        Nói bằng Micro hoặc gõ 3–6 câu tiếng Anh mô tả bối cảnh, hành động và vị trí các chi tiết bạn thấy. Hoàn thành nhận <span className="font-semibold text-emerald-600 dark:text-emerald-400">+15 Exp</span>.
                      </p>
                    </div>

                    {/* 45s TOEIC Countdown Toggle */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setUse45sTimer((v) => !v);
                          setTimerRunning(false);
                          setSecondsLeft(TOEIC_COUNTDOWN_SECONDS);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          use45sTimer
                            ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Đếm ngược 45s: {use45sTimer ? 'Bật' : 'Tắt'}
                      </button>
                    </div>
                  </div>

                  {/* Exam Style Selector */}
                  <div className="mt-4 grid gap-2 sm:grid-cols-3">
                    {EXAM_STYLE_OPTIONS.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setExamStyle(style.id)}
                        className={`rounded-xl border p-2.5 text-left transition-colors ${
                          examStyle === style.id
                            ? 'border-sky-500 bg-sky-50/70 dark:border-sky-500 dark:bg-sky-950/40'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {style.labelVi}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                          {style.descVi}
                        </p>
                      </button>
                    ))}
                  </div>

                  {/* Active Countdown Bar */}
                  {use45sTimer && (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-600 dark:text-slate-300">
                          Đồng hồ mô tả ảnh chuẩn TOEIC Speaking Q3–4
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              secondsLeft <= 10
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            00:{String(secondsLeft).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (timerRunning) {
                                setTimerRunning(false);
                              } else {
                                if (secondsLeft <= 0) setSecondsLeft(TOEIC_COUNTDOWN_SECONDS);
                                setTimerRunning(true);
                              }
                            }}
                            className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-xs hover:bg-slate-100 dark:bg-slate-700 dark:text-slate-200"
                          >
                            {timerRunning ? 'Tạm dừng' : 'Bắt đầu'}
                          </button>
                          <button
                            type="button"
                            aria-label="Đặt lại đồng hồ"
                            onClick={() => {
                              setTimerRunning(false);
                              setSecondsLeft(TOEIC_COUNTDOWN_SECONDS);
                            }}
                            className="rounded-md p-1 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className={`h-full transition-all duration-500 ${
                            secondsLeft <= 10 ? 'bg-rose-500' : 'bg-sky-600'
                          }`}
                          style={{
                            width: `${Math.round((secondsLeft / TOEIC_COUNTDOWN_SECONDS) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Quick Insert Spatial Starters */}
                  {activeSession.spatialPhrases.length > 0 && (
                    <div className="mt-4">
                      <p className="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Bấm để chèn nhanh cụm mở câu:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSession.spatialPhrases.slice(0, 4).map((sp, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setDescriptionText((prev) => {
                                const trimmed = prev.trim();
                                return trimmed ? `${trimmed} ${sp.phraseEn} ` : `${sp.phraseEn} `;
                              });
                            }}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-600"
                          >
                            + {sp.phraseEn}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Voice + Text Input Area */}
                  <div className="mt-4">
                    <textarea
                      rows={5}
                      value={
                        isRecording && liveInterim
                          ? `${descriptionText}${descriptionText ? ' ' : ''}${liveInterim}`
                          : descriptionText
                      }
                      onChange={(e) => {
                        if (!isRecording) {
                          setDescriptionText(e.target.value);
                        }
                      }}
                      placeholder="Ví dụ: This photograph shows a busy airport departure lounge. In the foreground, several passengers are pulling rolling suitcases toward the boarding gate..."
                      className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {descriptionText.trim()
                          ? `${descriptionText.trim().split(/\s+/).length} từ`
                          : '0 từ'}{' '}
                        · Khuyên dùng 35–90 từ
                      </span>
                      {descriptionText.trim().length > 0 && !isRecording && (
                        <button
                          type="button"
                          onClick={() => setDescriptionText('')}
                          className="text-slate-500 hover:text-rose-600"
                        >
                          Xóa nội dung
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Primary Action Row: Record Voice + Submit for AI Vision Grading */}
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    {speechSupported ? (
                      <button
                        type="button"
                        onClick={handleToggleRecording}
                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                          isRecording
                            ? 'bg-rose-600 text-white shadow-sm hover:bg-rose-700'
                            : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="h-4 w-4 fill-current" />
                            Dừng ghi âm
                          </>
                        ) : (
                          <>
                            <Mic className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                            Nói mô tả bằng Micro
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        <MicOff className="h-3.5 w-3.5" />
                        Trình duyệt chưa hỗ trợ Micro — hãy gõ mô tả ở trên
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={evaluatingDesc || descriptionText.trim().length < 10}
                      onClick={() => void handleEvaluateDescription()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {evaluatingDesc ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          AI đang đối chiếu ảnh & chấm điểm...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          Chấm điểm Mô tả bằng AI Thị giác
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* EVALUATION SCORECARD */}
                {evaluation && (
                  <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    {/* Score Header */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-sky-600">
                          <span className="text-xl font-extrabold leading-none tabular-nums">
                            {evaluation.overallScore}
                          </span>
                          <span className="mt-0.5 text-[10px] font-medium opacity-80">/100</span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-base font-bold text-slate-900 dark:text-white">
                              Kết quả Chấm Mô tả Ảnh
                            </h4>
                            <span className="rounded-md bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                              CEFR {evaluation.estimatedCefr}
                            </span>
                          </div>
                          <p
                            className={`mt-0.5 text-xs font-semibold ${
                              getScoreTone(evaluation.overallScore).textClass
                            }`}
                          >
                            {getScoreTone(evaluation.overallScore).labelVi}
                          </p>
                        </div>
                      </div>

                      {activeSession.rewardClaimed && (
                        <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <Award className="h-4 w-4" />
                          Đã nhận +15 Exp
                        </div>
                      )}
                    </div>

                    {/* 3 Sub-score Meters */}
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[
                        {
                          label: 'Độ chính xác chi tiết ảnh',
                          score: evaluation.visualAccuracyScore,
                        },
                        { label: 'Từ vựng miêu tả', score: evaluation.vocabScore },
                        { label: 'Ngữ pháp & Diễn đạt', score: evaluation.grammarScore },
                      ].map((metric) => {
                        const tone = getScoreTone(metric.score);
                        return (
                          <div
                            key={metric.label}
                            className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                {metric.label}
                              </span>
                              <span className={`font-bold tabular-nums ${tone.textClass}`}>
                                {metric.score}%
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                              <div
                                className={`h-full rounded-full ${tone.barClass}`}
                                style={{ width: `${metric.score}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Coach Summary */}
                    <p className="rounded-xl bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                      {evaluation.summaryVi}
                    </p>

                    {/* Details Caught vs Missed */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                        <h5 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />
                          Chi tiết ảnh bạn đã nắm bắt tốt
                        </h5>
                        {evaluation.visualDetailsCaught.length > 0 ? (
                          <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                            {evaluation.visualDetailsCaught.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                            Hãy mô tả cụ thể hơn về con người, trang phục và đồ vật bạn thấy trong ảnh.
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                        <h5 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                          <Eye className="h-4 w-4" />
                          Chi tiết nổi bật nên bổ sung
                        </h5>
                        {evaluation.missedDetailsVi.length > 0 ? (
                          <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                            {evaluation.missedDetailsVi.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                            Bạn đã bao quát đầy đủ các chi tiết chính của bức ảnh!
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Grammar Fixes */}
                    {evaluation.grammarFixes.length > 0 && (
                      <div>
                        <h5 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Chỉnh sửa ngữ pháp & diễn đạt tự nhiên
                        </h5>
                        <div className="space-y-2">
                          {evaluation.grammarFixes.map((fix, idx) => (
                            <div
                              key={idx}
                              className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                            >
                              <p className="text-rose-600 line-through dark:text-rose-400">
                                {fix.original}
                              </p>
                              <p className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                → {fix.fixed}
                              </p>
                              <p className="mt-1 text-slate-600 dark:text-slate-300">
                                {fix.explanationVi}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Vocabulary Upgrades */}
                    {evaluation.upgradedVocab.length > 0 && (
                      <div>
                        <h5 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Nâng cấp từ vựng ghi điểm cao hơn
                        </h5>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {evaluation.upgradedVocab.map((up, idx) => {
                            const upKey = `up_${idx}`;
                            return (
                              <div
                                key={upKey}
                                className="flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                              >
                                <div>
                                  <p className="text-slate-500 dark:text-slate-400">
                                    {up.simpleWord ? `${up.simpleWord} → ` : ''}
                                    <span className="font-bold text-sky-700 dark:text-sky-400">
                                      {up.betterPhrase}
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                                    {up.meaningVi}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  aria-label="Nghe cụm nâng cấp"
                                  onClick={() => handleSpeak(up.betterPhrase, upKey, 0.9)}
                                  className="shrink-0 rounded-lg bg-white p-1.5 text-slate-600 hover:text-sky-600 dark:bg-slate-700 dark:text-slate-200"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* High-Scoring Model Answer with Shadowing Playback */}
                    {evaluation.modelDescriptionEn && (
                      <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 p-4 dark:border-sky-900/60 dark:bg-sky-950/25">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h5 className="flex items-center gap-1.5 text-sm font-bold text-sky-900 dark:text-sky-200">
                            <Sparkles className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                            Bài mô tả mẫu chuẩn Band 7.5+ (Nghe & Nhại theo)
                          </h5>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleSpeak(evaluation.modelDescriptionEn, 'model_slow', 0.82)
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                                speakingKey === 'model_slow'
                                  ? 'bg-sky-600 text-white'
                                  : 'bg-white text-sky-700 hover:bg-sky-100 dark:bg-slate-800 dark:text-sky-300'
                              }`}
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                              0.8x
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSpeak(evaluation.modelDescriptionEn, 'model_norm', 0.96)
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                                speakingKey === 'model_norm'
                                  ? 'bg-sky-600 text-white'
                                  : 'bg-sky-600 text-white hover:bg-sky-700'
                              }`}
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                              Nghe mẫu
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowModelVi((v) => !v)}
                              className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {showModelVi ? 'Ẩn dịch' : 'Dịch Việt'}
                            </button>
                          </div>
                        </div>

                        <p className="mt-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                          {evaluation.modelDescriptionEn}
                        </p>
                        {showModelVi && evaluation.modelDescriptionVi && (
                          <p className="mt-2.5 rounded-lg bg-white/80 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                            {evaluation.modelDescriptionVi}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
