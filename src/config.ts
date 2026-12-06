// Build-time settings. See DRIVE_SETUP.md.
//
// The Google OAuth client ID is public by design (it ships inside the app and
// only works from the origins you list in Google Cloud), so it is safe to
// commit. Set it here, or as VITE_GOOGLE_CLIENT_ID in .env.local, which wins.

const FROM_CODE = '587426124984-jersatf8r5a50ht6u75dpv4reb9t0m2m.apps.googleusercontent.com';

export const GOOGLE_CLIENT_ID: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || FROM_CODE;

export const driveConfigured = (): boolean => GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com');
