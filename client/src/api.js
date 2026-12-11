import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
let csrf;
export async function api(path, method = 'GET', body, { signal } = {}) {
  let response;
  try {
    response = await fetch('/api' + path, { method, signal,
      headers: { 'X-UpWatch': '1', ...(csrf && { 'X-CSRF-Token': csrf }), ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      ...(body !== undefined && { body: JSON.stringify(body) }), cache: 'no-store',
    });
  } catch {
    signal?.throwIfAborted();
    throw new Error('Cannot reach UpWatch. Check your internet connection and retry.');
  }
  const result = await response.json().catch(() => ({}));
  signal?.throwIfAborted();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Request could not be completed'), { status: response.status });
  if (result.csrf) csrf = result.csrf;
  return result;
}
export function useData(path, { enabled = true, refresh = false } = {}) {
  return useQuery({ queryKey: [path], queryFn: () => api(path), enabled, retry: false,
    refetchInterval: refresh ? 60000 : false });
}
export function useAction(fn, success) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      if (success) toast.success(success);
      await cache.invalidateQueries();
    },
    onError: error => {
      toast.error(error.message);
      if (error.status === 401) cache.invalidateQueries({ queryKey: ['/auth/me'] });
    },
  });
}
export function queryString(fields) {
  return '?' + new URLSearchParams(Object.entries(fields).filter(([, value]) => value !== '' && value != null));
}
export const intervals = [5, 10, 20, 30, 60, 360, 720, 1440, 4320];
export const intervalLabel = minutes => minutes <= 60 ? minutes + ' minutes' : minutes / 60 + ' hours';
export const date = (value, zone = 'UTC') => value ? new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium', timeStyle: 'short', timeZone: zone,
}).format(new Date(value)) : '—';
export const relative = value => {
  if (!value) return 'Never';
  const minutes = Math.round((Date.parse(value) - Date.now()) / 60000);
  if (Math.abs(minutes) < 1) return 'Just now';
  const unit = Math.abs(minutes) < 60 ? 'minute' : Math.abs(minutes) < 1440 ? 'hour' : 'day';
  const divisor = { minute: 1, hour: 60, day: 1440 }[unit];
  return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(Math.round(minutes / divisor), unit);
};
export const pct = value => value == null ? 'No data' : value.toFixed(2) + '%';
export const ms = value => value == null ? '—' : Math.round(value) + ' ms';
export const duration = value => value == null ? '—' : value < 60000 ? '< 1 min' :
  (value >= 3600000 ? Math.floor(value / 3600000) + ' h ' : '') + Math.floor(value % 3600000 / 60000) + ' min';
function dayInZone(value, zone, offsetDays = 0) {
  const midnight = Date.parse(value + 'T00:00:00Z') + offsetDays * 86400000;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
    minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  let instant = midnight;
  for (let attempt = 0; attempt < 3; attempt++) {
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    if (represented === midnight) break;
    instant += midnight - represented;
  }
  return new Date(instant).toISOString();
}
export const dateFields = (from, to, zone = 'UTC') => ({
  from: from ? dayInZone(from, zone) : '', to: to ? dayInZone(to, zone, 1) : '',
});
