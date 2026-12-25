import { CONFIG } from './config';

const timeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: CONFIG.timeZone,
  hour: 'numeric',
  minute: '2-digit',
});
const zoneFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: CONFIG.timeZone,
  timeZoneName: 'short',
});
const dayFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: CONFIG.timeZone,
  month: 'short',
  day: 'numeric',
});

/** "3:42 PM" in Eastern, with "EST · 20:42Z" in small text after it. */
export function timeHtml(d: Date, withDay = false): string {
  const zone = zoneFmt.formatToParts(d).find((p) => p.type === 'timeZoneName')?.value ?? 'ET';
  const utc = d.toISOString().slice(11, 16) + 'Z';
  const day = withDay ? `${dayFmt.format(d)}, ` : '';
  return `${day}${timeFmt.format(d)} <small>${zone} · ${utc}</small>`;
}

/** "Dec 21 (3 days ago)" for a past moment, date in Eastern. */
export function whenText(ms: number, now = Date.now()): string {
  const diff = Math.max(0, now - ms);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(hours / 24);
  const rel = hours < 1 ? 'under an hour ago' : days < 1 ? `${hours}h ago` : days === 1 ? '1 day ago' : `${days} days ago`;
  return `${dayFmt.format(new Date(ms))} (${rel})`;
}

export function durationText(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60_000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
