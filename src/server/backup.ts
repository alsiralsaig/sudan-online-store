/**
 * نسخة احتياطية يومية لقاعدة سند — على تخزين Blob (مجاني، بلا كارت).
 *
 * ليه: لما القاعدة وقفت بسبب الحصة، ما كان في أي نسخة نقدر نرجّع منها،
 * وضاعت إعلانات وميديا. النسخة دي بتتحفظ يومياً برّه القاعدة نفسها.
 *
 * الشكل: ملف واحد مضغوط (gzip) فيه JSON لكل جدول sanad_*، محفوظ باسم
 * backups/sanad-YYYY-MM-DD-HHMM.json.gz.enc، وبنحتفظ بآخر ٧ نسخ بس.
 *
 * ملاحظات مهمة:
 *  • الميديا ما بتتنقلش هنا — بقت في Blob أصلاً، والنسخة دي للبيانات.
 *  • في حد أقصى للحجم عشان ما نستهلكش الذاكرة (الدالة عندها ٣٠ ثانية).
 *  • لو التخزين مش مضبوط، بترجع رسالة واضحة بدل ما تفشل بصمت.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { put, list, del } from '@vercel/blob';
import { query } from './pg.ts';
import { storageMode } from './storage.ts';

/** أقصى حجم للنسخة قبل الضغط — القاعدة عندنا أصغر من كده بكتير. */
const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
const KEEP_BACKUPS = 7;
const BACKUP_MAGIC = Buffer.from('SANADBK1', 'ascii');
const BACKUP_IV_BYTES = 12;
const BACKUP_TAG_BYTES = 16;

function backupKey(secret = process.env.SANAD_BACKUP_ENCRYPTION_KEY): Buffer {
  if (typeof secret !== 'string' || secret.trim().length < 32) {
    throw new Error('BACKUP_ENCRYPTION_KEY_NOT_CONFIGURED');
  }
  return createHash('sha256').update(secret, 'utf8').digest();
}

/** Encrypts compressed backup bytes before they enter public object storage. */
export function encryptBackupPayload(data: Buffer, secret?: string): Buffer {
  const iv = randomBytes(BACKUP_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', backupKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([BACKUP_MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

/** Authenticated decryption helper for a future restore workflow and tests. */
export function decryptBackupPayload(payload: Buffer, secret?: string): Buffer {
  const headerBytes = BACKUP_MAGIC.length + BACKUP_IV_BYTES + BACKUP_TAG_BYTES;
  if (payload.length < headerBytes || !payload.subarray(0, BACKUP_MAGIC.length).equals(BACKUP_MAGIC)) {
    throw new Error('INVALID_BACKUP_ENVELOPE');
  }
  const ivStart = BACKUP_MAGIC.length;
  const tagStart = ivStart + BACKUP_IV_BYTES;
  const dataStart = tagStart + BACKUP_TAG_BYTES;
  const decipher = createDecipheriv('aes-256-gcm', backupKey(secret), payload.subarray(ivStart, tagStart));
  decipher.setAuthTag(payload.subarray(tagStart, dataStart));
  return Buffer.concat([decipher.update(payload.subarray(dataStart)), decipher.final()]);
}


export interface BackupResult {
  ok: boolean;
  skipped?: string;
  name?: string;
  tables?: number;
  rows?: number;
  bytes?: number;
  pruned?: number;
  error?: string;
}

const stamp = (d: Date) => d.toISOString().replace(/[:T]/g, '-').slice(0, 16);

export function backupName(at = new Date()): string {
  return `backups/sanad-${stamp(at)}.json.gz.enc`;
}

/** يبني محتوى النسخة من جدول بيانات وهمي — يُختبر بدون قاعدة. */
export function buildBackupPayload(
  tables: Record<string, Record<string, unknown>[]>,
  at = new Date()
): { json: string; rows: number } {
  let rows = 0;
  for (const list of Object.values(tables)) rows += list.length;
  return {
    json: JSON.stringify({ tool: 'sanad-backup', version: 1, createdAt: at.toISOString(), rows, tables }),
    rows,
  };
}

export async function runBackup(at = new Date()): Promise<BackupResult> {
  if (!process.env.SANAD_BACKUP_ENCRYPTION_KEY || process.env.SANAD_BACKUP_ENCRYPTION_KEY.trim().length < 32) {
    return { ok: false, skipped: 'BACKUP_ENCRYPTION_NOT_CONFIGURED', error: 'مفتاح تشفير النسخ الاحتياطية غير مضبوط.' };
  }

  if (storageMode() !== 'blob') {
    return { ok: false, skipped: 'NO_BLOB_STORE', error: 'تخزين Blob غير مربوط — النسخة ما اتحفظتش.' };
  }

  try {
    const { rows: tableRows } = await query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema='public' AND table_name LIKE 'sanad%'
        ORDER BY table_name`
    );

    const tables: Record<string, Record<string, unknown>[]> = {};
    let bytesSoFar = 0;
    let rowCount = 0;

    for (const { table_name: table } of tableRows) {
      const name = String(table);
      // حد آمن: لو القاعدة كبرت جداً، نوقف ونقول للمستخدم بدل ما نعلّق الدالة.
      const { rows } = await query(`SELECT * FROM "${name}"`);
      tables[name] = rows as Record<string, unknown>[];
      rowCount += rows.length;
      bytesSoFar += JSON.stringify(rows).length;
      if (bytesSoFar > MAX_BACKUP_BYTES) {
        return {
          ok: false,
          error: `البيانات أكبر من ${MAX_BACKUP_BYTES / 1024 / 1024} ميجا — النسخة محتاجة تقسيم.`,
          tables: Object.keys(tables).length,
          rows: rowCount,
        };
      }
    }

    const payload = buildBackupPayload(tables, at);
    const gz = gzipSync(Buffer.from(payload.json, 'utf8'), { level: 9 });
    const name = backupName(at);
    const encrypted = encryptBackupPayload(gz);
    // Blob objects are public URLs; only authenticated ciphertext is stored there.
    await put(name, encrypted, {
      access: 'public',
      contentType: 'application/octet-stream',
      addRandomSuffix: false,
    });

    // نحتفظ بآخر ٧ نسخ فقط — المساحة المجانية محدودة.
    let pruned = 0;
    try {
      const existing = await list({ prefix: 'backups/' });
      const old = existing.blobs
        .filter((b) => b.pathname !== name)
        .sort((a, b) => (a.uploadedAt > b.uploadedAt ? -1 : 1))
        .slice(KEEP_BACKUPS - 1);
      if (old.length) {
        await del(old.map((b) => b.url));
        pruned = old.length;
      }
    } catch {
      /* التنظيف مش حرج — النسخة اتحفظت */
    }

    return {
      ok: true,
      name,
      tables: Object.keys(tables).length,
      rows: payload.rows,
      bytes: encrypted.length,
      pruned,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message.slice(0, 200) };
  }
}
