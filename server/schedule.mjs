// Auction-hours schedule for automatic checks. All times are IST (UTC+5:30, no DST).

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
/** Monday–Saturday. */
export const AUCTION_DAYS = new Set([1, 2, 3, 4, 5, 6]);
/** 09:30–20:10 IST, as minutes after midnight. */
export const WINDOW_START_MIN = 9 * 60 + 30;
export const WINDOW_END_MIN = 20 * 60 + 10;
/** Nightly full refresh at 21:00 IST. */
export const NIGHTLY_MIN = 21 * 60;
export const AUTO_INTERVAL_MIN = 20;

/** Wall-clock parts of a moment in IST. */
export function istParts(date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    day: ist.getUTCDay(),
    minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(),
    dateKey: ist.toISOString().slice(0, 10),
  };
}

export function isInAuctionWindow(date) {
  const { day, minutes } = istParts(date);
  return AUCTION_DAYS.has(day) && minutes >= WINDOW_START_MIN && minutes <= WINDOW_END_MIN;
}

/** UTC Date for a given IST calendar day (YYYY-MM-DD) and minutes after midnight. */
function istMoment(dateKey, minutes) {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) - IST_OFFSET_MS + minutes * 60_000);
}

/** Start of the next auction window strictly after `date`. */
export function nextWindowStart(date) {
  for (let i = 0; i < 8; i++) {
    const key = new Date(date.getTime() + IST_OFFSET_MS + i * 86_400_000).toISOString().slice(0, 10);
    const start = istMoment(key, WINDOW_START_MIN);
    const day = new Date(Date.parse(`${key}T00:00:00Z`)).getUTCDay();
    if (AUCTION_DAYS.has(day) && start > date) return start;
  }
  return null;
}

/**
 * When the next automatic check is due, given the last time the source was checked.
 * Inside the window: 20 minutes after the last check (or now, if overdue).
 * Outside: the next window start.
 */
export function nextAutoCheck(now, lastCheckAt) {
  if (isInAuctionWindow(now)) {
    const due = lastCheckAt ? new Date(lastCheckAt.getTime() + AUTO_INTERVAL_MIN * 60_000) : now;
    if (due <= now) return now;
    if (isInAuctionWindow(due)) return due;
  }
  return nextWindowStart(now);
}

/** True once per IST day at or after 21:00, if the nightly full refresh hasn't run yet today. */
export function nightlyDue(now, lastNightlyKey) {
  const { minutes, dateKey } = istParts(now);
  return minutes >= NIGHTLY_MIN && lastNightlyKey !== dateKey;
}
