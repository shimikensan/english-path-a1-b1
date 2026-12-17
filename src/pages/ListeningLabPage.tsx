import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Ear,
  Eye,
  EyeOff,
  Headphones,
  HelpCircle,
  History,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LearnerCEFRLevel } from '../types';
import { playCorrectBeep } from '../utils/cockpitAudio';
import {
  buildFirstLetterHint,
  evaluateDictation,
  type DictationScoreResult,
} from '../utils/dictationScorer';
import { speakEnglish, stopSpeaking, type SpeechAccent } from '../utils/speech';
import {
  getReusableHtmlAudio,
  playArrayBufferOnSharedContext,
  unlockMobileAudio,
  type DecodedAudioPlaybackHandle,
} from '../utils/mobileAudio';

type CEFROption = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'ESP';
type ListeningContextId =
  | 'casual_linking'
  | 'airport_aviation'
  | 'news_podcast'
  | 'toeic_workplace'
  | 'ielts_lecture'
  | 'esp_radio';
type VoiceId = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
type AudioEngineMode = 'studio_ai' | 'browser_tts';
type LabTab = 'dictation' | 'comprehension';

interface ConnectedSpeechNote {
  phrase: string;
  spokenForm: string;
  explanationVi: string;
}

interface TrickyWordNote {
  word: string;
  ipa: string;
  tipVi: string;
}

interface ListeningSentence {
  id: string;
  en: string;
  vi: string;
  connectedSpeechNotes: ConnectedSpeechNote[];
  trickyWords: TrickyWordNote[];
}

interface ListeningCompQuestion {
  id: string;
  questionEn: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationVi: string;
}

interface ListeningLabPackage {
  id: string;
  createdAt: number;
  titleEn: string;
  titleVi: string;
  scenarioSummaryVi: string;
  voiceStyleHint: string;
  level: CEFROption;
  context: ListeningContextId;
  accent: SpeechAccent;
  voice: VoiceId;
  sentences: ListeningSentence[];
  comprehensionQuestions: ListeningCompQuestion[];
  rewardClaimed?: boolean;
  bestAccuracyPercent?: number;
}

const LEVEL_OPTIONS: CEFROption[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'ESP'];
const PLAYBACK_SPEEDS = [0.7, 0.85, 1.0, 1.15] as const;

const CONTEXT_OPTIONS: Array<{ id: ListeningContextId; labelVi: string; subtitleVi: string }> = [
  {
    id: 'casual_linking',
    labelVi: 'Giao tiếp tự nhiên & Nối âm',
    subtitleVi: 'Tập bắt nối âm, nuốt âm, dạng yếu trong hội thoại đời thường',
  },
  {
    id: 'airport_aviation',
    labelVi: 'Sân bay & Hàng không',
    subtitleVi: 'Thông báo cửa khởi hành, tổ bay, điều phối chuyến bay',
  },
  {
    id: 'news_podcast',
    labelVi: 'Bản tin & Podcast ngắn',
    subtitleVi: 'Tin tức ngắn gọn có số liệu, thời gian và nhịp đọc phát thanh',
  },
  {
    id: 'toeic_workplace',
    labelVi: 'Họp công sở · TOEIC',
    subtitleVi: 'Tin nhắn thoại, lịch họp, thông báo khách hàng kiểu TOEIC Part 3–4',
  },
  {
    id: 'ielts_lecture',
    labelVi: 'Bài giảng học thuật · IELTS',
    subtitleVi: 'Mini-lecture có từ chuyển ý và bẫy thông tin kiểu IELTS Listening',
  },
  {
    id: 'esp_radio',
    labelVi: 'Đàm thoại kỹ thuật · ESP',
    subtitleVi: 'An ninh soi chiếu, chế áp UAV/RF, kiểm nghiệm phòng Lab',
  },
];

const VOICE_OPTIONS: Array<{
  id: VoiceId;
  nameVi: string;
  detailVi: string;
  defaultAccent: SpeechAccent;
}> = [
  { id: 'Kore', nameVi: 'Kore · Nữ US', detailVi: 'Tự nhiên, rõ ràng', defaultAccent: 'en-US' },
  { id: 'Puck', nameVi: 'Puck · Nam US', detailVi: 'Trẻ trung, linh hoạt', defaultAccent: 'en-US' },
  { id: 'Charon', nameVi: 'Charon · Giọng UK', detailVi: 'Trầm ấm, chuẩn Anh', defaultAccent: 'en-GB' },
  { id: 'Fenrir', nameVi: 'Fenrir · Phát thanh', detailVi: 'Mạnh mẽ, dứt khoát', defaultAccent: 'en-US' },
  { id: 'Zephyr', nameVi: 'Zephyr · Podcast', detailVi: 'Mềm mại, giàu ngữ điệu', defaultAccent: 'en-US' },
];

