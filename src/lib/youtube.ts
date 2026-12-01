// Minimal YouTube embed support for the Spices Board live auction streams.
// The video plays in YouTube's own player; the IFrame API is used only to read the
// stream's title (shown as the caption) and to notice when a channel isn't live.

interface VideoData {
  video_id?: string;
  title?: string;
}

export interface YouTubePlayer {
  /** Not in YouTube's published reference, but long supported; guarded where used. */
  getVideoData?: () => VideoData;
}

interface YouTubeNamespace {
  Player: new (
    element: HTMLIFrameElement,
    options: {
      events: {
        onReady?: (e: { target: YouTubePlayer }) => void;
        onStateChange?: (e: { target: YouTubePlayer }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_URL = 'https://www.youtube.com/iframe_api';
let apiPromise: Promise<YouTubeNamespace> | null = null;

/** Load YouTube's IFrame API once. Rejects if it can't load (blocked or offline). */
export function loadYouTubeApi(): Promise<YouTubeNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise<YouTubeNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error('YouTube API loaded without a player'));
    };
    const script = document.createElement('script');
    script.src = API_URL;
    script.async = true;
    script.onerror = () => {
      apiPromise = null; // allow a retry later
      reject(new Error('YouTube API could not be loaded'));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}

/** Embed URL for whatever a channel is streaming live now; starts muted so browsers allow autoplay. */
export function liveEmbedUrl(channelId: string, origin: string): string {
  const params = new URLSearchParams({
    channel: channelId,
    autoplay: '1',
    mute: '1',
    playsinline: '1',
    rel: '0',
    enablejsapi: '1',
    origin,
  });
  return `https://www.youtube.com/embed/live_stream?${params.toString()}`;
}

/**
 * Read the playing video's id and title, if YouTube reports them. Until a channel's live
 * stream is resolved, YouTube reports the placeholder id "live_stream"; that counts as unknown.
 */
export function videoInfo(player: YouTubePlayer): { id: string; title: string } | null {
  const data = typeof player.getVideoData === 'function' ? player.getVideoData() : undefined;
  if (!data?.video_id || data.video_id === 'live_stream') return null;
  return { id: data.video_id, title: data.title?.trim() ?? '' };
}

/**
 * Whether a stream title is dated today. The Spices Board titles streams like
 * "SPICES BOARD LIVE E-AUCTION 01/12/2026 -HEADER". Titles with no date count as today.
 * @param todayIso today's date (IST) as YYYY-MM-DD
 */
export function isTodaysTitle(title: string, todayIso: string): boolean {
  const dates = [...title.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)];
  if (dates.length === 0) return true;
  return dates.some(([, d, m, y]) => `${y}-${m?.padStart(2, '0')}-${d?.padStart(2, '0')}` === todayIso);
}

/** The next channel to try after `current`, skipping ones already found offline; null when none are left. */
export function nextChannel(current: number, count: number, offline: ReadonlySet<number>): number | null {
  for (let step = 1; step < count; step++) {
    const i = (current + step) % count;
    if (!offline.has(i)) return i;
  }
  return null;
}
