/** Daily usage monitor. Never queries Postgres; remains usable during quota outages. */
import { sendNtfy, ntfyEnabledFor } from './ntfy.ts';

export function parseUsage(project: Record<string, unknown>, limit = 5_000_000_000) {
  const bytes = project.data_transfer_bytes;
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
    throw new Error('NEON_USAGE_METRIC_MISSING');
  }
  if (!Number.isFinite(limit) || limit <= 0) throw new Error('NEON_USAGE_LIMIT_INVALID');
  return { usedBytes: bytes, limitBytes: limit, percent: bytes / limit * 100, warning: bytes >= limit * 0.8 };
}

export async function runNeonUsage(options: { dryRun?: boolean } = {}): Promise<{ ok: boolean; error?: string; notification?: string; usedBytes?: number; limitBytes?: number; percent?: number; warning?: boolean }> {
  const key = process.env.NEON_API_KEY?.trim();
  const id = process.env.NEON_PROJECT_ID?.trim();
  if (!key || !id) return { ok: false, error: 'NEON_USAGE_NOT_CONFIGURED' };
  const get = async (path: string) => {
    const response = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(id)}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    // Do not log upstream response bodies, credentials or project metadata.
    if (!response.ok) throw new Error(`NEON_API_HTTP_${response.status}`);
    return response.json();
  };
  try {
    const [{ project }, { endpoints }] = await Promise.all([get(''), get('/endpoints')]);
    // DATABASE_URL may have been changed independently of the integration project ID.
    const host = new URL(process.env.DATABASE_URL || '').hostname.replace('-pooler.', '.');
    if (!Array.isArray(endpoints) || !endpoints.some((e: { host?: string }) => e.host === host)) {
      throw new Error('NEON_PROJECT_DATABASE_MISMATCH');
    }
    const usage = parseUsage(project, Number(process.env.NEON_TRANSFER_LIMIT_BYTES ?? 5_000_000_000));
    let notification = 'BELOW_THRESHOLD';
    if (usage.warning) {
      notification = options.dryRun ? 'DRY_RUN' : 'DISABLED';
      if (!options.dryRun && ntfyEnabledFor('neon_usage')) {
        // Once-daily cron reminder, not a DB-backed claim: must work when Neon is suspended.
        const result = await sendNtfy('تنبيه حصة Neon — سند',
          `استهلاك نقل البيانات بلغ ${usage.percent.toFixed(1)}٪ (${(usage.usedBytes / 1e9).toFixed(2)} من ${(usage.limitBytes / 1e9).toFixed(2)} جيجا). راجع الاستهلاك قبل توقف القاعدة. فحص يومي وليس لحظياً.`,
          { priority: usage.percent >= 95 ? 5 : 4, tags: 'warning', dedupe: false });
        notification = result.sent ? 'SENT' : `FAILED:${result.skipped}`;
      }
    }
    return { ok: !notification.startsWith('FAILED:') && notification !== 'DISABLED', ...usage, notification };
  } catch (error) {
    const code = error instanceof Error && /^NEON_[A-Z_0-9]+$/.test(error.message)
      ? error.message : 'NEON_USAGE_CHECK_FAILED';
    return { ok: false, error: code };
  }
}
