// Build-time settings. See DRIVE_SETUP.md.
//
// The Google OAuth client ID is public by design (it ships inside the app and
// only works from the origins you list in Google Cloud), so it is safe to
// commit. Set it here, or as VITE_GOOGLE_CLIENT_ID in .env.local, which wins.

const FROM_CODE = '587426124984-jersatf8r5a50ht6u75dpv4reb9t0m2m.apps.googleusercontent.com';

export const GOOGLE_CLIENT_ID: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || FROM_CODE;

export const driveConfigured = (): boolean => GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com');

/**
 * The public support address for feedback and "Report this answer". It shows
 * on the store listing and in the app, so use BrewTheory's own address, never a
 * personal one. Empty hides those links. Mail to it is forwarded to the
 * BrewTheory Gmail by Cloudflare Email Routing. See docs/PLAY_STORE_CHECKLIST.md.
 */
export const SUPPORT_EMAIL: string = (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) ?? 'hello@brewtheory.uk';

/** A mailto: link to support, or null if no address is set yet. */
export const supportMail = (subject: string, body = ''): string | null =>
  SUPPORT_EMAIL ? `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}` : null;
