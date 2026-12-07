/**
 * Join links / QR codes. The QR always points at the public website so that a friend can
 * scan it with their normal camera app (opens the game with the code filled in) or with
 * the in-app scanner. Inside the Android app `location.origin` is https://localhost, so we
 * never build links from it.
 */
const PUBLIC_URL = ((import.meta.env.VITE_PUBLIC_URL as string | undefined) || 'https://kallanum-policeum.pages.dev/').replace(/\/?$/, '/');

const CODE_RE = /^[A-Z0-9]{6}$/;

export function joinUrl(code: string): string {
  return `${PUBLIC_URL}?room=${encodeURIComponent(code)}`;
}

/** Extracts a room code from scanned text: a join link (…?room=ABC123) or a bare code. */
export function parseRoomCode(text: string): string | null {
  const raw = text.trim();
  try {
    const u = new URL(raw);
    const c = u.searchParams.get('room')?.trim().toUpperCase() ?? '';
    return CODE_RE.test(c) ? c : null;
  } catch {
    const c = raw.toUpperCase();
    return CODE_RE.test(c) ? c : null;
  }
}

/** Room code from the current page URL (?room=…), if any. */
export function roomCodeFromLocation(): string | null {
  const c = new URLSearchParams(location.search).get('room');
  return c ? parseRoomCode(c) : null;
}
