import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI } from '@google/genai';

const ALLOWED_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'ESP']);
const ALLOWED_VISUAL_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_VISUAL_BASE64_LENGTH = 5_500_000;
const BASE64_PATTERN = /^[A-Za-z0-9+/=]+$/;

const VISUAL_FOCUS_MAP: Record<string, { labelEn: string; guidanceEn: string }> = {
  general: {
    labelEn: 'Everyday Life & Real-World Observation',
    guidanceEn:
      'Extract practical, high-utility vocabulary for objects, people, clothing, actions, and environment visible in the scene.',
  },
  toeic_speaking: {
    labelEn: 'TOEIC Speaking Part 2 (Describe a Picture Q3–Q4)',
    guidanceEn:
      'Focus on crisp present-continuous action verbs, foreground/background spatial markers, clothing, expressions, and workplace/travel nouns ideal for TOEIC Speaking Q3–Q4.',
  },
  ielts_cue: {
    labelEn: 'IELTS Speaking Descriptive Vocabulary',
    guidanceEn:
      'Emphasize vivid descriptive adjectives, atmospheric nouns, natural collocations, and precise spatial expressions suited for IELTS Band 7.0+.',
  },
  esp_workplace: {
    labelEn: 'Professional & Operational Environment (ESP)',
    guidanceEn:
      'Highlight technical, operational, safety, equipment, or workplace communication vocabulary genuinely visible in the scene.',
  },
};

function getLevelGuidance(level: string): string {
  switch (level) {
    case 'A1':
      return 'CEFR A1 (Beginner): Use very short, clear sentences, high-frequency everyday words, and slow, encouraging pacing.';
    case 'A2':
      return 'CEFR A2 (Elementary): Use simple connected sentences, practical daily expressions, and gently introduce useful linking phrases.';
    case 'B1':
      return 'CEFR B1 (Intermediate): Use natural everyday English with moderate idioms, clear explanations, and follow-up opinion questions.';
    case 'B2':
      return 'CEFR B2 (Upper-Intermediate): Use fluent, nuanced vocabulary, phrasal verbs, and ask the learner to elaborate or justify views.';
    case 'C1':
      return 'CEFR C1 (Advanced): Use sophisticated, idiomatic, precise English and challenge the learner with subtle phrasing and abstract ideas.';
    case 'ESP':
      return 'Specialized Professional English (ESP): Use authentic operational and technical terminology while remaining clear, supportive, and concise.';
    default:
      return 'CEFR B1 (Intermediate): Use natural, clear English appropriate for an active learner.';
  }
}

function validateVisualImagePayload(
  rawBase64: unknown,
  rawMime: unknown
): { ok: true; data: string; mimeType: string } | { ok: false; error: string } {
  if (typeof rawBase64 !== 'string' || typeof rawMime !== 'string') {
    return { ok: false, error: 'Vui lòng chọn hoặc chụp một hình ảnh hợp lệ.' };
  }
  const mimeType = rawMime.trim().toLowerCase();
  if (!ALLOWED_VISUAL_MIMES.has(mimeType)) {
    return {
      ok: false,
      error: 'Định dạng ảnh chưa hỗ trợ. Hãy dùng ảnh JPG, PNG hoặc WebP.',
    };
  }
  let cleaned = rawBase64.trim();
  const dataPrefixIdx = cleaned.indexOf('base64,');
  if (dataPrefixIdx !== -1 && dataPrefixIdx < 64) {
    cleaned = cleaned.slice(dataPrefixIdx + 'base64,'.length);
  }
  cleaned = cleaned.replace(/\s+/g, '');
  if (cleaned.length < 100) {
    return { ok: false, error: 'Dữ liệu hình ảnh không hợp lệ hoặc bị trống.' };
  }
  if (cleaned.length > MAX_VISUAL_BASE64_LENGTH) {
    return {
      ok: false,
      error: 'Ảnh quá lớn sau khi nén. Vui lòng chọn ảnh có dung lượng nhỏ hơn.',
    };
  }
  if (!BASE64_PATTERN.test(cleaned)) {
    return { ok: false, error: 'Dữ liệu mã hóa hình ảnh không đúng định dạng.' };
  }
  return { ok: true, data: cleaned, mimeType };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`AI_TIMEOUT_${timeoutMs}`));
    }, timeoutMs);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function parseJsonResponseText(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unfenced) as Record<string, unknown>;
}

