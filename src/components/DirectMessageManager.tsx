import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PILOT_RANKS } from '../data';
import {
  buildDirectConversationId,
  deleteDirectConversation,
  deleteDirectMessage,
  DIRECT_MESSAGE_MAX_CHARS,
  getConversationPeerUid,
  isConversationUnread,
  markDirectConversationRead,
  publishDirectMessageUnreadCount,
  sendDirectMessage,
  subscribeDirectMessages,
  subscribeDirectMessageUiEvents,
  subscribeMyDirectConversations,
} from '../services/directMessageService';
import type {
  DirectConversationDoc,
  DirectMessageDoc,
  DirectMessagePeer,
  LearnerCEFRLevel,
} from '../types';
import { sanitizeAvatarUrl } from '../utils/avatarImage';
import {
  ChatEmojiPicker,
  insertEmojiAtCursor,
  isShortEmojiOnlyMessage,
} from './ChatEmojiPicker';

const QUICK_STARTERS = [
  'Chào bạn! Cùng học tiếng Anh nhé!',
  'Bạn học giỏi quá, chia sẻ bí quyết với mình nhé!',
  'Hôm nay bạn đã hoàn thành bài học nào chưa?',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMessageTime(ms: number): string {
  if (!ms) return '';
  const date = new Date(ms);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}`;
}

function formatShortRelativeTime(ms: number): string {
  if (!ms) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} ngày`;
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function PeerAvatarCircle({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = sanitizeAvatarUrl(avatarUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  const dim = size === 'sm' ? 'w-9 h-9 text-xs' : 'w-10 h-10 text-xs';

  return (
    <div
      className={`${dim} rounded-full overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-[#FF6B00]/15 to-sky-500/15 text-[#D94E00] dark:text-[#FF8524] font-extrabold flex items-center justify-center`}
    >
      {safeUrl && !imgFailed ? (
        <img
          src={safeUrl}
          alt={name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
}

export function DirectMessageManager() {
  const { firebaseUser, profile, leaderboard, quotaExceeded, addToast } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [conversations, setConversations] = useState<DirectConversationDoc[]>([]);
  const [activePeer, setActivePeer] = useState<DirectMessagePeer | null>(null);
  const [messages, setMessages] = useState<DirectMessageDoc[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [confirmDeleteConversation, setConfirmDeleteConversation] = useState(false);
  const [deletingConversation, setDeletingConversation] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>('list');
  const [emojiResetTick, setEmojiResetTick] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const myUid = firebaseUser?.uid || profile?.uid || '';

  const leaderboardByUid = useMemo(() => {
    const map = new Map<string, { displayName: string; avatarUrl?: string; currentLevel: LearnerCEFRLevel }>();
    leaderboard.forEach((entry) => {
      map.set(entry.uid, {
        displayName: entry.displayName,
        avatarUrl: entry.avatarUrl,
        currentLevel: entry.currentLevel,
      });
    });
    return map;
  }, [leaderboard]);

  // Subscribe to all direct conversations for the signed-in verified user
  useEffect(() => {
    if (quotaExceeded || !firebaseUser?.emailVerified || !myUid) {
      setConversations([]);
      publishDirectMessageUnreadCount(0);
      return;
    }

    const unsub = subscribeMyDirectConversations(
      myUid,
      (list) => {
        setConversations(list);
      },
      (err) => {
        console.error('Direct conversation subscription error:', err);
      }
    );

    return () => {
      unsub();
    };
  }, [quotaExceeded, firebaseUser?.emailVerified, myUid]);

  // Publish live unread conversation count to Layout & LeaderboardPanel
  const unreadCount = useMemo(() => {
    if (!myUid) return 0;
    return conversations.filter((conv) => isConversationUnread(conv, myUid)).length;
  }, [conversations, myUid]);

  useEffect(() => {
    publishDirectMessageUnreadCount(unreadCount);
  }, [unreadCount]);

  // Listen to global open events
  useEffect(() => {
    return subscribeDirectMessageUiEvents((event) => {
      if (!myUid) {
        addToast('info', 'Vui lòng đăng nhập để nhắn tin với các học viên khác.');
        return;
      }
      if (event.type === 'open-peer') {
        if (event.peer.uid === myUid) {
          addToast('info', 'Bạn không thể tự nhắn tin cho chính mình.');
          return;
        }
        setActivePeer(event.peer);
        setMobilePane('chat');
        setIsOpen(true);
        setTimeout(() => textareaRef.current?.focus(), 80);
      } else {
        setMobilePane('list');
        setIsOpen(true);
      }
    });
  }, [myUid, addToast]);

  // Resolve active conversation ID & doc
  const activeConversationId = useMemo(() => {
    if (!myUid || !activePeer?.uid || myUid === activePeer.uid) return null;
    try {
      return buildDirectConversationId(myUid, activePeer.uid);
    } catch {
      return null;
    }
  }, [myUid, activePeer?.uid]);

  const activeConversation = useMemo(() => {
    if (!activeConversationId) return null;
    return conversations.find((c) => c.conversationId === activeConversationId) ?? null;
  }, [conversations, activeConversationId]);

  // Auto-select first conversation on desktop when opening inbox with no active peer
  useEffect(() => {
    if (!isOpen || activePeer || conversations.length === 0 || !myUid) return;
    const first = conversations[0];
    const peerUid = getConversationPeerUid(first, myUid);
    const live = leaderboardByUid.get(peerUid);
    setActivePeer({
      uid: peerUid,
      displayName: live?.displayName || first.participantNames[peerUid] || 'Phi công',
      avatarUrl: live?.avatarUrl ?? first.participantAvatars[peerUid] ?? '',
      currentLevel: live?.currentLevel || first.participantLevels[peerUid] || 'A1',
    });
  }, [isOpen, activePeer, conversations, myUid, leaderboardByUid]);

  // Subscribe to messages for the active conversation while modal is open
  useEffect(() => {
    if (!isOpen || !myUid || !activeConversationId) {
      setMessages([]);
      setMessagesLoading(false);
      return;
    }

    setMessages([]);
    setMessagesLoading(true);
    const unsub = subscribeDirectMessages(
      activeConversationId,
      myUid,
      (list) => {
        setMessages(list);
        setMessagesLoading(false);
      },
      (err) => {
        console.error('Direct messages subscription error:', err);
        setMessagesLoading(false);
      }
    );

    return () => {
      unsub();
    };
  }, [isOpen, myUid, activeConversationId]);

  // Mark active conversation read automatically whenever open & unread
  useEffect(() => {
    if (!isOpen || !myUid || !activeConversation) return;
    if (!isConversationUnread(activeConversation, myUid)) return;
    void markDirectConversationRead({
      conversation: activeConversation,
      uid: myUid,
      myName: profile?.fullName,
      myAvatarUrl: profile?.avatarUrl,
      myLevel: profile?.currentLevel,
    });
  }, [
    isOpen,
    myUid,
    activeConversation,
    profile?.fullName,
    profile?.avatarUrl,
    profile?.currentLevel,
  ]);

  // Auto-scroll to newest message
  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, messages.length, activeConversationId]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const resolvedActivePeer = useMemo<DirectMessagePeer | null>(() => {
    if (!activePeer) return null;
    const live = leaderboardByUid.get(activePeer.uid);
    const fromConvName = activeConversation?.participantNames?.[activePeer.uid];
    const fromConvAvatar = activeConversation?.participantAvatars?.[activePeer.uid];
    const fromConvLevel = activeConversation?.participantLevels?.[activePeer.uid];
    return {
      uid: activePeer.uid,
      displayName: live?.displayName || activePeer.displayName || fromConvName || 'Phi công',
      avatarUrl: live?.avatarUrl ?? activePeer.avatarUrl ?? fromConvAvatar ?? '',
      currentLevel: live?.currentLevel || activePeer.currentLevel || fromConvLevel || 'A1',
    };
  }, [activePeer, leaderboardByUid, activeConversation]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const peerUid = getConversationPeerUid(conv, myUid);
      const live = leaderboardByUid.get(peerUid);
      const name = (live?.displayName || conv.participantNames[peerUid] || '').toLowerCase();
      const preview = conv.lastMessageText.toLowerCase();
      return name.includes(q) || preview.includes(q);
    });
  }, [conversations, searchQuery, myUid, leaderboardByUid]);

  const handleSelectConversation = useCallback(
    (conv: DirectConversationDoc) => {
      if (!myUid) return;
      const peerUid = getConversationPeerUid(conv, myUid);
      const live = leaderboardByUid.get(peerUid);
      setActivePeer({
        uid: peerUid,
        displayName: live?.displayName || conv.participantNames[peerUid] || 'Phi công',
        avatarUrl: live?.avatarUrl ?? conv.participantAvatars[peerUid] ?? '',
        currentLevel: live?.currentLevel || conv.participantLevels[peerUid] || 'A1',
      });
      setConfirmDeleteMsgId(null);
      setConfirmDeleteConversation(false);
      setMobilePane('chat');
      setTimeout(() => textareaRef.current?.focus(), 60);
    },
    [myUid, leaderboardByUid]
  );

  const handleDeleteMessage = useCallback(
    async (msg: DirectMessageDoc) => {
      if (!myUid || !activeConversationId || deletingMsgId) return;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để xóa tin nhắn.');
        return;
      }
      setDeletingMsgId(msg.messageId);
      try {
        await deleteDirectMessage({
          conversationId: activeConversationId,
          messageId: msg.messageId,
          remainingMessages: messages,
        });
        setConfirmDeleteMsgId(null);
        addToast('success', 'Đã xóa tin nhắn.');
      } catch (err) {
        console.error('Delete direct message error:', err);
        const errText =
          err instanceof Error && !err.message.trim().startsWith('{')
            ? err.message
            : 'Không thể xóa tin nhắn lúc này. Vui lòng thử lại.';
        addToast('error', errText);
      } finally {
        setDeletingMsgId(null);
      }
    },
    [myUid, activeConversationId, deletingMsgId, messages, addToast]
  );

  const handleDeleteConversation = useCallback(async () => {
    if (!myUid || !activeConversationId || deletingConversation) return;
    if (!navigator.onLine) {
      addToast('info', 'Bạn cần kết nối mạng để xóa cuộc trò chuyện.');
      return;
    }
    setDeletingConversation(true);
    try {
      await deleteDirectConversation({
        conversationId: activeConversationId,
        currentUid: myUid,
      });
      setConfirmDeleteConversation(false);
      setConfirmDeleteMsgId(null);
      setActivePeer(null);
      setMessages([]);
      setMobilePane('list');
      addToast('success', 'Đã xóa cuộc trò chuyện.');
    } catch (err) {
      console.error('Delete direct conversation error:', err);
      const errText =
        err instanceof Error && !err.message.trim().startsWith('{')
          ? err.message
          : 'Không thể xóa cuộc trò chuyện lúc này. Vui lòng thử lại.';
      addToast('error', errText);
    } finally {
      setDeletingConversation(false);
    }
  }, [myUid, activeConversationId, deletingConversation, addToast]);

  const handleSend = useCallback(
    async (textOverride?: string) => {
      if (!myUid || !profile || !resolvedActivePeer || sending) return;
      const payloadText = (textOverride ?? draftText).trim();
      if (!payloadText) return;
      if (!navigator.onLine) {
        addToast('info', 'Bạn cần kết nối mạng để gửi tin nhắn.');
        return;
      }

      setSending(true);
      try {
        await sendDirectMessage({
          currentUser: {
            uid: myUid,
            displayName: profile.fullName || 'Phi công',
            avatarUrl: profile.avatarUrl,
            currentLevel: profile.currentLevel,
          },
          peer: resolvedActivePeer,
          text: payloadText,
        });
        if (!textOverride) {
          setDraftText('');
        }
        setEmojiResetTick((prev) => prev + 1);
        textareaRef.current?.focus();
      } catch (err) {
        console.error('Direct message send error:', err);
        const msg =
          err instanceof Error && !err.message.trim().startsWith('{')
            ? err.message
            : 'Không thể gửi tin nhắn lúc này. Vui lòng thử lại.';
        addToast('error', msg);
      } finally {
        setSending(false);
      }
    },
    [myUid, profile, resolvedActivePeer, sending, draftText, addToast]
  );

  const handleInsertEmoji = useCallback((emoji: string) => {
    setDraftText((prev) => {
      const { nextValue, nextCursorPos } = insertEmojiAtCursor(
        textareaRef.current,
        prev,
        emoji,
        DIRECT_MESSAGE_MAX_CHARS
      );
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCursorPos, nextCursorPos);
        }
      });
      return nextValue;
    });
  }, []);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  const handleKeyDownTextarea = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  if (!isOpen || !profile || typeof document === 'undefined') {
    return null;
  }

  const peerRankLabel = resolvedActivePeer?.currentLevel
    ? `${PILOT_RANKS[resolvedActivePeer.currentLevel]?.rankVi || 'Phi công'} · CEFR ${resolvedActivePeer.currentLevel}`
    : 'Học viên Phi công';

  const modalContent = (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/75 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="direct-message-hub-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setIsOpen(false);
        }
      }}
    >
      <div className="w-full max-w-4xl h-[min(82dvh,680px)] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/75 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="direct-message-hub-title"
                className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate"
              >
                Hộp thư Tin nhắn Phi công
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Trò chuyện trực tiếp 1-1 với bạn học từ Bảng xếp hạng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Đóng hộp thư tin nhắn"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Pane Responsive Body */}
        <div className="flex-1 min-h-0 flex">
          {/* Left Pane: Conversation List */}
          <aside
            className={`w-full md:w-72 lg:w-80 shrink-0 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/50 dark:bg-slate-950/40 ${
              mobilePane === 'chat' ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="p-3 border-b border-slate-200/80 dark:border-slate-800/80">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm cuộc trò chuyện..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredConversations.length === 0 ? (
                <div className="px-4 py-10 text-center space-y-2">
                  <MessageCircle className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {conversations.length === 0
                      ? 'Chưa có cuộc trò chuyện nào'
                      : 'Không tìm thấy cuộc trò chuyện phù hợp'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Nhấn nút <strong>Nhắn tin</strong> bên cạnh bất kỳ học viên nào trong Bảng xếp hạng để bắt đầu trò chuyện.
                  </p>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const peerUid = getConversationPeerUid(conv, myUid);
                  const live = leaderboardByUid.get(peerUid);
                  const peerName = live?.displayName || conv.participantNames[peerUid] || 'Phi công';
                  const peerAvatar = live?.avatarUrl ?? conv.participantAvatars[peerUid] ?? '';
                  const unread = isConversationUnread(conv, myUid);
                  const selected = activeConversationId === conv.conversationId;
                  const sentByMe = conv.lastMessageSenderUid === myUid;

                  return (
                    <button
                      key={conv.conversationId}
                      type="button"
                      onClick={() => handleSelectConversation(conv)}
                      className={`w-full px-3.5 py-3 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-sky-50 dark:bg-sky-950/50 border-l-2 border-l-sky-500'
                          : 'hover:bg-white dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <PeerAvatarCircle name={peerName} avatarUrl={peerAvatar} size="md" />
                        {unread && (
                          <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs truncate ${
                              unread
                                ? 'font-extrabold text-slate-900 dark:text-white'
                                : 'font-semibold text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {peerName}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                            {formatShortRelativeTime(conv.lastMessageAtMs)}
                          </span>
                        </div>
                        <p
                          className={`text-[11px] truncate mt-0.5 ${
                            unread
                              ? 'font-bold text-slate-800 dark:text-slate-100'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {sentByMe ? 'Bạn: ' : ''}
                          {conv.lastMessageText || 'Chưa có tin nhắn'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Pane: Active Chat Thread */}
          <div
            className={`flex-1 min-w-0 flex flex-col bg-white dark:bg-slate-900 ${
              mobilePane === 'list' ? 'hidden md:flex' : 'flex'
            }`}
          >
            {!resolvedActivePeer ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <MessageCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Chọn một cuộc trò chuyện
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Chọn bạn học ở danh sách bên trái hoặc bấm nút <strong>Nhắn tin</strong> trên Bảng xếp hạng để gửi lời chào.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Peer Header */}
                <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-900">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobilePane('list')}
                      aria-label="Quay lại danh sách hộp thư"
                      className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <PeerAvatarCircle
                      name={resolvedActivePeer.displayName}
                      avatarUrl={resolvedActivePeer.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {resolvedActivePeer.displayName}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {peerRankLabel}
                      </p>
                    </div>
                  </div>

                  {(activeConversation || messages.length > 0) && (
                    <div className="shrink-0 flex items-center gap-1.5">
                      {confirmDeleteConversation ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingConversation}
                            onClick={() => void handleDeleteConversation()}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {deletingConversation ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>Xóa toàn bộ</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingConversation}
                            onClick={() => setConfirmDeleteConversation(false)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteMsgId(null);
                            setConfirmDeleteConversation(true);
                          }}
                          title="Xóa toàn bộ cuộc trò chuyện này"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Xóa hội thoại</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/40 dark:bg-slate-950/30">
                  {messagesLoading ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
                      <span>Đang tải tin nhắn...</span>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 space-y-4">
                      <PeerAvatarCircle
                        name={resolvedActivePeer.displayName}
                        avatarUrl={resolvedActivePeer.avatarUrl}
                        size="md"
                      />
                      <div className="space-y-1 max-w-sm">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          Bắt đầu trò chuyện với {resolvedActivePeer.displayName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Gửi lời chào hoặc trao đổi kinh nghiệm học tiếng Anh cùng nhau.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 max-w-md">
                        {QUICK_STARTERS.map((starter) => (
                          <button
                            key={starter}
                            type="button"
                            disabled={sending}
                            onClick={() => void handleSend(starter)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 dark:border-sky-800/80 bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>{starter}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {messages.map((msg) => {
                        const isMine = msg.senderUid === myUid;
                        const isConfirming = confirmDeleteMsgId === msg.messageId;
                        const isDeleting = deletingMsgId === msg.messageId;

                        const deleteActionControl = (
                          <div className="shrink-0 flex items-center gap-1 self-center">
                            {isConfirming ? (
                              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-lg px-1.5 py-1 shadow-xs">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleDeleteMessage(msg)}
                                  className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {isDeleting ? 'Đang xóa...' : 'Xóa'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteMsgId(null)}
                                  className="px-1.5 py-0.5 rounded text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteConversation(false);
                                  setConfirmDeleteMsgId(msg.messageId);
                                }}
                                aria-label="Xóa tin nhắn"
                                title="Xóa tin nhắn"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );

                        return (
                          <div
                            key={msg.messageId}
                            className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                          >
                            {!isMine && (
                              <PeerAvatarCircle
                                name={resolvedActivePeer.displayName}
                                avatarUrl={resolvedActivePeer.avatarUrl}
                                size="sm"
                              />
                            )}
                            {isMine && deleteActionControl}
                            <div
                              className={`max-w-[74%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap shadow-xs ${
                                isMine
                                  ? 'bg-[#FF6B00] text-white rounded-br-sm'
                                  : 'bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                              }`}
                            >
                              <p
                                className={
                                  isShortEmojiOnlyMessage(msg.text)
                                    ? 'text-2xl leading-snug tracking-wide'
                                    : undefined
                                }
                              >
                                {msg.text}
                              </p>
                              <div
                                className={`text-[10px] mt-1 tabular-nums ${
                                  isMine
                                    ? 'text-white/80 text-right'
                                    : 'text-slate-400 dark:text-slate-400 text-left'
                                }`}
                              >
                                {formatMessageTime(msg.createdAtMs)}
                              </div>
                            </div>
                            {!isMine && deleteActionControl}
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </>
                  )}
                </div>

                {/* Message Composer */}
                <form
                  onSubmit={handleFormSubmit}
                  className="shrink-0 p-3 sm:p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                >
                  <div className="flex items-end gap-2">
                    <ChatEmojiPicker
                      onSelect={handleInsertEmoji}
                      disabled={sending}
                      resetKey={`${activeConversationId ?? ''}-${emojiResetTick}`}
                    />
                    <div className="flex-1 relative">
                      <textarea
                        ref={textareaRef}
                        rows={1}
                        maxLength={DIRECT_MESSAGE_MAX_CHARS}
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        onKeyDown={handleKeyDownTextarea}
                        placeholder={`Nhắn tin tới ${resolvedActivePeer.displayName}... (Enter để gửi)`}
                        className="w-full resize-none px-3.5 py-2.5 pr-14 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00] max-h-28"
                      />
                      <span className="absolute right-3 bottom-2 text-[10px] text-slate-400 dark:text-slate-500 tabular-nums pointer-events-none">
                        {draftText.length}/{DIRECT_MESSAGE_MAX_CHARS}
                      </span>
                    </div>
                    <button
                      type="submit"
                      disabled={sending || !draftText.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">Gửi</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