const STARTER_PACKS: ListeningLabPackage[] = [
  {
    id: 'starter-airport-b1',
    createdAt: 1700000000001,
    titleEn: 'Gate Change & Boarding Update',
    titleVi: 'Thông báo đổi cửa khởi hành tại sân bay',
    scenarioSummaryVi:
      'Thông báo thực tế tại nhà ga quốc tế về việc đổi cửa bay, kiểm tra hành lý xách tay và thời gian đóng cửa máy bay.',
    voiceStyleHint: 'Clear, calm international airport gate announcer',
    level: 'B1',
    context: 'airport_aviation',
    accent: 'en-US',
    voice: 'Kore',
    sentences: [
      {
        id: 'st-1',
        en: 'Good afternoon passengers, this is a final gate update for flight two fourteen to Singapore.',
        vi: 'Xin chào quý hành khách, đây là cập nhật cửa khởi hành cuối cùng cho chuyến bay 214 đi Singapore.',
        connectedSpeechNotes: [
          {
            phrase: 'this is a',
            spokenForm: '/ðɪ.sɪ.zə/ (nối âm s-i và s-a)',
            explanationVi: 'Ba từ ngắn đọc liền thành một nhịp, dễ nghe thành "thi-si-zơ".',
          },
          {
            phrase: 'gate update',
            spokenForm: '/ɡeɪ.tʌp.deɪt/ (nối phụ âm t sang nguyên âm u)',
            explanationVi: 'Âm /t/ cuối "gate" nối sang "update" rất mượt, tạo cảm giác đọc nhanh.',
          },
        ],
        trickyWords: [
          { word: 'passengers', ipa: '/ˈpæs.ən.dʒərz/', tipVi: 'Chú ý âm đuôi số nhiều /z/.' },
          { word: 'fourteen', ipa: '/ˌfɔːrˈtiːn/', tipVi: 'Trọng âm rơi vào âm tiết thứ hai, dễ nhầm với forty.' },
        ],
      },
      {
        id: 'st-2',
        en: 'Due to a brief weather delay, our departure has been moved from gate twelve to gate nineteen.',
        vi: 'Do chậm chuyến ngắn vì thời tiết, cửa khởi hành của chúng ta đã chuyển từ cửa 12 sang cửa 19.',
        connectedSpeechNotes: [
          {
            phrase: 'has been moved',
            spokenForm: '/həz.bɪn muːvd/ (dạng yếu has -> həz, been -> bɪn)',
            explanationVi: 'Trợ động từ "has been" bị giảm âm rất nhẹ trước động từ chính "moved".',
          },
        ],
        trickyWords: [
          { word: 'departure', ipa: '/dɪˈpɑːr.tʃər/', tipVi: 'Đừng quên chữ "r" trước "ture".' },
          { word: 'brief', ipa: '/briːf/', tipVi: 'Âm /iː/ ngắn gọn, dễ nghe nhầm thành "beef" nếu bỏ phụ âm r.' },
        ],
      },
      {
        id: 'st-3',
        en: 'Please have your boarding pass and passport ready before you reach the security checkpoint.',
        vi: 'Vui lòng chuẩn bị sẵn thẻ lên máy bay và hộ chiếu trước khi đến khu vực kiểm tra an ninh.',
        connectedSpeechNotes: [
          {
            phrase: 'pass and passport',
            spokenForm: '/pæs ən ˈpæs.pɔːrt/ ("and" giảm còn /ən/)',
            explanationVi: 'Từ nối "and" hầu như mất âm /d/ và chỉ nghe như tiếng "ần" nối giữa hai danh từ.',
          },
        ],
        trickyWords: [
          { word: 'boarding', ipa: '/ˈbɔːr.dɪŋ/', tipVi: 'Chú ý âm "oa" dài /ɔː/.' },
          { word: 'checkpoint', ipa: '/ˈtʃek.pɔɪnt/', tipVi: 'Từ ghép viết liền không có khoảng trắng.' },
        ],
      },
      {
        id: 'st-4',
        en: 'We will begin boarding priority groups in about ten minutes, so kindly stay close to the area.',
        vi: 'Chúng tôi sẽ bắt đầu mời nhóm ưu tiên lên máy bay trong khoảng mười phút nữa, vì vậy xin vui lòng ở gần khu vực này.',
        connectedSpeechNotes: [
          {
            phrase: 'in about',
            spokenForm: '/ɪ.nəˈbaʊt/ (nối âm n sang a)',
            explanationVi: 'Nghe liền mạch như một từ duy nhất "i-nơ-baut".',
          },
        ],
        trickyWords: [
          { word: 'priority', ipa: '/praɪˈɔːr.ə.ti/', tipVi: 'Bốn âm tiết, chú ý chữ "o" ở giữa.' },
          { word: 'kindly', ipa: '/ˈkaɪnd.li/', tipVi: 'Âm /d/ đọc rất nhẹ trước /l/.' },
        ],
      },
    ],
    comprehensionQuestions: [
      {
        id: 'st-q1',
        questionEn: 'Why was the departure gate changed?',
        options: [
          'Because of a brief weather delay',
          'Because the aircraft needed repairs',
          'Because passengers arrived late',
          'Because gate nineteen was closed',
        ],
        correctIndex: 0,
        explanationVi: 'Câu 2 nêu rõ: "Due to a brief weather delay, our departure has been moved...".',
      },
      {
        id: 'st-q2',
        questionEn: 'Which gate should passengers go to now?',
        options: ['Gate 12', 'Gate 14', 'Gate 19', 'Gate 24'],
        correctIndex: 2,
        explanationVi: 'Chuyến bay được chuyển từ cửa 12 sang cửa 19 ("from gate twelve to gate nineteen").',
      },
      {
        id: 'st-q3',
        questionEn: 'When will priority boarding start?',
        options: [
          'Immediately right now',
          'In about ten minutes',
          'In half an hour',
          'After the weather clears tomorrow',
        ],
        correctIndex: 1,
        explanationVi: 'Câu cuối thông báo: "We will begin boarding priority groups in about ten minutes".',
      },
    ],
  },
  {
    id: 'starter-casual-a2',
    createdAt: 1700000000000,
    titleEn: 'Weekend Coffee Catch-Up',
    titleVi: 'Hẹn cà phê cuối tuần (Nối âm tự nhiên)',
    scenarioSummaryVi:
      'Đoạn thoại ngắn đời thường với nhiều dạng rút gọn và nối âm phổ biến giúp tai quen nhịp tiếng Anh nói hàng ngày.',
    voiceStyleHint: 'Warm, friendly young American friend speaking naturally',
    level: 'A2',
    context: 'casual_linking',
    accent: 'en-US',
    voice: 'Puck',
    sentences: [
      {
        id: 'sc-1',
        en: 'Hey, I want to check out that new coffee shop near the central park this Saturday.',
        vi: 'Này, thứ Bảy này mình muốn ghé thử quán cà phê mới gần công viên trung tâm.',
        connectedSpeechNotes: [
          {
            phrase: 'want to / check out',
            spokenForm: '/ˈwɑːn.ə/ · /tʃe.kaʊt/',
            explanationVi: '"want to" thường lướt nhanh thành "wanna" và "check out" nối âm /k/ sang /aʊ/.',
          },
        ],
        trickyWords: [
          { word: 'central', ipa: '/ˈsen.trəl/', tipVi: 'Đuôi -al đọc giảm thành /əl/.' },
          { word: 'Saturday', ipa: '/ˈsæt.ər.deɪ/', tipVi: 'Giọng Mỹ đọc âm t giữa thành âm flap /d/ nhẹ.' },
        ],
      },
      {
        id: 'sc-2',
        en: 'My friend told me their iced espresso and fresh croissants are worth the short walk.',
        vi: 'Bạn mình bảo món espresso đá và bánh sừng bò mới nướng ở đó rất đáng để đi bộ một đoạn ngắn.',
        connectedSpeechNotes: [
          {
            phrase: 'told me',
            spokenForm: '/toʊl.mi/ (nuốt âm /d/ nhẹ trước /m/)',
            explanationVi: 'Âm /d/ ở cuối "told" thường bị chặn hơi nhẹ khi đứng ngay trước phụ âm /m/.',
          },
        ],
        trickyWords: [
          { word: 'croissants', ipa: '/kwɑːˈsɑːnts/', tipVi: 'Từ mượn tiếng Pháp, phát âm khác hẳn mặt chữ.' },
          { word: 'worth', ipa: '/wɜːrθ/', tipVi: 'Chú ý âm th vô thanh /θ/ ở cuối.' },
        ],
      },
      {
        id: 'sc-3',
        en: 'If you are free around ten in the morning, let us meet right outside the main entrance.',
        vi: 'Nếu bạn rảnh khoảng mười giờ sáng, tụi mình hẹn ngay bên ngoài cổng chính nhé.',
        connectedSpeechNotes: [
          {
            phrase: 'ten in the morning',
            spokenForm: '/te.nɪn.ðə ˈmɔːr.nɪŋ/',
            explanationVi: '"ten in" nối phụ âm /n/ sang /ɪ/ đọc liền rất mượt.',
          },
        ],
        trickyWords: [
          { word: 'entrance', ipa: '/ˈen.trəns/', tipVi: 'Danh từ "lối vào", đuôi -ance.' },
          { word: 'around', ipa: '/əˈraʊnd/', tipVi: 'Âm đầu /ə/ đọc rất nhẹ.' },
        ],
      },
    ],
    comprehensionQuestions: [
      {
        id: 'sc-q1',
        questionEn: 'Where is the new coffee shop located?',
        options: [
          'Inside the train station',
          'Near the central park',
          'Next to the university library',
          'Across from the airport',
        ],
        correctIndex: 1,
        explanationVi: 'Câu 1 nhắc rõ: "that new coffee shop near the central park".',
      },
      {
        id: 'sc-q2',
        questionEn: 'What time does the speaker suggest meeting?',
        options: ['Around 8 AM', 'Around 10 AM', 'Around 2 PM', 'Around 6 PM'],
        correctIndex: 1,
        explanationVi: 'Câu 3 đề nghị: "If you are free around ten in the morning".',
      },
    ],
  },
];

