import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Smile } from 'lucide-react';
import {
  CARO_EMOTIONS,
  CARO_EMOTION_BY_ID,
  CARO_QUICK_PHRASES,
} from '../services/caroService';
import type { CaroChatMessageDoc, CaroEmotionId } from '../types';

interface CaroChatPanelProps {
  messages: CaroChatMessageDoc[];
  myUid: string;
  challengerUid: string;
  opponentName: string;
  sending: boolean;
  emotionCooldown: boolean;
  onSendText: (text: string) => Promise<void>;
  onSendEmotion: (emotionId: CaroEmotionId) => Promise<void>;
}

function formatClock(ms: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const CaroChatPanel: React.FC<CaroChatPanelProps> = ({
  messages,
  myUid,
  challengerUid,
  opponentName,
  sending,
  emotionCooldown,
  onSendText,
  onSendEmotion,
}) => {
  const [draft, setDraft] = useState('');
  const [showQuickPhrases, setShowQuickPhrases] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setDraft('');
    await onSendText(trimmed);
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#081325] overflow-hidden h-[400px] lg:h-full lg:min-h-[480px] lg:max-h-[640px]">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E38] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle className="w-4 h-4 text-[#FF6B00] shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
              Trò chuyện trực tiếp
            </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              Cùng {opponentName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowQuickPhrases((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
            showQuickPhrases
              ? 'border-[#FF6B00] bg-[#FF6B00]/12 text-[#FF6B00]'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-400'
          }`}
        >
          <Smile className="w-3 h-3" />
          <span>Câu nhanh</span>
        </button>
      </div>

      {/* Emotion Reaction Bar (Vui, Buồn, Tức giận, Cười, Bất ngờ, Suy nghĩ, Khâm phục, Tuyệt vời) */}
      <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/75 dark:bg-[#0B1930] shrink-0">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5 px-0.5">
          Gửi cảm xúc nhanh
        </div>
        <div className="grid grid-cols-4 gap-1">
          {CARO_EMOTIONS.map((em) => (
            <button
              key={em.id}
              type="button"
              disabled={emotionCooldown}
              onClick={() => void onSendEmotion(em.id)}
              title={`${em.labelVi}: ${em.captionVi}`}
              className="flex flex-col items-center justify-center py-1 px-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/70 hover:bg-amber-50 dark:hover:bg-slate-800 hover:border-[#FF6B00]/60 active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait"
            >
              <span className="text-base sm:text-lg leading-none" role="img" aria-label={em.labelVi}>
                {em.emoji}
              </span>
              <span className="text-[9px] font-bold text-slate-600 dark:text-slate-300 mt-0.5 truncate w-full text-center">
                {em.labelVi}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Optional Quick Phrases Strip */}
      {showQuickPhrases && (
        <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-sky-50/70 dark:bg-sky-950/30 flex flex-wrap gap-1 shrink-0">
          {CARO_QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              disabled={sending}
              onClick={() => {
                setShowQuickPhrases(false);
                void onSendText(phrase);
              }}
              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 text-[11px] font-bold text-slate-700 dark:text-sky-200 hover:border-[#FF6B00] hover:text-[#FF6B00] transition-colors cursor-pointer disabled:opacity-50"
            >
              {phrase}
            </button>
          ))}
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6 space-y-1.5">
            <span className="text-2xl">💬</span>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Chưa có tin nhắn nào trong ván cờ này.
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Thả cảm xúc hoặc nhắn tin giao lưu trực tiếp cùng {opponentName}!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderUid === myUid;
            const isX = msg.senderUid === challengerUid;
            const emotion =
              msg.kind === 'emotion' && msg.emotionId
                ? CARO_EMOTION_BY_ID[msg.emotionId]
                : null;

            return (
              <div
                key={msg.messageId}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-0.5 px-1">
                  <span
                    className={`text-[10px] font-extrabold ${
                      isX
                        ? 'text-[#FF6B00]'
                        : 'text-sky-600 dark:text-sky-400'
                    }`}
                  >
                    {isMe ? 'Bạn' : msg.senderName}
                  </span>
                  <span className="text-[9px] text-slate-400 tabular-nums">
                    {formatClock(msg.createdAtMs)}
                  </span>
                </div>

                {emotion ? (
                  <div
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl border shadow-xs ${
                      isMe
                        ? 'bg-gradient-to-r from-[#FF6B00]/15 to-amber-500/15 border-[#FF6B00]/45 text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-slate-800 border-sky-300/60 dark:border-sky-700/70 text-slate-900 dark:text-white'
                    }`}
                  >
                    <span className="text-2xl leading-none">{emotion.emoji}</span>
                    <div className="leading-tight">
                      <div className="text-[11px] font-black">{emotion.labelVi}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-300">
                        {msg.text || emotion.captionVi}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`max-w-[88%] px-3 py-1.5 rounded-2xl text-xs leading-relaxed break-words shadow-xs ${
                      isMe
                        ? 'bg-[#FF6B00] text-white rounded-br-sm font-medium'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Message Input Composer */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E38] flex items-center gap-1.5 shrink-0"
      >
        <input
          type="text"
          value={draft}
          maxLength={240}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Nhắn tin cho đối thủ..."
          className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FF6B00] focus:ring-1 focus:ring-[#FF6B00]/40"
        />
        <button
          type="submit"
          disabled={sending || draft.trim().length === 0}
          aria-label="Gửi tin nhắn"
          className="p-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55800] text-white transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
};
