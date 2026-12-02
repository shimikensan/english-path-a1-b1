/**
 * Client-side avatar image validator, center-cropper, and compressor.
 * Produces compact square JPEG/WebP Data URLs (<= 45KB) suitable for Firestore storage.
 */

import { isPilotAvatarPresetUrl } from '../data/pilotAvatarCatalog';

export const AVATAR_MAX_RAW_FILE_BYTES = 5 * 1024 * 1024; // 5MB raw upload limit
export const AVATAR_MAX_DATA_URL_LENGTH = 75000;
const AVATAR_TARGET_DATA_URL_LENGTH = 45000;

const VALID_AVATAR_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value === '') return true;
  if (value.length < 30 || value.length > 80000) return false;
  return VALID_AVATAR_DATA_URL_REGEX.test(value);
}

export function sanitizeAvatarUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (isPilotAvatarPresetUrl(trimmed)) return trimmed;
  return isValidAvatarDataUrl(trimmed) ? trimmed : '';
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Không thể đọc tệp hình ảnh này. Vui lòng chọn ảnh PNG, JPG hoặc WebP hợp lệ.'));
    };
    img.src = objectUrl;
  });
}

function renderCroppedSquareCanvas(img: HTMLImageElement, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý hình ảnh.');
  }

  // Neutral white backdrop for transparent PNGs
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  const cropSide = Math.max(1, Math.min(srcWidth, srcHeight));
  const sx = Math.floor((srcWidth - cropSide) / 2);
  const sy = Math.floor((srcHeight - cropSide) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, size, size);
  return canvas;
}

function encodeCanvasToDataUrl(canvas: HTMLCanvasElement, quality: number): string {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp;base64,')) {
      return webp;
    }
  } catch {
    // Fallback to JPEG below
  }
  return canvas.toDataURL('image/jpeg', quality);
}

export async function processAvatarImageFile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP hoặc GIF).');
  }
  if (file.size > AVATAR_MAX_RAW_FILE_BYTES) {
    throw new Error('Ảnh quá lớn (tối đa 5MB). Vui lòng chọn ảnh có dung lượng nhỏ hơn.');
  }

  const img = await loadImageFromFile(file);
  const sizes = [160, 128, 96];
  const qualities = [0.84, 0.72, 0.58, 0.45];

  let bestCandidate = '';
  for (const size of sizes) {
    const canvas = renderCroppedSquareCanvas(img, size);
    for (const q of qualities) {
      const dataUrl = encodeCanvasToDataUrl(canvas, q);
      if (!isValidAvatarDataUrl(dataUrl)) continue;
      bestCandidate = dataUrl;
      if (dataUrl.length <= AVATAR_TARGET_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
  }

  if (bestCandidate && bestCandidate.length <= AVATAR_MAX_DATA_URL_LENGTH) {
    return bestCandidate;
  }

  throw new Error('Ảnh sau khi nén vẫn vượt quá giới hạn lưu trữ. Vui lòng chọn ảnh khác.');
}