const VISUAL_SNAP_SCHEMA = {
  type: 'object',
  properties: {
    sceneTitleEn: { type: 'string' },
    sceneTitleVi: { type: 'string' },
    sceneSummaryEn: { type: 'string' },
    sceneSummaryVi: { type: 'string' },
    detectedObjects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          word: { type: 'string' },
          ipa: { type: 'string' },
          partOfSpeech: { type: 'string' },
          meaningVi: { type: 'string' },
          collocationEn: { type: 'string' },
          exampleEn: { type: 'string' },
          spatialHintVi: { type: 'string' },
        },
        required: [
          'word',
          'ipa',
          'partOfSpeech',
          'meaningVi',
          'collocationEn',
          'exampleEn',
          'spatialHintVi',
        ],
      },
    },
    spatialPhrases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          phraseEn: { type: 'string' },
          meaningVi: { type: 'string' },
          usageExampleEn: { type: 'string' },
        },
        required: ['phraseEn', 'meaningVi', 'usageExampleEn'],
      },
    },
    practicePrompts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionEn: { type: 'string' },
          hintVi: { type: 'string' },
        },
        required: ['questionEn', 'hintVi'],
      },
    },
  },
  required: [
    'sceneTitleEn',
    'sceneTitleVi',
    'sceneSummaryEn',
    'sceneSummaryVi',
    'detectedObjects',
    'spatialPhrases',
    'practicePrompts',
  ],
};

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Phương thức không được hỗ trợ. Hãy sử dụng POST.' });
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) {
    sendJson(res, 503, {
      error:
        'Chưa cấu hình GEMINI_API_KEY trên máy chủ để phân tích hình ảnh AI. Hãy thêm biến môi trường GEMINI_API_KEY rồi thử lại.',
    });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const imgCheck = validateVisualImagePayload(body?.imageBase64, body?.mimeType);
    if (!imgCheck.ok) {
      sendJson(res, 400, { error: imgCheck.error });
      return;
    }

    const level =
      typeof body?.level === 'string' && ALLOWED_LEVELS.has(body.level) ? body.level : 'B1';
    const focusMode =
      typeof body?.focusMode === 'string' && VISUAL_FOCUS_MAP[body.focusMode]
        ? body.focusMode
        : 'general';
    const focusMeta = VISUAL_FOCUS_MAP[focusMode];

    const systemInstruction = [
      'You are Captain Pilot AI, an expert multimodal English tutor helping Vietnamese learners learn practical English directly from real-world photographs.',
      getLevelGuidance(level),
      `Focus mode: ${focusMeta.labelEn}. ${focusMeta.guidanceEn}`,
      'Inspect the attached photo carefully. ONLY include objects, actions, people, signs, and details that are genuinely visible in the photograph—never hallucinate unseen items.',
      'Provide accurate IPA transcriptions (e.g., /ˈsuːt.keɪs/), natural Vietnamese meanings, clear spatial hints in Vietnamese (where to look in the photo), useful English collocations, and natural example sentences grounded directly in this photo.',
      'Return ONLY valid JSON matching the exact schema.',
    ].join('\n');

    const promptText = [
      `Analyze this photograph for a Vietnamese English learner at level ${level} (${focusMeta.labelEn}).`,
      'Return:',
      '1. sceneTitleEn & sceneTitleVi: concise descriptive titles.',
      '2. sceneSummaryEn & sceneSummaryVi: a natural 3-to-4-sentence English description of what is happening in the photo, plus its faithful Vietnamese translation.',
      '3. detectedObjects: 8 distinct visible items, people, or actions in the photo (word, ipa, partOfSpeech, meaningVi, collocationEn, exampleEn, spatialHintVi).',
      '4. spatialPhrases: 4 high-value spatial or action phrases tailored to describing this exact photo (phraseEn, meaningVi, usageExampleEn).',
      '5. practicePrompts: 3 guided speaking questions about this exact photo (questionEn, hintVi).',
    ].join('\n');

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 15000,
      },
    });

    const runModel = async (
      modelName: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite',
      timeoutMs: number
    ): Promise<Record<string, unknown>> => {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: modelName,
          input: [
            { type: 'image', mime_type: imgCheck.mimeType, data: imgCheck.data },
            { type: 'text', text: promptText },
          ],
          system_instruction: systemInstruction,
          store: false,
          ...(modelName === 'gemini-4-hydrogen'
            ? { generation_config: { thinking_level: 'low' as const } }
            : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: VISUAL_SNAP_SCHEMA,
          },
        }),
        timeoutMs
      );
      const rawText = interaction.output_text?.trim() || '';
      if (!rawText) {
        throw new Error('AI_EMPTY_VISUAL_RESPONSE');
      }
      return parseJsonResponseText(rawText);
    };

    let parsed: Record<string, unknown>;
    try {
      parsed = await runModel('gemini-4-hydrogen', 10000);
    } catch (primaryErr) {
      console.warn('Vercel /api/ai/visual-snap primary failed/slow, trying fallback:', primaryErr);
      parsed = await runModel('gemini-3.5-flash-lite', 15000);
    }

    const rawObjects: unknown[] = Array.isArray(parsed.detectedObjects)
      ? parsed.detectedObjects
      : [];
    const detectedObjects = rawObjects
      .filter((o): o is Record<string, unknown> => Boolean(o) && typeof o === 'object')
      .map((o, idx) => ({
        id: typeof o.id === 'string' && o.id.trim() ? o.id.trim() : `obj-${idx + 1}`,
        word: typeof o.word === 'string' ? o.word.trim() : '',
        ipa: typeof o.ipa === 'string' ? o.ipa.trim() : '',
        partOfSpeech: typeof o.partOfSpeech === 'string' ? o.partOfSpeech.trim() : 'noun',
        meaningVi: typeof o.meaningVi === 'string' ? o.meaningVi.trim() : '',
        collocationEn: typeof o.collocationEn === 'string' ? o.collocationEn.trim() : '',
        exampleEn: typeof o.exampleEn === 'string' ? o.exampleEn.trim() : '',
        spatialHintVi: typeof o.spatialHintVi === 'string' ? o.spatialHintVi.trim() : '',
      }))
      .filter((o) => o.word.length > 0 && o.meaningVi.length > 0)
      .slice(0, 10);

    if (detectedObjects.length === 0) {
      sendJson(res, 502, {
        error: 'AI chưa nhận diện được từ vựng từ ảnh này. Vui lòng thử ảnh khác rõ nét hơn.',
      });
      return;
    }

    const rawSpatial: unknown[] = Array.isArray(parsed.spatialPhrases)
      ? parsed.spatialPhrases
      : [];
    const spatialPhrases = rawSpatial
      .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object')
      .map((s) => ({
        phraseEn: typeof s.phraseEn === 'string' ? s.phraseEn.trim() : '',
        meaningVi: typeof s.meaningVi === 'string' ? s.meaningVi.trim() : '',
        usageExampleEn: typeof s.usageExampleEn === 'string' ? s.usageExampleEn.trim() : '',
      }))
      .filter((s) => s.phraseEn.length > 0)
      .slice(0, 6);

    const rawPrompts: unknown[] = Array.isArray(parsed.practicePrompts)
      ? parsed.practicePrompts
      : [];
    const practicePrompts = rawPrompts
      .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
      .map((p) => ({
        questionEn: typeof p.questionEn === 'string' ? p.questionEn.trim() : '',
        hintVi: typeof p.hintVi === 'string' ? p.hintVi.trim() : '',
      }))
      .filter((p) => p.questionEn.length > 0)
      .slice(0, 4);

    sendJson(res, 200, {
      sceneTitleEn:
        typeof parsed.sceneTitleEn === 'string' && parsed.sceneTitleEn.trim()
          ? parsed.sceneTitleEn.trim()
          : 'Real-World Scene Analysis',
      sceneTitleVi:
        typeof parsed.sceneTitleVi === 'string' && parsed.sceneTitleVi.trim()
          ? parsed.sceneTitleVi.trim()
          : 'Phân tích khung cảnh thực tế',
      sceneSummaryEn:
        typeof parsed.sceneSummaryEn === 'string' ? parsed.sceneSummaryEn.trim() : '',
      sceneSummaryVi:
        typeof parsed.sceneSummaryVi === 'string' ? parsed.sceneSummaryVi.trim() : '',
      level,
      focusMode,
      detectedObjects,
      spatialPhrases,
      practicePrompts,
    });
  } catch (error) {
    console.error('Vercel /api/ai/visual-snap error:', error);
    const raw = error instanceof Error ? error.message : String(error ?? '');
    if (
      raw.includes('503') ||
      raw.includes('UNAVAILABLE') ||
      raw.includes('high demand') ||
      raw.includes('AI_TIMEOUT')
    ) {
      sendJson(res, 503, {
        error: 'Hệ thống AI đang tạm thời quá tải. Vui lòng thử phân tích lại sau vài giây.',
      });
      return;
    }
    if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
      sendJson(res, 429, {
        error: 'Bạn gửi yêu cầu hơi nhanh. Hãy đợi vài giây rồi thử lại nhé.',
      });
      return;
    }
    sendJson(res, 500, {
      error: 'Không thể kết nối tới trợ lý AI phân tích hình ảnh lúc này. Vui lòng thử lại.',
    });
  }
}
