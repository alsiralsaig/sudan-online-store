# Security phase 1 — deployment notes

This branch hardens backup confidentiality, scheduled-job access, employee data responses, and private payment-slip storage.

## Required Vercel environment variables

Add both variables in **Vercel → Project → Settings → Environment Variables** for Production and Preview. Use two different random values, each at least 32 characters (64 hexadecimal characters is a good format).

- `CRON_SECRET`: Vercel Cron sends this as `Authorization: Bearer <value>`. Both `/api/cron/currency-rates` and `/api/cron/backup` now reject requests without it.
- `SANAD_BACKUP_ENCRYPTION_KEY`: the server derives an AES-256 key from this value and encrypts each gzip backup using AES-256-GCM before upload. Keep this value outside the repository and store it safely. If it is lost, encrypted backups cannot be restored.

Generate each value independently in a trusted local environment with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run the command twice. Do not paste the generated values into source files, issues, pull requests, or chat.

After setting the variables, redeploy the Vercel project. If the values are missing, scheduled jobs fail closed and backup creation reports that encryption is not configured.

## Behaviour changes

- Backups remain in Blob storage, but only encrypted ciphertext is uploaded. The API no longer returns the public Blob URL.
- Employee list responses expose the required profile and permission fields, never the employee PIN.
- New private payment-slip uploads stay in the database-backed private media path rather than receiving a public Blob URL.
- Older private media rows that already contain a public Blob URL are blocked by the API with `PRIVATE_MEDIA_REUPLOAD_REQUIRED`. Re-upload those slips through the app to create protected copies. The old Blob objects are not deleted by this change.
- Merchant access codes use Node's cryptographic `randomInt` instead of `Math.random()`.

## Test

```sh
npm run test:backup-security
```

The test covers encryption/decryption round-trip, wrong-key rejection, malformed backup rejection, and minimum key length.
