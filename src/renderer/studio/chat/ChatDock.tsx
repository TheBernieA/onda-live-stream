import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { ArrowDown, BadgeCheck, LogIn, MessagesSquare, Send } from 'lucide-react';
import {
  CHAT_MAX_LENGTH,
  type AccountPlatform,
  type ChatSendResult,
  type ChatMessage,
  type ChatStatus,
} from '../contract';
import { Button, IconButton } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { TextInput } from '../components/Field';
import { PlatformMark } from '../components/PlatformMark';
import { cn } from '../lib/cn';
import { PLATFORMS } from '../platforms/platforms';
import { useAccountsStore } from '../state/accounts';
import { useStudioStore } from '../state/studio';
import { useChatStore } from '../state/chat';
import { liveStatsProblem, useLiveStatsStore } from '../state/liveStats';
import { useUiStore } from '../state/ui';
import { canSend } from './chatFeed';

const STATUS: Record<ChatStatus, { label: string; tone: string }> = {
  connecting: { label: 'Connecting…', tone: 'bg-ink-3' },
  offline: { label: 'Waiting for a live broadcast', tone: 'bg-ink-3' },
  live: { label: 'Live chat', tone: 'bg-ok' },
  quota: { label: 'Daily API allowance used up', tone: 'bg-warn' },
  noPermission: { label: 'Not allowed: connect again and allow comments', tone: 'bg-warn' },
  error: { label: 'Can’t reach it; retrying', tone: 'bg-live' },
};

const ROLE_COLOR: Record<ChatMessage['role'], string> = {
  owner: 'text-accent',
  moderator: 'text-sky-400',
  member: 'text-ok',
  viewer: 'text-ink-2',
};

/** Chat from every connected account in one feed, with replies to all of them. */
export function ChatDock() {
  const follow = useChatStore((s) => s.follow);
  const accounts = useAccountsStore((s) => s.accounts);
  const refreshAccounts = useAccountsStore((s) => s.refresh);
  const openDestination = useUiStore((s) => s.openDestinationDialog);

  useEffect(() => follow(), [follow]);
  useEffect(() => {
    void refreshAccounts();
  }, [refreshAccounts]);

  const connected = Object.values(accounts).some((list) => list.length > 0);
  if (!connected) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title="Your chat shows up here"
        actions={
          <Button
            size="sm"
            variant="primary"
            icon={LogIn}
            onClick={() => openDestination({ platform: 'youtube' })}
          >
            Connect YouTube
          </Button>
        }
      >
        Connect a channel’s account and its live chat appears here while you stream: YouTube’s chat,
        and the comments on your Facebook Page’s live video. Twitch and Kick are next.
      </EmptyState>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <StatusStrip />
      <Feed />
      <Composer />
    </div>
  );
}

function StatusStrip() {
  const status = useChatStore((s) => s.status);
  const openDestination = useUiStore((s) => s.openDestinationDialog);
  const youtube = useLiveStatsStore((s) => s.stats.youtube);
  const otherChannel = youtube?.state === 'otherChannel';
  const entries = Object.entries(status) as [AccountPlatform, ChatStatus][];
  if (!entries.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {entries.map(([p, st]) => (
        <li
          key={p}
          className="flex items-center gap-1.5 rounded-full border border-line bg-white/[0.03] py-0.5 pr-2.5 pl-1 text-[11px] text-ink-2"
        >
          <PlatformMark platform={p} size={14} className="rounded-full" />
          <span className={cn('size-1.5 rounded-full', STATUS[st].tone)} />
          {STATUS[st].label}
        </li>
      ))}
      {otherChannel && (
        <li className="w-full rounded-md bg-warn/10 px-2 py-1.5 text-[11px] text-warn">
          {liveStatsProblem(youtube)}{' '}
          <button
            type="button"
            onClick={() => {
              const d = useStudioStore
                .getState()
                .destinations.find((x) => x.enabled && x.platform === 'youtube');
              openDestination(d ? { id: d.id } : { platform: 'youtube' });
            }}
            className="font-medium underline underline-offset-2"
          >
            Connect it
          </button>
        </li>
      )}
    </ul>
  );
}

