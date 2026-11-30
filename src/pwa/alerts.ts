import { useSyncExternalStore } from 'react';
import { ALERT_SYNC_TAG, readAlert, readSettings, SETTINGS_CACHE, SETTINGS_PATH, type AlertSettings, type AlertText, type PriceAlert } from '../lib/alertCore';

// App side of price alerts: the saved alert (this device only), the copy the service
// worker reads for background checks, browser notifications and background-check signup.

const ALERT_KEY = 'elakka.alert';
const DISMISSED_KEY = 'elakka.alertDismissed';
/** Browsers treat this as a lower bound; Chrome decides the real interval from how often the app is used. */
const BACKGROUND_INTERVAL_MS = 3 * 60 * 60_000;

const settingsUrl = () => `${import.meta.env.BASE_URL}${SETTINGS_PATH}`;

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage blocked: applies for this visit only
  }
}

// --- The saved alert, as a tiny store so the banner and the settings card stay in step ---

let current: PriceAlert | null = readAlert(readJson(ALERT_KEY));
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAlert(): PriceAlert | null {
  return current;
}

export function usePriceAlert(): PriceAlert | null {
  return useSyncExternalStore(subscribe, getAlert, getAlert);
}

/** Save (or clear, with null) the alert on this device and in the copy the service worker reads. */
export async function setAlert(alert: PriceAlert | null, text: AlertText): Promise<void> {
  current = alert;
  writeLocal(ALERT_KEY, alert ? JSON.stringify(alert) : null);
  listeners.forEach((l) => l());
  if (alert) {
    const previous = await readSharedSettings();
    await writeSharedSettings({ alert, text, notified: previous?.notified ?? null });
  } else {
    await clearSharedSettings();
    await unregisterBackgroundCheck();
  }
}

// --- Copy for the service worker ---

async function openSettings(): Promise<Cache | null> {
  try {
    return 'caches' in globalThis ? await caches.open(SETTINGS_CACHE) : null;
  } catch {
    return null; // e.g. not a secure context
  }
}

export async function readSharedSettings(): Promise<AlertSettings | null> {
  const cache = await openSettings();
  const res = await cache?.match(settingsUrl());
  return res ? readSettings(await res.json().catch(() => null)) : null;
}

async function writeSharedSettings(settings: AlertSettings): Promise<void> {
  const cache = await openSettings();
  await cache?.put(settingsUrl(), new Response(JSON.stringify(settings), { headers: { 'Content-Type': 'application/json' } }));
}

async function clearSharedSettings(): Promise<void> {
  const cache = await openSettings();
  await cache?.delete(settingsUrl());
}

/** Record that this hit has been shown, so neither the page nor the service worker repeats it. */
export async function markNotified(key: string, text: AlertText): Promise<boolean> {
  const alert = current;
  if (!alert) return false;
  const previous = await readSharedSettings();
  if (previous?.notified === key) return false;
  await writeSharedSettings({ alert, text, notified: key });
  return true;
}

// --- Banner dismissal ---

export function dismissedHit(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

export function dismissHit(key: string): void {
  writeLocal(DISMISSED_KEY, key);
}

// --- Notifications ---

export type NotifyPermission = 'unsupported' | NotificationPermission;

export function notificationPermission(): NotifyPermission {
  return 'Notification' in globalThis ? Notification.permission : 'unsupported';
}

export async function requestNotifications(): Promise<NotifyPermission> {
  if (!('Notification' in globalThis)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Show a system notification (through the service worker where there is one: Android requires it). */
export async function showAlertNotification(title: string, body: string): Promise<void> {
  if (notificationPermission() !== 'granted') return;
  const base = import.meta.env.BASE_URL;
  const options: NotificationOptions = { body, tag: ALERT_SYNC_TAG, icon: `${base}icons/icon-192.png`, badge: `${base}icons/icon-192.png`, data: { url: base } };
  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration(base) : undefined;
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
  } catch {
    // Not fatal: the banner in the app still shows the alert.
  }
}

// --- Background checks (Chrome/Edge on an installed app; the browser decides how often) ---

interface PeriodicSyncManager {
  register: (tag: string, options?: { minInterval: number }) => Promise<void>;
  unregister: (tag: string) => Promise<void>;
}
type RegistrationWithSync = ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager };

async function syncRegistration(): Promise<RegistrationWithSync | null> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return null;
  const registration = (await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)) as RegistrationWithSync | undefined;
  return registration?.periodicSync ? registration : null;
}

/** Ask for background checks. Resolves true if the browser accepted. */
export async function registerBackgroundCheck(): Promise<boolean> {
  try {
    const registration = await syncRegistration();
    if (!registration?.periodicSync) return false;
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName });
    if (status.state !== 'granted') return false;
    await registration.periodicSync.register(ALERT_SYNC_TAG, { minInterval: BACKGROUND_INTERVAL_MS });
    return true;
  } catch {
    return false;
  }
}

async function unregisterBackgroundCheck(): Promise<void> {
  try {
    const registration = await syncRegistration();
    await registration?.periodicSync?.unregister(ALERT_SYNC_TAG);
  } catch {
    // nothing registered
  }
}
