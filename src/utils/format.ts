export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatArchivalDate(iso: string | null | undefined): string {
  if (!iso) return '----.--.--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '----.--.--';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

export function formatArchivalDateTime(iso: string | null | undefined): string {
  if (!iso) return 'NEVER';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'NEVER';
  const date = formatArchivalDate(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${date} ${hh}:${mi}`;
}

export function formatResolution(width: number, height: number): string {
  if (!width || !height) return 'LOCAL CLIP';
  if (height >= 2160) return `4K · ${width}×${height}`;
  if (height >= 1080) return `1080P · ${width}×${height}`;
  if (height >= 720) return `720P · ${width}×${height}`;
  return `${width}×${height}`;
}

export const CATEGORIES = ['All', 'Sakuga', 'OVA', 'Opening', 'AMV', 'Short', 'Archive'] as const;
