import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from '../firebase';
import type {
  AppRoute,
  SystemAnnouncementDisplayMode,
  SystemAnnouncementDoc,
  SystemAnnouncementPriority,
} from '../types';
import { toTimestampMillis, truncate } from '../utils/helpers';

function sanitizeDocId(input: string, maxLength = 80): string {
  return (input ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength);
}

export const SYSTEM_ANNOUNCEMENTS_COLLECTION = 'system_announcements';

export const ALLOWED_ANNOUNCEMENT_ROUTES: ReadonlyArray<{
  route: '' | AppRoute;
  label: string;
}> = [
  { route: '', label: 'Không gắn nút điều hướng' },
  { route: 'ielts', label: 'Luyện thi Tiếng Anh IELTS' },
  { route: 'toeic', label: 'Luyện thi Tiếng Anh TOEIC' },
  { route: 'roadmap', label: 'Đường bay CEFR A1–C1' },
  { route: 'specialized', label: 'Tiếng Anh Chuyên ngành (ESP)' },
  { route: 'mountain-climb', label: 'Leo Núi Tiếng Anh 3D' },
  { route: 'sunflower-farm', label: 'Nông trại Hướng dương 3D' },
  { route: 'english-club', label: 'Câu lạc bộ Tiếng Anh 3D' },
  { route: 'pilot-hangar', label: 'Hangar Phi công 3D & Kho Ngọc' },
  { route: 'reading', label: 'Bài viết cuộc sống · Thẻ lật' },
  { route: 'stories', label: 'Học tiếng Anh qua truyện' },
  { route: 'games', label: 'Game học từ vựng' },
  { route: 'leaderboard', label: 'Bảng xếp hạng học viên' },
  { route: 'ai-tutor', label: 'Nhắn tin tiếng Anh với AI' },
  { route: 'feedback', label: 'Góp ý & Cải thiện phần mềm' },
];

const ALLOWED_ROUTE_SET = new Set<string>(ALLOWED_ANNOUNCEMENT_ROUTES.map((item) => item.route));

function sanitizeRoute(raw: string | undefined): string {
  const cleaned = truncate((raw || '').trim(), 40);
  return ALLOWED_ROUTE_SET.has(cleaned) ? cleaned : '';
}

function normalizeAnnouncementDoc(
  docId: string,
  raw: Record<string, unknown>
): SystemAnnouncementDoc {
  const priorityRaw = raw.priority;
  const priority: SystemAnnouncementPriority =
    priorityRaw === 'important' || priorityRaw === 'event' ? priorityRaw : 'info';

  const displayModeRaw = raw.displayMode;
  const displayMode: SystemAnnouncementDisplayMode =
    displayModeRaw === 'once' ? 'once' : 'every_login';

  const createdAtMs =
    typeof raw.createdAtMs === 'number' && Number.isFinite(raw.createdAtMs) && raw.createdAtMs > 0
      ? raw.createdAtMs
      : toTimestampMillis(raw.createdAt as never) || Date.now();

  const updatedAtMs =
    typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs) && raw.updatedAtMs > 0
      ? raw.updatedAtMs
      : toTimestampMillis(raw.updatedAt as never) || createdAtMs;

  return {
    announcementId: sanitizeDocId(String(raw.announcementId || docId), 80) || docId,
    title: truncate(String(raw.title || ''), 240),
    content: truncate(String(raw.content || ''), 5000),
    priority,
    displayMode,
    isActive: raw.isActive !== false,
    targetRoute: sanitizeRoute(typeof raw.targetRoute === 'string' ? raw.targetRoute : ''),
    ctaLabel: truncate(typeof raw.ctaLabel === 'string' ? raw.ctaLabel : '', 60),
    createdByUid: truncate(String(raw.createdByUid || ''), 128),
    createdByName: truncate(String(raw.createdByName || 'Quản trị viên'), 100),
    createdAtMs,
    updatedAtMs: Math.max(createdAtMs, updatedAtMs),
    createdAt: raw.createdAt as SystemAnnouncementDoc['createdAt'],
    updatedAt: raw.updatedAt as SystemAnnouncementDoc['updatedAt'],
  };
}

/**
 * Subscribe in real time to active system broadcast announcements for verified learners.
 * Filters strictly by isActive == true to match Firestore security rules and sorts in JS
 * so no composite Firestore index is required.
 */
export function subscribeActiveSystemAnnouncements(
  onChange: (items: SystemAnnouncementDoc[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, SYSTEM_ANNOUNCEMENTS_COLLECTION),
    where('isActive', '==', true),
    limit(15)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((snap) =>
          normalizeAnnouncementDoc(snap.id, snap.data() as Record<string, unknown>)
        )
        .filter((item) => item.isActive && item.title.trim().length > 0 && item.content.trim().length > 0)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onChange(items);
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        onError?.(error);
        return;
      }
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, SYSTEM_ANNOUNCEMENTS_COLLECTION);
    }
  );
}

/**
 * Fetch all system announcements (active + paused) for the Admin Console.
 */
