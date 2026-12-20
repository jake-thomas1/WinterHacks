/** Shared URL check for the app shell, onboarding suppression, and video presentation mode. */
export function isVideoMode(search = typeof window === 'undefined' ? '' : window.location.search): boolean {
  return new URLSearchParams(search).get('video') === '1';
}
