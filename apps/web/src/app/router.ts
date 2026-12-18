/**
 * Tiny hash router (no dependency). Screens register here as they land:
 * add a Route variant, parse it in parseHash, and render it in App.tsx.
 * Unknown or not-yet-built routes fall back to the dashboard.
 */
import { useEffect, useState } from 'react';

export type Route = { name: 'dashboard' } | { name: 'ground'; id: string } | { name: 'about' } | { name: 'accuracy' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'ground' && parts[1]) return { name: 'ground', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'about') return { name: 'about' };
  if (parts[0] === 'accuracy') return { name: 'accuracy' };
  return { name: 'dashboard' };
}

export function href(r: Route): string {
  switch (r.name) {
    case 'ground':
      return `#/ground/${encodeURIComponent(r.id)}`;
    case 'about':
      return '#/about';
    case 'accuracy':
      return '#/accuracy';
    default:
      return '#/';
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(typeof window === 'undefined' ? '' : window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
