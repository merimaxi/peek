// Wall-clock times in a timezone, without a date library.

const parts = (d: Date, tz: string) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(d).map((p) => [p.type, p.value]),
  );

function offsetMs(d: Date, tz: string) {
  const p = parts(d, tz);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(d.getTime() / 1000) * 1000;
}

/** "Sat Dec 5, 4:02 PM" */
export const fmt = (d: Date, tz: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);

/** "4:02 PM" */
export const fmtTime = (d: Date, tz: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d);

/** "2026-12-05" */
export const localDate = (d: Date, tz: string) => {
  const p = parts(d, tz);
  return `${p.year}-${p.month}-${p.day}`;
};

export const localHour = (d: Date, tz: string) => +parts(d, tz).hour;

export const weekday = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });

export const addDays = (ymd: string, n: number) =>
  new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The moment it's `hhmm` on `ymd` in `tz`. "24:00" is midnight at the end of the day. */
export function zonedTime(ymd: string, hhmm: string, tz: string): Date {
  if (hhmm === '24:00') return zonedTime(addDays(ymd, 1), '00:00', tz);
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess - offsetMs(new Date(guess), tz);
  const second = offsetMs(new Date(t), tz);
  if (guess - second !== t) t = guess - second;
  return new Date(t);
}

/** "2026-12-05T16:02-08:00", for prompts that ask the model for times back. */
export function isoLocal(d: Date, tz: string) {
  const p = parts(d, tz);
  const off = Math.round(offsetMs(d, tz) / 60_000);
  const sign = off < 0 ? '-' : '+';
  const abs = Math.abs(off);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}${sign}${hh}:${mm}`;
}

/** Parses a time the model gave back; only accepts ones with an explicit offset. */
export function parseModelTime(s: string | null | undefined): Date | null {
  if (!s || !/(Z|[+-]\d\d:?\d\d)$/.test(s.trim())) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
