import React, { useEffect, useRef, useState } from 'react';
import { Clock, Smile, X } from 'lucide-react';

interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: string[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'faces',
    label: 'Cảm xúc',
    icon: '😀',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣',
      '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘',
      '😋', '😜', '🤪', '😎', '🤩', '🥳', '😏', '😒',
      '😔', '😟', '😕', '🥺', '😢', '😭', '😤', '😠',
      '😡', '🤯', '😳', '🥵', '🥶', '😱', '🤔', '🤭',
      '🤫', '😴', '🤤', '🤒', '🤕', '😵', '🤐', '🫠',
    ],
  },
  {
    id: 'hearts',
    label: 'Tim & Cử chỉ',
    icon: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
      '🩷', '💖', '💘', '💝', '💕', '💞', '💓', '💗',
      '💔', '❤️‍🔥', '👍', '👎', '👏', '🙌', '🤝', '🙏',
      '✌️', '🤞', '🤟', '🤘', '👌', '🤙', '💪', '👋',
      '🫡', '🫶', '✋', '👊', '✊', '🤛', '🤜', '🫵',
    ],
  },
  {
    id: 'pilot',
    label: 'Phi công & Học tập',
    icon: '✈️',
    emojis: [
      '✈️', '🛫', '🛬', '🚀', '🚁', '🛸', '🧭', '🌍',
      '🏆', '🥇', '🥈', '🥉', '💎', '📚', '📖', '✏️',
      '📝', '💡', '🧠', '🎓', '⭐', '🌟', '✨', '🔥',
      '⚡', '💯', '✅', '🎯', '🎖️', '🏅', '🛡️', '👑',
    ],
  },
  {
    id: 'fun',
    label: 'Vui & Lễ hội',
    icon: '🎉',
    emojis: [
      '🎉', '🎊', '🎈', '🎁', '🎂', '💍', '💐', '🌹',
      '🌸', '🌻', '🍀', '🌈', '☀️', '🌙', '☕', '🧋',
      '🍕', '🍔', '🍰', '🍫', '🎵', '🎶', '🎮', '🎲',
      '🐶', '🐱', '🦊', '🐼', '🐯', '🦁', '🦜', '🦋',
    ],
  },
];

const RECENT_STORAGE_KEY = 'pilot_chat_recent_emojis_v1';
const MAX_RECENT_EMOJIS = 8;

function loadRecentEmojis(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_EMOJIS);
  } catch {
    return [];
  }
}

function saveRecentEmojis(list: string[]) {
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_RECENT_EMOJIS)));
  } catch {
    // Ignore storage quota / private-mode restrictions.
  }
}

export function insertEmojiAtCursor(
  textarea: HTMLTextAreaElement | null,
  currentValue: string,
  emoji: string,
  maxLength?: number,
): { nextValue: string; nextCursorPos: number } {
  const start = textarea ? (textarea.selectionStart ?? currentValue.length) : currentValue.length;
  const end = textarea ? (textarea.selectionEnd ?? start) : currentValue.length;

  const before = currentValue.slice(0, start);
  const after = currentValue.slice(end);
  const candidate = `${before}${emoji}${after}`;

  if (typeof maxLength === 'number' && candidate.length > maxLength) {
    return { nextValue: currentValue, nextCursorPos: start };
  }

  return {
    nextValue: candidate,
    nextCursorPos: start + emoji.length,
  };
}

const EMOJI_ONLY_PATTERN = /^[\p{Extended_Pictographic}\u200D\uFE0F\u{1F3FB}-\u{1F3FF}\s]+$/u;
const HAS_EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

export function isShortEmojiOnlyMessage(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 16) return false;
  if (!HAS_EMOJI_PATTERN.test(trimmed)) return false;
  if (!EMOJI_ONLY_PATTERN.test(trimmed)) return false;

  const withoutSpaces = trimmed.replace(/\s+/g, '');
  const matches = withoutSpaces.match(/\p{Extended_Pictographic}/gu);
  return Boolean(matches && matches.length >= 1 && matches.length <= 4);
}

interface ChatEmojiPickerProps {
  onSelect: (emoji: string) => void;
  disabled?: boolean;
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
  resetKey?: string | number;
}

export const ChatEmojiPicker: React.FC<ChatEmojiPickerProps> = ({
  onSelect,
  disabled = false,
  align = 'left',
  size = 'md',
  resetKey,
}) => {
  const [open, setOpen] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string>(EMOJI_CATEGORIES[0].id);
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpen(false);
  }, [resetKey]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const activeCategory =
    EMOJI_CATEGORIES.find((category) => category.id === activeCategoryId) ?? EMOJI_CATEGORIES[0];

  const handlePick = (emoji: string) => {
    onSelect(emoji);
    setRecentEmojis((prev) => {
      const next = [emoji, ...prev.filter((item) => item !== emoji)].slice(0, MAX_RECENT_EMOJIS);
      saveRecentEmojis(next);
      return next;
    });
  };

  const buttonClasses =
    size === 'sm'
      ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors'
      : 'flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border transition-colors';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Chọn biểu tượng cảm xúc"
        aria-expanded={open}
        title="Biểu tượng cảm xúc"
        className={`${buttonClasses} ${
          open
            ? 'border-sky-500/60 bg-sky-500/15 text-sky-600 dark:border-sky-400/60 dark:bg-sky-400/15 dark:text-sky-300'
            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white'
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <Smile className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Bảng biểu tượng cảm xúc"
          className={`absolute bottom-full mb-2 z-30 w-[min(308px,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Category tabs + close */}
          <div className="flex items-center justify-between gap-1 border-b border-slate-200 bg-slate-50/90 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-center gap-1">
              {EMOJI_CATEGORIES.map((category) => {
                const isActive = category.id === activeCategory.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setActiveCategoryId(category.id)}
                    title={category.label}
                    aria-label={category.label}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition-colors ${
                      isActive
                        ? 'bg-sky-500/15 ring-1 ring-sky-500/40 dark:bg-sky-400/20 dark:ring-sky-400/40'
                        : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {category.icon}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng bảng biểu tượng cảm xúc"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto px-2.5 py-2 space-y-2">
            {/* Recent emojis row */}
            {recentEmojis.length > 0 && (
              <div>
                <div className="mb-1 flex items-center gap-1 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  <Clock className="h-3 w-3" />
                  <span>Gần đây</span>
                </div>
                <div className="grid grid-cols-8 gap-0.5">
                  {recentEmojis.map((emoji) => (
                    <button
                      key={`recent-${emoji}`}
                      type="button"
                      onClick={() => handlePick(emoji)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-transform hover:scale-110 hover:bg-slate-100 active:scale-95 dark:hover:bg-slate-800"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Active category grid */}
            <div>
              <div className="mb-1 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {activeCategory.label}
              </div>
              <div className="grid grid-cols-8 gap-0.5">
                {activeCategory.emojis.map((emoji) => (
                  <button
                    key={`${activeCategory.id}-${emoji}`}
                    type="button"
                    onClick={() => handlePick(emoji)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-transform hover:scale-110 hover:bg-slate-100 active:scale-95 dark:hover:bg-slate-800"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
