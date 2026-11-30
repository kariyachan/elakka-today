// Types for refresh.mjs, so vite.config.ts can import it under strict TypeScript.
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface RefreshResult {
  ok: boolean;
  at: string;
  trigger?: 'manual' | 'auto' | 'cli';
  mode: 'quick' | 'full' | null;
  result: 'updated' | 'unchanged' | 'failed';
  added: number;
  updated: number;
  latestAuctionDate?: string | null;
  error?: string;
}

export interface RefreshStatus {
  running: boolean;
  last: RefreshResult | null;
  cooldownUntil: string | null;
  auto: { enabled: boolean; intervalMinutes: number; window: string; nextAt: string | null };
}

export interface Refresher {
  trigger(): Promise<{ status: 'ok' | 'cooldown'; result: RefreshResult | null }>;
  status(): RefreshStatus;
  start(): void;
  stop(): void;
  tick(): Promise<void>;
}

export const MIN_GAP_MS: number;

export function createRefresher(options: {
  dataDir: string;
  auto?: boolean;
  now?: () => Date;
  log?: Pick<Console, 'log' | 'warn' | 'error'>;
}): Refresher;

export function createRefreshHandler(refresher: Refresher): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