export async function adminListSystemAnnouncements(): Promise<SystemAnnouncementDoc[]> {
  try {
    const q = query(collection(db, SYSTEM_ANNOUNCEMENTS_COLLECTION), limit(50));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((snap) =>
        normalizeAnnouncementDoc(snap.id, snap.data() as Record<string, unknown>)
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, SYSTEM_ANNOUNCEMENTS_COLLECTION);
  }
}

export interface CreateSystemAnnouncementInput {
  title: string;
  content: string;
  priority: SystemAnnouncementPriority;
  displayMode: SystemAnnouncementDisplayMode;
  isActive: boolean;
  targetRoute: string;
  ctaLabel: string;
  adminUid: string;
  adminName: string;
}

export async function adminCreateSystemAnnouncement(
  input: CreateSystemAnnouncementInput
): Promise<SystemAnnouncementDoc> {
  const cleanTitle = truncate(input.title.trim(), 240);
  const cleanContent = truncate(input.content.trim(), 5000);
  if (!cleanTitle || !cleanContent) {
    throw new Error('Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.');
  }

  const randomSuffix = Math.random().toString(36).slice(2, 7);
  const announcementId =
    sanitizeDocId(`ann_${Date.now().toString(36)}_${randomSuffix}`, 80) ||
    `ann_${Date.now().toString(36)}`;
  const nowMs = Date.now();
  const targetRoute = sanitizeRoute(input.targetRoute);
  const ctaLabel = targetRoute
    ? truncate((input.ctaLabel || 'Khám phá ngay').trim() || 'Khám phá ngay', 60)
    : '';
  const rawUid = (auth.currentUser?.uid || input.adminUid || '').trim();
  const createdByUid = sanitizeDocId(rawUid, 128);
  const createdByName = truncate((input.adminName || 'Quản trị viên').trim() || 'Quản trị viên', 100);

  const payload = {
    announcementId,
    title: cleanTitle,
    content: cleanContent,
    priority: input.priority,
    displayMode: input.displayMode,
    isActive: Boolean(input.isActive),
    targetRoute,
    ctaLabel,
    createdByUid,
    createdByName,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, SYSTEM_ANNOUNCEMENTS_COLLECTION, announcementId), payload);
  } catch (error) {
    if (isFirestoreQuotaError(error)) throw error;
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${SYSTEM_ANNOUNCEMENTS_COLLECTION}/${announcementId}`
    );
  }

  return {
    ...payload,
    createdAt: new Date(nowMs),
    updatedAt: new Date(nowMs),
  };
}

export interface UpdateSystemAnnouncementInput {
  announcementId: string;
  title: string;
  content: string;
  priority: SystemAnnouncementPriority;
  displayMode: SystemAnnouncementDisplayMode;
  isActive: boolean;
  targetRoute: string;
  ctaLabel: string;
}

export async function adminUpdateSystemAnnouncement(
  input: UpdateSystemAnnouncementInput
): Promise<void> {
  const announcementId = sanitizeDocId(input.announcementId, 80);
  const cleanTitle = truncate(input.title.trim(), 240);
  const cleanContent = truncate(input.content.trim(), 5000);
  if (!announcementId || !cleanTitle || !cleanContent) {
    throw new Error('Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.');
  }

  const targetRoute = sanitizeRoute(input.targetRoute);
  const ctaLabel = targetRoute
    ? truncate((input.ctaLabel || 'Khám phá ngay').trim() || 'Khám phá ngay', 60)
    : '';
  const updatedAtMs = Date.now();

  try {
    await updateDoc(doc(db, SYSTEM_ANNOUNCEMENTS_COLLECTION, announcementId), {
      title: cleanTitle,
      content: cleanContent,
      priority: input.priority,
      displayMode: input.displayMode,
      isActive: Boolean(input.isActive),
      targetRoute,
      ctaLabel,
      updatedAtMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) throw error;
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${SYSTEM_ANNOUNCEMENTS_COLLECTION}/${announcementId}`
    );
  }
}

export async function adminToggleSystemAnnouncementActive(
  announcementId: string,
  isActive: boolean
): Promise<void> {
  const cleanId = sanitizeDocId(announcementId, 80);
  if (!cleanId) return;
  try {
    await updateDoc(doc(db, SYSTEM_ANNOUNCEMENTS_COLLECTION, cleanId), {
      isActive: Boolean(isActive),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isFirestoreQuotaError(error)) throw error;
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${SYSTEM_ANNOUNCEMENTS_COLLECTION}/${cleanId}`
    );
  }
}

export async function adminDeleteSystemAnnouncement(announcementId: string): Promise<void> {
  const cleanId = sanitizeDocId(announcementId, 80);
  if (!cleanId) return;
  try {
    await deleteDoc(doc(db, SYSTEM_ANNOUNCEMENTS_COLLECTION, cleanId));
  } catch (error) {
    if (isFirestoreQuotaError(error)) throw error;
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${SYSTEM_ANNOUNCEMENTS_COLLECTION}/${cleanId}`
    );
  }
}
