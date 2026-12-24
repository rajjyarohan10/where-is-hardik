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

export function durationText(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60_000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
