import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { isTodaysTitle, liveEmbedUrl, loadYouTubeApi, nextChannel, videoInfo, type YouTubePlayer } from '../lib/youtube';
import { Icon } from './icons';
import { IconChip } from './ui';

// The Spices Board's official live streams of the e-auctions (YouTube channels listed on the
// Spices Board website under "Live auction channels"), played in YouTube's own player.
// The app never reads or re-publishes figures from the video; prices elsewhere in the app
// still come only from published results.

export const LIVE_CHANNELS = [
  { key: 'live.bodi', id: 'UCLJykfXYCJ-DAvAeYOzU0iw', url: 'https://www.youtube.com/c/SpicesBoardIndiaMarketingBodieauction/streams' },
  { key: 'live.puttady', id: 'UCwYYic9IzgOVRb_lfMo1-7g', url: 'https://www.youtube.com/@sbeauctionputtady/streams' },
] as const;

/** Give up waiting for YouTube to report on the stream after this long, and just show the player. */
const REPORT_TIMEOUT_MS = 15_000;
/** How often to ask the player whether the stream has resolved. */
const POLL_MS = 500;

type Status = 'loading' | 'live' | 'offline';

const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD

interface PlayerProps {
  channelId: string;
  label: string;
  onLive: (title: string) => void;
  onOffline: () => void;
}