const HISTORY_PREFIX = 'pilot_listening_lab_v1_';

function loadLabHistory(uid: string | null): ListeningLabPackage[] {
  try {
    const raw = window.localStorage.getItem(`${HISTORY_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveLabHistory(uid: string | null, items: ListeningLabPackage[]): void {
  try {
    window.localStorage.setItem(`${HISTORY_PREFIX}${uid || 'guest'}`, JSON.stringify(items.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

function formatDateVi(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToAudioBlobUrl(buffer: ArrayBuffer, mimeType: string): string {
  const blob = new Blob([buffer], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function ListeningLabPage() {
  const { profile, firebaseUser, awardBonusGems, addToast, isAiFeatureEnabled } = useApp();
  const aiTtsEnabled = isAiFeatureEnabled('aiListeningTts');
  const uid = profile?.uid || firebaseUser?.uid || null;
  const defaultLevel: CEFROption = (profile?.currentLevel as CEFROption | undefined) || 'B1';

  // --- GENERATOR SETUP STATE ---
  const [level, setLevel] = useState<CEFROption>(defaultLevel);
  const [context, setContext] = useState<ListeningContextId>('casual_linking');
  const [accent, setAccent] = useState<SpeechAccent>('en-US');
  const [voice, setVoice] = useState<VoiceId>('Kore');
  const [customTopic, setCustomTopic] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  // --- HISTORY & ACTIVE LAB STATE ---
  const [history, setHistory] = useState<ListeningLabPackage[]>(() => loadLabHistory(uid));
  const [showHistory, setShowHistory] = useState(false);
  const [activePack, setActivePack] = useState<ListeningLabPackage | null>(null);
  const [labTab, setLabTab] = useState<LabTab>('dictation');

  // --- SENTENCE DICTATION STATE ---
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [typedMap, setTypedMap] = useState<Record<string, string>>({});
  const [resultsMap, setResultsMap] = useState<Record<string, DictationScoreResult>>({});
  const [hintMaskMap, setHintMaskMap] = useState<Record<string, boolean>>({});
  const [hintViMap, setHintViMap] = useState<Record<string, boolean>>({});
  const [revealAnswerMap, setRevealAnswerMap] = useState<Record<string, boolean>>({});
  const [replayCountMap, setReplayCountMap] = useState<Record<string, number>>({});

  // --- COMPREHENSION & FULL TRANSCRIPT STATE ---
  const [blindTranscript, setBlindTranscript] = useState(false);
  const [showTranscriptVi, setShowTranscriptVi] = useState(true);
  const [compAnswers, setCompAnswers] = useState<Record<string, number>>({});

  // --- AUDIO PLAYER STATE (Gemini Studio WAV + Browser TTS Fallback) ---
  const [audioEngine, setAudioEngine] = useState<AudioEngineMode>(() =>
    aiTtsEnabled ? 'studio_ai' : 'browser_tts'
  );
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [loopSentence, setLoopSentence] = useState(false);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [playingSentenceId, setPlayingSentenceId] = useState<string | null>(null);
  const [audioWarning, setAudioWarning] = useState('');

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const decodedAudioHandleRef = useRef<DecodedAudioPlaybackHandle | null>(null);
  const audioCacheRef = useRef<Map<string, { blobUrl: string; arrayBuffer: ArrayBuffer }>>(
    new Map()
  );
  const loopRef = useRef(false);
  const speedRef = useRef(1.0);
  const playAllQueueRef = useRef<boolean>(false);

  useEffect(() => {
    if (!aiTtsEnabled && audioEngine === 'studio_ai') {
      setAudioEngine('browser_tts');
    }
  }, [aiTtsEnabled, audioEngine]);

  useEffect(() => {
    loopRef.current = loopSentence;
  }, [loopSentence]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackSpeed;
    }
    if (decodedAudioHandleRef.current) {
      decodedAudioHandleRef.current.setPlaybackRate(playbackSpeed);
    }
  }, [playbackSpeed]);

  useEffect(() => {
    setHistory(loadLabHistory(uid));
  }, [uid]);

  const stopAllAudio = useCallback(() => {
    playAllQueueRef.current = false;
    if (decodedAudioHandleRef.current) {
      decodedAudioHandleRef.current.stop();
      decodedAudioHandleRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current = null;
    }
    stopSpeaking();
    setPlayingSentenceId(null);
    setLoadingAudioId(null);
  }, []);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      stopAllAudio();
      for (const entry of cache.values()) {
        URL.revokeObjectURL(entry.blobUrl);
      }
      cache.clear();
    };
  }, [stopAllAudio]);

  const openPack = useCallback(
    (pack: ListeningLabPackage) => {
      stopAllAudio();
      setActivePack(pack);
      setAccent(pack.accent);
      setVoice(pack.voice);
      setLabTab('dictation');
      setSentenceIdx(0);
      setTypedMap({});
      setResultsMap({});
      setHintMaskMap({});
      setHintViMap({});
      setRevealAnswerMap({});
      setReplayCountMap({});
      setCompAnswers({});
      setAudioWarning('');
      setShowHistory(false);
    },
    [stopAllAudio]
  );

  // --- PLAY SENTENCE VIA STUDIO AI WAV (WITH CACHING + GRACEFUL BROWSER FALLBACK) ---
  const playSentenceAudio = useCallback(
    async (
      sentence: ListeningSentence,
      options?: { chainIndex?: number; packOverride?: ListeningLabPackage }
    ) => {
      const pack = options?.packOverride || activePack;
      if (!pack) return;

      const isChain = typeof options?.chainIndex === 'number';
      if (!isChain && playingSentenceId === sentence.id) {
        stopAllAudio();
        return;
      }

      // Unlock iOS/Android Web Audio & HTML5 Audio synchronously inside the user tap
      // BEFORE any async fetch() delay so playback is never blocked by autoplay policy.
      unlockMobileAudio();

      if (decodedAudioHandleRef.current) {
        decodedAudioHandleRef.current.stop();
        decodedAudioHandleRef.current = null;
      }
      if (audioElRef.current) {
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
        audioElRef.current.pause();
        audioElRef.current = null;
      }
      stopSpeaking();
      playAllQueueRef.current = isChain;
      setAudioWarning('');

      setReplayCountMap((prev) => ({ ...prev, [sentence.id]: (prev[sentence.id] || 0) + 1 }));

      const handleFinish = () => {
        if (isChain && playAllQueueRef.current) {
          const nextIdx = (options?.chainIndex ?? 0) + 1;
          if (nextIdx < pack.sentences.length) {
            window.setTimeout(() => {
              if (playAllQueueRef.current) {
                void playSentenceAudio(pack.sentences[nextIdx], {
                  chainIndex: nextIdx,
                  packOverride: pack,
                });
              }
            }, 380);
            return;
          }
          playAllQueueRef.current = false;
          setPlayingSentenceId(null);
          return;
        }
        if (!isChain && loopRef.current) {
          window.setTimeout(() => {
            if (loopRef.current) {
              void playSentenceAudio(sentence, { packOverride: pack });
            }
          }, 550);
          return;
        }
        setPlayingSentenceId(null);
      };

      const playViaBrowserTts = () => {
        setLoadingAudioId(null);
        setPlayingSentenceId(sentence.id);
        speakEnglish(sentence.en, {
          accent,
          rate: speedRef.current,
          onEnd: handleFinish,
        });
      };

      if (audioEngine === 'browser_tts' || !aiTtsEnabled) {
        playViaBrowserTts();
        return;
      }

      const cacheKey = `${sentence.id}__${voice}__${accent}__${sentence.en}`;
      let cachedEntry = audioCacheRef.current.get(cacheKey);

      if (!cachedEntry) {
        setLoadingAudioId(sentence.id);
        try {
          const res = await fetch('/api/ai/listening-tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: sentence.en,
              accent,
              voice,
              style: pack.voiceStyleHint,
            }),
          });
          const raw = await res.text();
          let data: { audioBase64?: string; mimeType?: string; error?: string } | null = null;
          if (raw.trim()) {
            try {
              data = JSON.parse(raw);
            } catch {
              data = null;
            }
          }
          if (!res.ok || !data?.audioBase64) {
            throw new Error(data?.error || 'Không thể tải giọng AI Studio.');
          }
          const arrayBuffer = base64ToArrayBuffer(data.audioBase64);
          const blobUrl = arrayBufferToAudioBlobUrl(arrayBuffer, data.mimeType || 'audio/wav');
          cachedEntry = { blobUrl, arrayBuffer };
          audioCacheRef.current.set(cacheKey, cachedEntry);
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Giọng AI Studio tạm thời bận — đang phát bằng giọng trình duyệt.';
          setAudioWarning(`${msg} (Đã tự chuyển sang giọng trình duyệt để bạn không bị gián đoạn.)`);
          playViaBrowserTts();
          return;
        } finally {
          setLoadingAudioId(null);
        }
      }

      // 1st choice on mobile & desktop: play decoded PCM through the already-unlocked
      // shared AudioContext (immune to iOS Safari async HTML5 Audio autoplay block).
      setPlayingSentenceId(sentence.id);
      const decodedHandle = await playArrayBufferOnSharedContext(cachedEntry.arrayBuffer, {
        playbackRate: speedRef.current,
        onEnded: () => {
          decodedAudioHandleRef.current = null;
          handleFinish();
        },
      });
      if (decodedHandle) {
        decodedAudioHandleRef.current = decodedHandle;
        return;
      }

      // 2nd choice: primed reusable HTMLAudioElement (playsInline)
      try {
        const audio = getReusableHtmlAudio() ?? new Audio();
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.src = cachedEntry.blobUrl;
        audio.currentTime = 0;
        audio.playbackRate = speedRef.current;
        audioElRef.current = audio;
        audio.onended = () => {
          audioElRef.current = null;
          handleFinish();
        };
        audio.onerror = () => {
          audioElRef.current = null;
          playViaBrowserTts();
        };
        await audio.play();
      } catch {
        playViaBrowserTts();
      }
    },
    [activePack, playingSentenceId, stopAllAudio, audioEngine, aiTtsEnabled, accent, voice]
  );

  // --- GENERATE FRESH LISTENING LAB VIA /api/ai/listening-lab ---
  const handleGenerateLab = useCallback(async () => {
    if (generating) return;
    setGenerating(true);
    setGenerateError('');
    stopAllAudio();

    try {
      const res = await fetch('/api/ai/listening-lab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level,
          context,
          accent,
          customTopic: customTopic.trim(),
        }),
      });

      const raw = await res.text();
      let data: Record<string, unknown> | null = null;
      if (raw.trim()) {
        try {
          data = JSON.parse(raw);
        } catch {
          data = null;
        }
      }

      if (!res.ok || !data) {
        const fallback =
          res.status === 503 || res.status === 502 || res.status === 504
            ? 'Máy chủ AI đang bận hoặc khởi động lại. Vui lòng thử lại sau vài giây.'
            : 'Không thể tạo bài luyện nghe lúc này. Vui lòng thử lại.';
        throw new Error((typeof data?.error === 'string' && data.error) || fallback);
      }

      const newPack: ListeningLabPackage = {
        id: `lab-${Date.now()}`,
        createdAt: Date.now(),
        titleEn: String(data.titleEn || 'Natural English Dictation Clip'),
        titleVi: String(data.titleVi || 'Bài luyện nghe & chép chính tả tự nhiên'),
        scenarioSummaryVi: String(data.scenarioSummaryVi || ''),
        voiceStyleHint: String(data.voiceStyleHint || 'Natural, clear native English speaker'),
        level: (data.level as CEFROption) || level,
        context: (data.context as ListeningContextId) || context,
        accent: data.accent === 'en-GB' ? 'en-GB' : 'en-US',
        voice,
        sentences: (data.sentences as ListeningSentence[]) || [],
        comprehensionQuestions: (data.comprehensionQuestions as ListeningCompQuestion[]) || [],
      };

      const nextHistory = [newPack, ...history].slice(0, 12);
      setHistory(nextHistory);
      saveLabHistory(uid, nextHistory);
      openPack(newPack);
      playCorrectBeep();
      addToast('success', 'Đã tạo xong bài Luyện Nghe & Chép chính tả mới!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối đến máy chủ AI.';
      setGenerateError(msg);
      addToast('error', msg);
    } finally {
      setGenerating(false);
    }
  }, [generating, level, context, accent, voice, customTopic, history, uid, openPack, stopAllAudio, addToast]);

  const currentSentence: ListeningSentence | null = activePack
    ? activePack.sentences[sentenceIdx] || activePack.sentences[0] || null
    : null;

  const handleCheckCurrentSentence = useCallback(() => {
    if (!currentSentence) return;
    const typed = (typedMap[currentSentence.id] || '').trim();
    if (!typed) {
      addToast('info', 'Hãy nghe và gõ lại những gì bạn nghe được trước khi kiểm tra.');
      return;
    }
    const result = evaluateDictation(currentSentence.en, typed);
    setResultsMap((prev) => ({ ...prev, [currentSentence.id]: result }));
    if (result.accuracyPercent >= 80) {
      playCorrectBeep();
    }
  }, [currentSentence, typedMap, addToast]);

  // Aggregate overall dictation completion & Exp award
  const labStats = useMemo(() => {
    if (!activePack) {
      return { checkedCount: 0, total: 0, avgAccuracy: 0, allDone: false };
    }
    const total = activePack.sentences.length;
    const checked = activePack.sentences
      .map((s) => resultsMap[s.id])
      .filter((r): r is DictationScoreResult => Boolean(r));
    const checkedCount = checked.length;
    const avgAccuracy =
      checkedCount > 0
        ? Math.round(checked.reduce((sum, r) => sum + r.accuracyPercent, 0) / checkedCount)
        : 0;
    return {
      checkedCount,
      total,
      avgAccuracy,
      allDone: total > 0 && checkedCount === total,
    };
  }, [activePack, resultsMap]);

  useEffect(() => {
    if (!activePack || !labStats.allDone || activePack.rewardClaimed) return;
    const updated: ListeningLabPackage = {
      ...activePack,
      rewardClaimed: true,
      bestAccuracyPercent: Math.max(activePack.bestAccuracyPercent ?? 0, labStats.avgAccuracy),
    };
    setActivePack(updated);
    setHistory((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      const next = exists
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev].slice(0, 12);
      saveLabHistory(uid, next);
      return next;
    });
    playCorrectBeep();
    void awardBonusGems(0, 'Hoàn thành Lab Nghe & Chép chính tả AI', 15);
    addToast(
      'success',
      `Hoàn thành toàn bộ bài chép chính tả (${labStats.avgAccuracy}%)! Bạn nhận được +15 Exp.`
    );
  }, [activePack, labStats.allDone, labStats.avgAccuracy, uid, awardBonusGems, addToast]);

  const handleDictationKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleCheckCurrentSentence();
    } else if (e.altKey && e.key.toLowerCase() === 'r' && currentSentence) {
      e.preventDefault();
      void playSentenceAudio(currentSentence);
    }
  };

  const handleDeleteHistory = (id: string) => {
    const next = history.filter((item) => item.id !== id);
    setHistory(next);
    saveLabHistory(uid, next);
    if (activePack?.id === id) {
      stopAllAudio();
      setActivePack(null);
    }
  };

  const currentResult = currentSentence ? resultsMap[currentSentence.id] : undefined;
  const currentTyped = currentSentence ? typedMap[currentSentence.id] || '' : '';
  const showMaskHint = currentSentence ? Boolean(hintMaskMap[currentSentence.id]) : false;
  const showViHint = currentSentence ? Boolean(hintViMap[currentSentence.id]) : false;
  const showFullAnswer = currentSentence ? Boolean(revealAnswerMap[currentSentence.id]) : false;
  const currentReplays = currentSentence ? replayCountMap[currentSentence.id] || 0 : 0;

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#07111F] via-[#0D1F38] to-[#132B4D] cockpit-grid border border-slate-700/80 rounded-2xl p-6 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#FF8524]">
              <Headphones className="w-4 h-4" />
              <span>AI LISTENING &amp; DICTATION LAB · NATURAL STUDIO VOICE</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              AI Luyện Nghe &amp; Chép Chính Tả Tự Nhiên
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Luyện tai bắt tiếng Anh nói tự nhiên với giọng đọc AI Studio 24kHz, điều chỉnh tốc độ
              0.7x–1.15x, soi từng từ đúng/sót theo thời gian thực và giải mã nối âm, nuốt âm ngay
              sau mỗi câu.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300/90 pt-1 tabular-nums">
              <span>5 giọng AI Studio (US/UK)</span>
              <span aria-hidden="true">·</span>
              <span>Soi lỗi chính tả từng từ</span>
              <span aria-hidden="true">·</span>
              <span>{history.length} bài nghe đã lưu</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0">
            {activePack && (
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setActivePack(null);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-600/80 bg-slate-900/70 hover:bg-slate-800 text-xs sm:text-sm font-bold text-white transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Tạo bài nghe mới</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                showHistory
                  ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                  : 'border-slate-600/80 bg-slate-900/70 hover:bg-slate-800 text-slate-100'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Kho bài nghe ({history.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* History Drawer */}
      {showHistory && (
        <section className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Kho bài Nghe &amp; Chép chính tả đã tạo
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mở lại bất kỳ bài nghe nào để luyện chép lại hoặc kiểm tra phần đọc hiểu
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Đóng kho bài nghe"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {history.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Bạn chưa lưu bài nghe AI nào. Hãy tạo bài mới hoặc chọn bài khởi động nhanh bên dưới!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openPack(item)}
                        className="text-left text-sm font-bold text-slate-900 dark:text-white hover:text-[#FF6B00] line-clamp-1"
                      >
                        {item.titleEn}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHistory(item.id)}
                        title="Xóa bài nghe"
                        className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                      {item.titleVi}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{item.level}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.accent === 'en-GB' ? 'UK' : 'US'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.sentences.length} câu</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateVi(item.createdAt)}</span>
                      {item.bestAccuracyPercent !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            {item.bestAccuracyPercent}%
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPack(item)}
                    className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#FF6B00] text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    Mở luyện nghe
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* PHASE 1: LAB SETUP STUDIO */}
      {!activePack && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT (7 cols): Context & Voice Persona */}
            <div className="xl:col-span-7 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-5">
              <div className="space-y-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    1. Chọn bối cảnh nghe thực tế
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    AI biên soạn đoạn thoại 5 câu gắn liền với nối âm, giảm âm và từ dễ nghe nhầm
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CONTEXT_OPTIONS.map((ctx) => {
                    const active = context === ctx.id;
                    return (
                      <button
                        key={ctx.id}
                        type="button"
                        onClick={() => {
                          setContext(ctx.id);
                          if (ctx.id === 'esp_radio') setLevel('ESP');
                        }}
                        className={`text-left p-3.5 rounded-xl border transition-colors ${
                          active
                            ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div
                          className={`text-xs sm:text-sm font-bold ${
                            active
                              ? 'text-[#D94E00] dark:text-[#FF8524]'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {ctx.labelVi}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {ctx.subtitleVi}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    2. Chọn giọng đọc AI Studio (24kHz)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Mỗi giọng mang sắc thái, ngữ điệu và tốc độ tự nhiên khác nhau
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {VOICE_OPTIONS.map((v) => {
                    const active = voice === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setVoice(v.id);
                          setAccent(v.defaultAccent);
                        }}
                        className={`text-left p-2.5 rounded-xl border transition-colors ${
                          active
                            ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div
                          className={`text-xs font-bold truncate ${
                            active
                              ? 'text-[#D94E00] dark:text-[#FF8524]'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {v.nameVi}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {v.detailVi}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT (5 cols): Level, Accent, Topic & CTA */}
            <div className="xl:col-span-5 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-5">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  3. Thiết lập trình độ &amp; Khởi tạo Lab
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tùy chỉnh cấp độ CEFR, giọng vùng miền và chủ đề mong muốn
                </p>
              </div>

              {/* CEFR Level */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Cấp độ CEFR
                </div>
                <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {LEVEL_OPTIONS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevel(lvl)}
                      className={`py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                        level === lvl
                          ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs ring-1 ring-[#FF6B00]/35'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Accent */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Giọng vùng miền
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'en-US', label: 'Anh–Mỹ (US)', desc: 'Phổ biến trong giao tiếp & TOEIC' },
                      { id: 'en-GB', label: 'Anh–Anh (UK)', desc: 'Chuẩn học thuật & IELTS' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAccent(opt.id)}
                      className={`text-left p-3 rounded-xl border transition-colors ${
                        accent === opt.id
                          ? 'border-[#FF6B00] bg-[#FF6B00]/10 dark:bg-[#FF6B00]/15'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                      }`}
                    >
                      <div
                        className={`text-xs font-bold ${
                          accent === opt.id
                            ? 'text-[#D94E00] dark:text-[#FF8524]'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Topic */}
              <div className="space-y-1.5">
                <label
                  htmlFor="listening-custom-topic"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Chủ đề riêng (không bắt buộc)
                </label>
                <input
                  id="listening-custom-topic"
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  maxLength={160}
                  placeholder="Vd: Hỏi đường tàu điện ngầm, báo cáo tiến độ quý 3, thời tiết đường bay..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                />
              </div>

              {generateError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{generateError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateLab()}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] disabled:opacity-55 text-white text-sm font-extrabold transition-colors shadow-[0_0_20px_rgba(255,107,0,0.28)]"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>AI đang biên soạn bài nghe &amp; phân tích nối âm...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Tạo bài Nghe &amp; Chép chính tả AI ({level})</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Ready-to-Practice Starter Packs */}
          <section className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Hoặc mở ngay bài mẫu khởi động (không cần chờ tạo)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Trải nghiệm ngay giọng AI Studio và công cụ soi chính tả từng từ
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {STARTER_PACKS.map((pack) => (
                <div
                  key={pack.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                        CEFR {pack.level}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{pack.sentences.length} câu chép chính tả</span>
                      <span aria-hidden="true">·</span>
                      <span>{pack.comprehensionQuestions.length} câu đọc hiểu</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {pack.titleEn}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{pack.titleVi}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 pt-0.5">
                      {pack.scenarioSummaryVi}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPack(pack)}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#FF6B00] hover:text-[#FF6B00] text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    <span>Vào phòng Nghe &amp; Chép chính tả</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* PHASE 2: ACTIVE LISTENING & DICTATION WORKSPACE */}
      {activePack && currentSentence && (
        <section className="space-y-5">
          {/* Active Pack Header + Mode Tabs */}
          <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                    CEFR {activePack.level}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Giọng {voice} ({accent === 'en-GB' ? 'UK' : 'US'})</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Tiến độ: {labStats.checkedCount}/{labStats.total} câu
                  </span>
                  {labStats.checkedCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        Độ chính xác TB: {labStats.avgAccuracy}%
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {activePack.titleEn}
                </h3>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {activePack.titleVi}
                </p>
                {activePack.scenarioSummaryVi && (
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 pt-0.5">
                    {activePack.scenarioSummaryVi}
                  </p>
                )}
              </div>

              {/* Engine & Speed Controls */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div
                  role="group"
                  aria-label="Chọn nguồn giọng đọc"
                  className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <button
                    type="button"
                    disabled={!aiTtsEnabled}
                    title={
                      aiTtsEnabled
                        ? 'Sử dụng giọng đọc tự nhiên AI Studio (Gemini TTS)'
                        : 'Giọng AI Studio đang tạm tắt bởi Quản trị viên — đang dùng giọng trình duyệt miễn phí'
                    }
                    onClick={() => {
                      if (!aiTtsEnabled) return;
                      stopAllAudio();
                      setAudioEngine('studio_ai');
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                      audioEngine === 'studio_ai' && aiTtsEnabled
                        ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {aiTtsEnabled ? 'Giọng AI Studio' : 'AI Studio (Tạm tắt)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopAllAudio();
                      setAudioEngine('browser_tts');
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                      audioEngine === 'browser_tts'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Giọng trình duyệt
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Tốc độ phát âm thanh"
                  className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  {PLAYBACK_SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap tabular-nums ${
                        playbackSpeed === spd
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sub-Navigation Tabs */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Chế độ luyện nghe"
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={labTab === 'dictation'}
                  onClick={() => {
                    stopAllAudio();
                    setLabTab('dictation');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                    labTab === 'dictation'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Ear className="w-3.5 h-3.5" />
                  <span>
                    Chép chính tả từng câu ({labStats.checkedCount}/{labStats.total})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={labTab === 'comprehension'}
                  onClick={() => {
                    stopAllAudio();
                    setLabTab('comprehension');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    labTab === 'comprehension'
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    Toàn bài &amp; Đọc hiểu ({activePack.comprehensionQuestions.length})
                  </span>
                </button>
              </div>

              {labStats.allDone && (
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Hoàn thành bài chép · TB {labStats.avgAccuracy}% (+15 Exp)</span>
                </div>
              )}
            </div>
          </div>

          {audioWarning && (
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200">
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{audioWarning}</span>
              </span>
              <button
                type="button"
                onClick={() => setAudioWarning('')}
                className="text-[11px] font-bold underline shrink-0"
              >
                Ẩn
              </button>
            </div>
          )}

          {/* TAB 1: SENTENCE-BY-SENTENCE DICTATION STUDIO */}
          {labTab === 'dictation' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Main Dictation Deck (8 cols) */}
              <div className="xl:col-span-8 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-5">
                {/* Sentence Stepper */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activePack.sentences.map((s, idx) => {
                      const res = resultsMap[s.id];
                      const active = idx === sentenceIdx;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            stopAllAudio();
                            setSentenceIdx(idx);
                          }}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors tabular-nums ${
                            active
                              ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                              : res
                                ? res.accuracyPercent >= 80
                                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <span>Câu {idx + 1}</span>
                          {res && <span className="text-[10px]">({res.accuracyPercent}%)</span>}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    Đã nghe: {currentReplays} lần
                  </span>
                </div>

                {/* Audio Player Bar */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={loadingAudioId === currentSentence.id}
                      onClick={() => void playSentenceAudio(currentSentence)}
                      className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors shadow-xs whitespace-nowrap ${
                        playingSentenceId === currentSentence.id
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white'
                      }`}
                    >
                      {loadingAudioId === currentSentence.id ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang tạo giọng AI...</span>
                        </>
                      ) : playingSentenceId === currentSentence.id ? (
                        <>
                          <Pause className="w-4 h-4" />
                          <span>Dừng phát</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          <span>Nghe câu {sentenceIdx + 1}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setLoopSentence((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                        loopSentence
                          ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#D94E00] dark:text-[#FF8524]'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>{loopSentence ? 'Lặp câu: Bật' : 'Lặp câu'}</span>
                    </button>
                  </div>

                  {/* Progressive Hint Controls */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setHintMaskMap((prev) => ({
                          ...prev,
                          [currentSentence.id]: !prev[currentSentence.id],
                        }))
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        showMaskHint
                          ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Gợi ý chữ đầu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHintViMap((prev) => ({
                          ...prev,
                          [currentSentence.id]: !prev[currentSentence.id],
                        }))
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        showViHint
                          ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {showViHint ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>Gợi ý nghĩa Việt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealAnswerMap((prev) => ({
                          ...prev,
                          [currentSentence.id]: !prev[currentSentence.id],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <span>{showFullAnswer ? 'Ẩn đáp án' : 'Xem đáp án'}</span>
                    </button>
                  </div>
                </div>

                {/* Active Hints Box */}
                {(showMaskHint || showViHint || showFullAnswer) && (
                  <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2 text-xs">
                    {showMaskHint && (
                      <div>
                        <span className="font-bold text-amber-800 dark:text-amber-300">
                          Khung chữ cái đầu:{' '}
                        </span>
                        <span className="font-mono text-slate-800 dark:text-slate-100 tracking-wide">
                          {buildFirstLetterHint(currentSentence.en)}
                        </span>
                      </div>
                    )}
                    {showViHint && (
                      <div>
                        <span className="font-bold text-amber-800 dark:text-amber-300">
                          Ý nghĩa câu:{' '}
                        </span>
                        <span className="text-slate-700 dark:text-slate-200">
                          {currentSentence.vi}
                        </span>
                      </div>
                    )}
                    {showFullAnswer && (
                      <div>
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          Câu gốc:{' '}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {currentSentence.en}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Dictation Textarea */}
                <div className="space-y-2.5">
                  <label
                    htmlFor="dictation-textarea"
                    className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    <span>Gõ lại chính xác câu tiếng Anh bạn nghe được</span>
                    <span className="font-normal text-slate-400">
                      Phím tắt: Alt+R nghe lại · Ctrl+Enter kiểm tra
                    </span>
                  </label>
                  <textarea
                    id="dictation-textarea"
                    rows={3}
                    value={currentTyped}
                    onChange={(e) =>
                      setTypedMap((prev) => ({ ...prev, [currentSentence.id]: e.target.value }))
                    }
                    onKeyDown={handleDictationKeyDown}
                    placeholder="Nghe câu phía trên rồi chép chính tả vào đây (không bắt buộc dấu câu)..."
                    className="w-full resize-none px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCheckCurrentSentence}
                        disabled={!currentTyped.trim()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] disabled:opacity-45 text-white text-xs sm:text-sm font-bold transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Kiểm tra chính tả</span>
                      </button>
                      {(currentTyped || currentResult) && (
                        <button
                          type="button"
                          onClick={() => {
                            setTypedMap((prev) => ({ ...prev, [currentSentence.id]: '' }));
                            setResultsMap((prev) => {
                              const next = { ...prev };
                              delete next[currentSentence.id];
                              return next;
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Chép lại</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={sentenceIdx === 0}
                        onClick={() => {
                          stopAllAudio();
                          setSentenceIdx((i) => Math.max(0, i - 1));
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Câu trước</span>
                      </button>
                      <button
                        type="button"
                        disabled={sentenceIdx >= activePack.sentences.length - 1}
                        onClick={() => {
                          stopAllAudio();
                          setSentenceIdx((i) => Math.min(activePack.sentences.length - 1, i + 1));
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <span>Câu tiếp</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Word-Level Diff Board */}
                {currentResult && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`text-2xl font-extrabold tabular-nums ${
                            currentResult.accuracyPercent >= 85
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : currentResult.accuracyPercent >= 60
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {currentResult.accuracyPercent}%
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {currentResult.verdictVi}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                          Đúng {currentResult.correctWords}
                        </span>
                        {currentResult.nearWords > 0 && (
                          <span className="text-amber-600 dark:text-amber-400 font-bold">
                            · Gần đúng {currentResult.nearWords}
                          </span>
                        )}
                        {currentResult.missedWords > 0 && (
                          <span className="text-rose-600 dark:text-rose-400 font-bold">
                            · Sót {currentResult.missedWords}
                          </span>
                        )}
                        {currentResult.extraWords > 0 && (
                          <span className="font-semibold">· Dư {currentResult.extraWords}</span>
                        )}
                      </div>
                    </div>

                    {/* Visual Word Diff Tokens */}
                    <div className="flex flex-wrap items-center gap-1.5 leading-relaxed">
                      {currentResult.tokens.map((tok, tIdx) => {
                        if (tok.status === 'correct') {
                          return (
                            <span
                              key={`tok-${tIdx}`}
                              className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 text-sm font-semibold"
                            >
                              {tok.expected}
                            </span>
                          );
                        }
                        if (tok.status === 'near') {
                          return (
                            <span
                              key={`tok-${tIdx}`}
                              className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/50 text-amber-900 dark:text-amber-200 text-sm font-semibold"
                              title={`Bạn gõ "${tok.typed}" — đúng là "${tok.expected}"`}
                            >
                              <span className="line-through opacity-70 mr-1">{tok.typed}</span>
                              <span>{tok.expected}</span>
                            </span>
                          );
                        }
                        if (tok.status === 'missed') {
                          return (
                            <span
                              key={`tok-${tIdx}`}
                              className="px-2 py-0.5 rounded-md border border-dashed border-rose-400 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm font-bold"
                              title="Từ bị nghe sót"
                            >
                              {tok.expected}
                            </span>
                          );
                        }
                        return (
                          <span
                            key={`tok-${tIdx}`}
                            className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 line-through text-sm"
                            title="Từ gõ dư"
                          >
                            {tok.typed}
                          </span>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          Đáp án chuẩn:{' '}
                        </span>
                        {currentSentence.en}
                      </div>
                      <div className="italic text-slate-500 dark:text-slate-400">
                        {currentSentence.vi}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column (4 cols): Connected Speech & Tricky Words Decoder */}
              <div className="xl:col-span-4 bg-white dark:bg-slate-900 cockpit-radar-panel p-5 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Giải mã Nối âm &amp; Từ bẫy · Câu {sentenceIdx + 1}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {currentResult || showFullAnswer
                      ? 'Những chỗ người bản xứ đọc lướt hoặc dễ gây nghe nhầm trong câu này'
                      : 'Kiểm tra chính tả (hoặc mở đáp án) để xem phân tích chi tiết nối âm tránh lộ đáp án sớm'}
                  </p>
                </div>

                {!currentResult && !showFullAnswer ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-2.5">
                    <Sparkles className="w-6 h-6 text-[#FF6B00] mx-auto" />
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Hãy tập trung nghe câu {sentenceIdx + 1} bằng tai trước (thử tốc độ 0.85x nếu
                      nhanh), gõ lại rồi nhấn <strong>Kiểm tra chính tả</strong> để mở bảng giải mã
                      nối âm &amp; IPA!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Connected Speech Notes */}
                    {currentSentence.connectedSpeechNotes.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524]">
                          Nối âm · Nuốt âm · Dạng yếu
                        </div>
                        {currentSentence.connectedSpeechNotes.map((note, nIdx) => (
                          <div
                            key={`cs-${nIdx}`}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                &ldquo;{note.phrase}&rdquo;
                              </span>
                              <button
                                type="button"
                                onClick={() => speakEnglish(note.phrase, { accent, rate: 0.85 })}
                                title="Nghe riêng cụm nối âm"
                                className="p-1 rounded text-slate-400 hover:text-[#FF6B00]"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="text-[11px] font-mono font-semibold text-[#D94E00] dark:text-[#FF8524]">
                              {note.spokenForm}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {note.explanationVi}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Tricky Words */}
                    {currentSentence.trickyWords.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Từ dễ nghe nhầm / sai chính tả
                        </div>
                        {currentSentence.trickyWords.map((tw, wIdx) => (
                          <div
                            key={`tw-${wIdx}`}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-baseline gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                  {tw.word}
                                </span>
                                {tw.ipa && (
                                  <span className="text-[11px] font-mono text-slate-400">
                                    {tw.ipa}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => speakEnglish(tw.word, { accent, rate: 0.85 })}
                                title={`Nghe "${tw.word}"`}
                                className="p-1 rounded text-slate-400 hover:text-[#FF6B00]"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {tw.tipVi}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: FULL AUDIO TRANSCRIPT & LISTENING COMPREHENSION */}
          {labTab === 'comprehension' && (
            <div className="space-y-5">
              {/* Full Audio Clip Player & Transcript */}
              <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      Nghe trọn bộ đoạn thoại ({activePack.sentences.length} câu)
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Bật &ldquo;Nghe mù&rdquo; để ẩn lời tiếng Anh rồi trả lời câu hỏi đọc hiểu bên
                      dưới như thi thật
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (playingSentenceId) {
                          stopAllAudio();
                        } else if (activePack.sentences.length > 0) {
                          void playSentenceAudio(activePack.sentences[0], {
                            chainIndex: 0,
                            packOverride: activePack,
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                        playingSentenceId
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white'
                      }`}
                    >
                      {playingSentenceId ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Dừng phát</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Phát toàn bộ bài nghe</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlindTranscript((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                        blindTranscript
                          ? 'border-[#FF6B00] bg-[#FF6B00]/10 text-[#D94E00] dark:text-[#FF8524]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {blindTranscript ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      <span>{blindTranscript ? 'Hiện lời tiếng Anh' : 'Chế độ Nghe mù'}</span>
                    </button>
                    {!blindTranscript && (
                      <button
                        type="button"
                        onClick={() => setShowTranscriptVi((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <span>{showTranscriptVi ? 'Ẩn dịch Việt' : 'Hiện dịch Việt'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {blindTranscript ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-2">
                    <Headphones className="w-7 h-7 text-[#FF6B00] mx-auto" />
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Đang ở chế độ Nghe mù (Blind Listening)
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nhấn &ldquo;Phát toàn bộ bài nghe&rdquo; ở trên và trả lời các câu hỏi đọc
                      hiểu bên dưới trước khi mở lời thoại.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activePack.sentences.map((s, idx) => {
                      const isPlaying = playingSentenceId === s.id;
                      return (
                        <div
                          key={s.id}
                          className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors ${
                            isPlaying
                              ? 'border-[#FF6B00] bg-[#FF6B00]/8 dark:bg-[#FF6B00]/12'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35'
                          }`}
                        >
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                              Câu {idx + 1}
                            </div>
                            <p className="text-sm sm:text-[15px] font-medium text-slate-900 dark:text-white leading-relaxed">
                              {s.en}
                            </p>
                            {showTranscriptVi && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">{s.vi}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void playSentenceAudio(s)}
                            title={`Nghe câu ${idx + 1}`}
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-[#FF6B00] hover:border-[#FF6B00]/60 shrink-0"
                          >
                            {loadingAudioId === s.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#FF6B00]" />
                            ) : isPlaying ? (
                              <Pause className="w-4 h-4 text-rose-500" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Listening Comprehension Questions */}
              {activePack.comprehensionQuestions.length > 0 && (
                <div className="bg-white dark:bg-slate-900 cockpit-radar-panel p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        Câu hỏi Kiểm tra Nghe hiểu
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Kiểm tra khả năng nắm ý chính &amp; chi tiết sau khi nghe
                      </p>
                    </div>
                    {Object.keys(compAnswers).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCompAnswers({})}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Làm lại</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-4">
                    {activePack.comprehensionQuestions.map((q, idx) => {
                      const picked = compAnswers[q.id];
                      const answered = picked !== undefined;
                      const isRight = answered && picked === q.correctIndex;
                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35 p-4 space-y-3"
                        >
                          <div className="space-y-1">
                            <div className="text-xs font-mono font-bold text-slate-400 tabular-nums">
                              Câu {idx + 1} / {activePack.comprehensionQuestions.length}
                            </div>
                            <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                              {q.questionEn}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 gap-2">
                            {q.options.map((opt, oIdx) => {
                              const isThisPicked = picked === oIdx;
                              const isCorrectOpt = oIdx === q.correctIndex;
                              let cls =
                                'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-[#FF6B00]';
                              if (answered) {
                                if (isCorrectOpt) {
                                  cls =
                                    'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200';
                                } else if (isThisPicked && !isCorrectOpt) {
                                  cls =
                                    'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200';
                                } else {
                                  cls =
                                    'border-slate-200/70 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40 text-slate-400';
                                }
                              }
                              return (
                                <button
                                  key={`${q.id}-opt-${oIdx}`}
                                  type="button"
                                  disabled={answered}
                                  onClick={() => {
                                    setCompAnswers((prev) => ({ ...prev, [q.id]: oIdx }));
                                    if (oIdx === q.correctIndex) playCorrectBeep();
                                  }}
                                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors ${cls}`}
                                >
                                  <span>
                                    <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                                  </span>
                                  {answered && isCorrectOpt && (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                  )}
                                  {answered && isThisPicked && !isCorrectOpt && (
                                    <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {answered && q.explanationVi && (
                            <div
                              className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                                isRight
                                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                                  : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
                              }`}
                            >
                              <span className="font-bold">Giải thích: </span>
                              {q.explanationVi}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Completion Summary Banner */}
          {labStats.allDone && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/30 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-800 dark:text-emerald-300 tabular-nums">
                  <Award className="w-4 h-4" />
                  <span>
                    Hoàn thành Lab Nghe &amp; Chép chính tả · Độ chính xác TB {labStats.avgAccuracy}%
                    (+15 Exp)
                  </span>
                </div>
                <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
                  Tuyệt vời! Bạn có thể chuyển sang tab Toàn bài để luyện nghe mù hoặc tạo ngay bài
                  nghe AI mới ở cấp độ cao hơn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setActivePack(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Tạo bài nghe AI mới</span>
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