function Feed() {
  const messages = useChatStore((s) => s.messages);
  const live = useChatStore((s) => Object.values(s.status).includes('live'));
  const list = useRef<HTMLDivElement>(null);
  /** Following the newest message; scrolling up to read stops that until back at the bottom. */
  const [pinned, setPinned] = useState(true);

  useLayoutEffect(() => {
    const el = list.current;
    if (el && pinned) el.scrollTop = el.scrollHeight;
  }, [messages, pinned]);

  const toBottom = (): void => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
    setPinned(true);
  };

  return (
    <div className="surface-raised relative min-h-0 flex-1 overflow-hidden rounded-xl">
      <div
        ref={list}
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
        }}
        className="h-full overflow-y-auto px-2.5 py-2 select-text"
      >
        {messages.length === 0 ? (
          <p className="grid h-full place-items-center px-4 text-center text-xs text-ink-3">
            {live
              ? 'No messages yet. Say hello to your viewers.'
              : 'Messages appear once your broadcast is live.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {messages.map((m) => (
              <MessageRow key={`${m.platform}:${m.id}`} m={m} />
            ))}
          </ul>
        )}
      </div>
      {!pinned && (
        <button
          type="button"
          onClick={toBottom}
          className="animate-pop absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-overlay px-2.5 py-1 text-[11px] font-medium shadow-(--shadow-float)"
        >
          <ArrowDown size={12} /> New messages
        </button>
      )}
    </div>
  );
}

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

function MessageRow({ m }: { m: ChatMessage }) {
  if (m.notice) {
    return (
      <li className="rounded-lg bg-ok/[0.07] px-2 py-1.5 text-[12px] text-ok">
        <span className="font-semibold">{m.author}</span> {m.text}
      </li>
    );
  }
  return (
    <li
      className={cn(
        'group flex gap-2 rounded-lg px-1.5 py-1 text-[12.5px] leading-snug',
        m.amount ? 'border border-warn/30 bg-warn/[0.08]' : 'hover:bg-white/[0.03]',
      )}
    >
      <PlatformMark platform={m.platform} size={15} className="mt-0.5 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 break-words">
        <span className={cn('font-semibold', ROLE_COLOR[m.role])}>{m.author}</span>
        {m.verified && (
          <BadgeCheck
            size={12}
            className="ml-0.5 inline align-[-1px] text-ink-2"
            aria-label="Verified"
          />
        )}
        {m.amount && (
          <span className="ml-1.5 rounded-md bg-warn/20 px-1 py-px text-[10.5px] font-semibold text-warn">
            {m.amount}
          </span>
        )}
        <span className="text-ink"> {m.text}</span>
      </div>
      <time
        dateTime={new Date(m.at).toISOString()}
        className="shrink-0 pt-0.5 font-mono text-[10px] text-ink-3 opacity-0 group-hover:opacity-100"
      >
        {time.format(m.at)}
      </time>
    </li>
  );
}

function Composer() {
  const status = useChatStore((s) => s.status);
  const ready = canSend(status);
  const live = (Object.keys(status) as AccountPlatform[]).filter((p) => status[p] === 'live');
  const send = useChatStore((s) => s.send);
  const notify = useUiStore((s) => s.notify);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e: SyntheticEvent): Promise<void> => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || !ready || sending) return;
    setSending(true);
    // A failed call (network gone) counts as nobody taking it; the box is usable again either way.
    const result = await send(clean)
      .catch((): ChatSendResult => ({}))
      .finally(() => setSending(false));
    const failed = (Object.keys(result) as AccountPlatform[]).filter((p) => !result[p]);
    if (failed.length === 0 && Object.keys(result).length > 0) setText('');
    else
      notify({
        tone: 'error',
        title: 'Message not sent',
        body: failed.length
          ? `${failed.map((p) => PLATFORMS[p].name).join(', ')} didn’t take it. Try again.`
          : 'No chat is live right now.',
      });
  };

  const names = live.map((p) => PLATFORMS[p].name).join(' and ');
  return (
    <form onSubmit={(e) => void submit(e)} className="flex items-center gap-2">
      <TextInput
        value={text}
        maxLength={CHAT_MAX_LENGTH}
        disabled={!ready}
        onChange={(e) => setText(e.target.value)}
        placeholder={ready ? `Send to ${names}…` : 'You can reply once a chat is live'}
        aria-label="Chat message"
        className="min-w-0 flex-1"
      />
      <IconButton
        icon={Send}
        label="Send"
        type="submit"
        disabled={!ready || sending || !text.trim()}
      />
    </form>
  );
}
