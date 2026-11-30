import { useEffect, useState } from 'react';

/** Tracks a CSS media query, e.g. useMediaQuery('(max-width: 639px)'). */
export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** Phone-width layouts (below Tailwind's `sm` breakpoint). */
export const NARROW_QUERY = '(max-width: 639px)';
