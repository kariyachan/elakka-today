import { useCallback, useState } from 'react';

/** "simple": large-text farmer view of today's price. "full": the detailed dashboard. */
export type ViewMode = 'simple' | 'full';

const KEY = 'elakka.view';

export function readViewMode(): ViewMode | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'simple' || v === 'full' ? v : null;
  } catch {
    return null;
  }
}

/** The chosen view, or null if the visitor hasn't chosen yet (then the chooser is shown). Saved on this device. */
export function useViewMode(): [ViewMode | null, (mode: ViewMode) => void] {
  const [mode, setMode] = useState<ViewMode | null>(readViewMode);
  const choose = useCallback((next: ViewMode) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // storage blocked: applies for this visit only
    }
    setMode(next);
  }, []);
  return [mode, choose];
}
