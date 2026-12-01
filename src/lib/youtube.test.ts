import { describe, expect, it } from 'vitest';
import { isTodaysTitle, liveEmbedUrl, nextChannel, videoInfo } from './youtube';

describe('liveEmbedUrl', () => {
  it('embeds the channel’s current live stream, muted so it may autoplay', () => {
    const url = new URL(liveEmbedUrl('UC123', 'https://kariyachan.github.io'));
    expect(url.origin + url.pathname).toBe('https://www.youtube.com/embed/live_stream');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ channel: 'UC123', autoplay: '1', mute: '1', playsinline: '1', enablejsapi: '1', origin: 'https://kariyachan.github.io' });
  });
});

describe('isTodaysTitle', () => {
  it('matches the Spices Board’s DD/MM/YYYY stream titles to today', () => {
    expect(isTodaysTitle('SPICES BOARD LIVE E-AUCTION  01/12/2026 -HEADER', '2026-12-01')).toBe(true);
    expect(isTodaysTitle('SPICES BOARD LIVE E-AUCTION 30/11/2026 -IDUKKI', '2026-12-01')).toBe(false);
    expect(isTodaysTitle('Live e-auction 1-12-2026', '2026-12-01')).toBe(true);
    expect(isTodaysTitle('Spices Board live e-auction', '2026-12-01')).toBe(true); // no date: can't tell
  });
});

describe('nextChannel', () => {
  it('moves to the next channel not yet found offline, and stops when all are', () => {
    expect(nextChannel(0, 2, new Set([0]))).toBe(1);
    expect(nextChannel(1, 2, new Set([1]))).toBe(0);
    expect(nextChannel(0, 2, new Set([0, 1]))).toBeNull();
  });
});

describe('videoInfo', () => {
  it('reads the stream’s id and title, and treats an empty player as not live', () => {
    expect(videoInfo({ getVideoData: () => ({ video_id: 'abc', title: ' SPICES BOARD LIVE E-AUCTION 01/12/2026 -HEADER ' }) })).toEqual({ id: 'abc', title: 'SPICES BOARD LIVE E-AUCTION 01/12/2026 -HEADER' });
    expect(videoInfo({ getVideoData: () => ({ video_id: '', title: '' }) })).toBeNull();
    expect(videoInfo({ getVideoData: () => ({ video_id: 'live_stream', title: '' }) })).toBeNull(); // not resolved yet
    expect(videoInfo({})).toBeNull();
  });
});