/** One channel's live stream. Reports whether something is playing, and its title. */
function LivePlayer({ channelId, label, onLive, onOffline }: Readonly<PlayerProps>) {
  const frame = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ onLive, onOffline });
  callbacks.current = { onLive, onOffline };
  // Load YouTube's API before the video, so the player is attached in time to hear an
  // early "not available" error. If the API can't load, play the video without it.
  const [api, setApi] = useState<'pending' | 'ready' | 'failed'>(() => (window.YT?.Player ? 'ready' : 'pending'));

  useEffect(() => {
    if (api !== 'pending') return;
    loadYouTubeApi()
      .then(() => setApi('ready'))
      .catch(() => setApi('failed'));
  }, [api]);

  // YouTube's player is attached to the iframe once; its events go to whichever report
  // handlers the current effect run installed (React may run effects twice in development).
  const attached = useRef(false);
  const player = useRef<YouTubePlayer | null>(null);
  const report = useRef<{ check: () => void; offline: () => void } | null>(null);

  useEffect(() => {
    if (api === 'pending') return;
    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearInterval(poll);
      fn();
    };
    // A channel's stream resolves to a real video (live) or an error (not streaming).
    const check = () => {
      const video = player.current ? videoInfo(player.current) : null;
      if (video) settle(() => callbacks.current.onLive(video.title));
    };
    report.current = { check, offline: () => settle(() => callbacks.current.onOffline()) };
    const poll = window.setInterval(check, POLL_MS);
    // Still unresolved after the timeout: show the player as it is, without a title.
    const timer = window.setTimeout(() => settle(() => callbacks.current.onLive('')), REPORT_TIMEOUT_MS);

    if (api === 'failed' || !window.YT || !frame.current) {
      settle(() => callbacks.current.onLive(''));
    } else if (!attached.current) {
      attached.current = true;
      new window.YT.Player(frame.current, {
        events: {
          onReady: (e) => {
            player.current = e.target;
            report.current?.check();
          },
          onStateChange: () => report.current?.check(),
          onError: () => report.current?.offline(),
        },
      });
    }
    return () => {
      settled = true; // a stale run must not report
      window.clearTimeout(timer);
      window.clearInterval(poll);
    };
  }, [api, channelId]);

  if (api === 'pending') return null;
  return (
    <iframe
      ref={frame}
      src={liveEmbedUrl(channelId, window.location.origin)}
      title={t('live.playerTitle', { centre: label })}
      className="absolute inset-0 h-full w-full"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

export function LiveAuctions() {
  const [index, setIndex] = useState(0);
  /** Until the visitor picks a centre, look for the centre streaming today's auction. */
  const [auto, setAuto] = useState(true);
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(() => new Set());
  /** A centre that had a stream, but not today's; shown if no centre has today's. */
  const [fallback, setFallback] = useState<number | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [caption, setCaption] = useState('');
  const [attempt, setAttempt] = useState(0);

  const channel = LIVE_CHANNELS[index] ?? LIVE_CHANNELS[0];
  const centre = t(channel.key);
  const today = istToday.format(new Date());

  const show = (i: number) => {
    setIndex(i);
    setStatus('loading');
    setCaption('');
    setAttempt((n) => n + 1);
  };

  const pick = (i: number) => {
    setAuto(false);
    show(i);
  };

  /** Auto mode: move on from this centre; returns false when there is nowhere left to go. */
  const moveOn = useCallback(
    (wasFallback: boolean): boolean => {
      const nowSkipped = new Set(skipped).add(index);
      setSkipped(nowSkipped);
      const next = nextChannel(index, LIVE_CHANNELS.length, nowSkipped);
      if (next !== null) {
        if (wasFallback && fallback === null) setFallback(index);
        show(next);
        return true;
      }
      const last = wasFallback && fallback === null ? index : fallback;
      if (last !== null && last !== index) {
        setAuto(false);
        show(last);
        return true;
      }
      return false;
    },
    [fallback, index, skipped],
  );

  const onLive = useCallback(
    (title: string) => {
      if (auto && title && !isTodaysTitle(title, today) && moveOn(true)) return;
      setStatus('live');
      setCaption(title);
    },
    [auto, moveOn, today],
  );

  const onOffline = useCallback(() => {
    if (auto && moveOn(false)) return;
    setStatus('offline');
  }, [auto, moveOn]);

  const isToday = caption === '' || isTodaysTitle(caption, today);

  return (
    <section className="card overflow-hidden" aria-labelledby="live-auctions-title">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <IconChip>{Icon.play}</IconChip>
        <div className="min-w-0 flex-1">
          <h2 id="live-auctions-title" className="text-[15px] font-medium text-ink">
            {t('live.title')}
          </h2>
          <p className="text-[12px] text-muted">{t('live.subtitle')}</p>
        </div>
        <div className="segmented flex w-full sm:inline-flex sm:w-auto [&>button]:flex-1" role="group" aria-label={t('live.centre')}>
          {LIVE_CHANNELS.map((c, i) => (
            <button key={c.key} type="button" aria-pressed={i === index} onClick={() => pick(i)}>
              {t(c.key)}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-line px-4 pt-3 pb-4">
        <p className="mb-2 flex min-w-0 items-center gap-2 text-[13px]" aria-live="polite">
          {status === 'live' && isToday && (
            <span className="flex shrink-0 items-center gap-1 rounded-[3px] bg-down px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white motion-safe:animate-pulse" aria-hidden />
              {t('live.badge')}
            </span>
          )}
          <span className={`min-w-0 ${status === 'live' ? 'font-medium text-ink' : 'text-muted'}`}>
            {status === 'loading' && t('live.loading', { centre })}
            {status === 'live' && (caption || t('live.defaultCaption', { centre }))}
            {status === 'offline' && t('live.offlineTitle')}
          </span>
        </p>

        <div className="relative aspect-video overflow-hidden rounded bg-black">
          {status === 'offline' ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-page p-4 text-center">
              <p className="max-w-sm text-[13px] text-body">{t('live.offline', { centre })}</p>
              <button type="button" className="btn" onClick={() => show(index)}>
                {t('live.retry')}
              </button>
            </div>
          ) : (
            <LivePlayer key={`${channel.id}-${attempt}`} channelId={channel.id} label={centre} onLive={onLive} onOffline={onOffline} />
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <p className="min-w-0 flex-1 basis-60 text-[12px] leading-relaxed text-muted">{t('live.note')}</p>
          <a href={channel.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-[12px] text-accent hover:underline">
            {t('live.openYoutube', { centre })} ↗
          </a>
        </div>
      </div>
    </section>
  );
}
