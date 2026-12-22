import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI } from '@google/genai';

const ALLOWED_PRONUNCIATION_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/x-aac',
  'audio/x-m4a',
  'audio/m4a',
  'audio/x-mp4',
  'audio/mp4a-latm',
  'audio/3gpp',
  'audio/flac',
  'video/mp4',
]);

const MAX_PRONUNCIATION_AUDIO_BASE64 = 4_500_000;

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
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

function normalizeAudioMime(rawInput: string): string {
  const rawMime = rawInput.split(';')[0].trim().toLowerCase() || 'audio/mp4';
  if (
    rawMime === 'audio/x-m4a' ||
    rawMime === 'audio/m4a' ||
    rawMime === 'audio/x-mp4' ||
    rawMime === 'audio/mp4a-latm' ||
    rawMime === 'video/mp4'
  ) {
    return 'audio/mp4';
  }
  if (rawMime === 'audio/x-aac') return 'audio/aac';
  if (rawMime === 'audio/mp3') return 'audio/mpeg';
  return rawMime;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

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
    sendJson(res, 500, {
      error:
        'Máy chủ chưa có biến môi trường GEMINI_API_KEY. Hãy thêm GEMINI_API_KEY trong phần Environment Variables rồi deploy lại.',
    });
    return;
  }

  try {
    const body = await readJsonBody(req);
    if (typeof body?.audioBase64 !== 'string' || typeof body?.mimeType !== 'string') {
      sendJson(res, 400, { error: 'Thiếu dữ liệu âm thanh cần chấm điểm.' });
      return;
    }

    const rawMime = body.mimeType.split(';')[0].trim().toLowerCase() || 'audio/mp4';
    if (!ALLOWED_PRONUNCIATION_AUDIO_MIMES.has(rawMime)) {
      sendJson(res, 400, {
        error: `Định dạng âm thanh chưa hỗ trợ (${rawMime || 'unknown'}).`,
      });
      return;
    }
    const normalizedMime = normalizeAudioMime(body.mimeType);

    let cleaned = body.audioBase64.trim();
    const prefixIdx = cleaned.indexOf('base64,');
    if (prefixIdx !== -1 && prefixIdx < 64) {
      cleaned = cleaned.slice(prefixIdx + 'base64,'.length);
    }
    cleaned = cleaned.replace(/\s+/g, '');

    if (cleaned.length < 120) {
      sendJson(res, 400, { error: 'Đoạn ghi âm quá ngắn hoặc không có tiếng.' });
      return;
    }
    if (cleaned.length > MAX_PRONUNCIATION_AUDIO_BASE64) {
      sendJson(res, 413, { error: 'Đoạn ghi âm quá dài. Vui lòng đọc ngắn gọn hơn.' });
      return;
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(cleaned)) {
      sendJson(res, 400, { error: 'Dữ liệu âm thanh không hợp lệ.' });
      return;
    }

    const accentLabel = body.accent === 'en-GB' ? 'British English' : 'American English';
    const audioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 18000,
      },
    });

    const interaction = await withTimeout(
      audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleaned,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text: `Transcribe the spoken ${accentLabel} word or short sentence verbatim as plain English text only. Do not include commentary, labels, or quotes. If only silence or background noise is present, return an empty string.`,
          },
        ],
        store: false,
      }),
      20000
    );

    const transcript = (interaction.output_text ?? '')
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    sendJson(res, 200, { transcript });
  } catch (error) {
    console.error('Vercel /api/ai/transcribe-pronunciation error:', error);
    const raw = error instanceof Error ? error.message : String(error ?? '');
    if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('AI_TIMEOUT')) {
      sendJson(res, 503, {
        error: 'Hệ thống nhận diện giọng nói đang bận. Vui lòng thử đọc lại sau vài giây.',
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
      error: 'Không thể kết nối tới dịch vụ nhận diện giọng nói lúc này. Vui lòng thử lại sau giây lát.',
    });
  }
}
