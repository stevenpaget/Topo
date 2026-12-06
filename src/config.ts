/** Public OAuth client ID for the hosted site (not a secret). Forks set VITE_GOOGLE_CLIENT_ID to use their own. */
const HOSTED_CLIENT_ID = '324695619313-bka40qjialr7jjtc0m0ak23kf8a7lv8v.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID || HOSTED_CLIENT_ID;
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const APP_FOLDER = 'Topo';
export const BACKUP_FOLDER = 'backups';
export const MAX_BACKUPS = 30;

export function yearFileName(yearLabel: string): string {
  return `Topo – ${yearLabel}.json`;
}

export function backupFileName(yearLabel: string, dateISO: string): string {
  return `Topo – ${yearLabel} – ${dateISO}.json`;
}
