import { useEffect, useRef, useState } from 'react';
import { CHAT_MAX } from '../../multiplayer/presence';
import { sendChat, useChatStore } from '../../hooks/useChat';
import { useAuthStore } from '../../stores/auth';
import { useGameStore } from '../../stores/game';

const FRESH_MS = 12_000;

/**
 * 왼쪽 아래 채팅. Enter 로 열고 Enter 로 보내고 Esc 로 닫는다.
 * 닫혀 있을 때는 방금 온 메시지만 잠깐 보였다가 사라진다.
 */
export function ChatBox({ onBubble, extra }: { onBubble: (text: string) => void; /** 채팅 버튼 옆에 붙는 버튼 (동작 등) */ extra?: React.ReactNode }) {
  const msgs = useChatStore((s) => s.msgs);
  const me = useAuthStore((s) => s.uid);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [now, setNow] = useState(Date.now());
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    useGameStore.setState({ typing: open });
    if (open) input.current?.focus();
    return () => useGameStore.setState({ typing: false });
  }, [open]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [msgs.length, open]);

  const close = () => {
    setOpen(false);
    setText('');
    input.current?.blur();
  };

  const shown = open ? msgs : msgs.filter((m) => now - m.at < FRESH_MS).slice(-5);

  return (
    <div className="pointer-events-none flex w-[min(86vw,380px)] flex-col gap-1.5">
      {shown.length > 0 && (
        <div
          ref={list}
          className={`flex flex-col gap-0.5 ${open ? 'panel pointer-events-auto max-h-72 overflow-y-auto px-3.5 py-2.5' : ''}`}
        >
          {shown.map((m) => (
            <div
              key={m.id}
              className={`text-[13px] leading-snug break-all ${open ? '' : 'w-fit rounded-[3px] bg-[#21170fcc] px-2.5 py-1'} ${!open && now - m.at > FRESH_MS - 2000 ? 'opacity-40 transition-opacity duration-[2000ms]' : ''}`}
            >
              <span className={m.uid === me ? 'text-[#ffba78]' : 'text-muted'}>{m.name}</span>
              <span className="text-text"> {m.text}</span>
            </div>
          ))}
        </div>
      )}
      {open ? (
        <form
          className="pointer-events-auto"
          onSubmit={async (e) => {
            e.preventDefault();
            if (text.trim()) await sendChat(text, onBubble);
            close();
          }}
        >
          <input
            ref={input}
            value={text}
            maxLength={CHAT_MAX}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && close()}
            onBlur={() => !text && setOpen(false)}
            placeholder="메시지 (Enter 보내기 · Esc 닫기)"
            className="panel w-full px-3.5 py-2.5 text-sm text-text outline-none placeholder:text-dim"
          />
        </form>
      ) : (
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setOpen(true)}
            className="pointer-events-auto w-fit rounded-[3px] bg-[#21170f99] px-2.5 py-1 text-xs text-dim outline-none hover:text-muted"
          >
            Enter 채팅
          </button>
          {extra}
        </div>
      )}
    </div>
  );
}
