# Setting up Google Drive backup

This works the same way as the Little Milestones setup, so it should feel familiar. It takes about 15 minutes and is free.

Until a client ID is added, the app works normally and Settings says that Drive backup isn't set up in this build.

## What you are making

You need a **web OAuth client ID**: a public string that identifies BrewTheory when it asks for permission.

- **It isn't a secret.** It ships inside the app and is safe to commit.
- **There is no client secret** and no server.
- **The app asks only for `drive.appdata`.** That is a hidden, per-app folder in the user's own Drive, and BrewTheory can't see anything else there.
- **What goes into that folder:** one file, `brewlab-backup.json`. It is the same document as Settings → Export backup.

## 1. Create a project

1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and open the **project dropdown** at the top. Choose **New project**.
2. Name it `BrewTheory` and create it.
3. Check that the top bar now says **BrewTheory**. Everything after this applies to whichever project is selected.

Use a new project rather than reusing Little Milestones. The consent screen shows the project's app name, and you want it to say BrewTheory.

## 2. Turn on the Drive API

Search the console for **Google Drive API** and click **Enable**. It's done when the button reads **Manage**.

## 3. Consent screen

Open **Google Auth Platform**. In the older layout this is **APIs & Services → OAuth consent screen**.

1. **App name:** `BrewTheory`.
2. **Support email:** your own address.
3. **Audience:** **External**.
4. **Data access → Add or remove scopes:** paste `https://www.googleapis.com/auth/drive.appdata`, tick it and save. It should be the only scope.
5. **Audience → Test users:** add your own Gmail address, plus anyone else who will use the app.
6. Leave **Publishing status** on **Testing**. That allows up to 100 test users with no review. Testers see a one-time "Google hasn't verified this app" screen; click **Advanced**, then **Go to BrewTheory**.

## 4. Create the web client

1. Go to **Google Auth Platform → Clients → Create client**.
2. **Type:** `Web application`. **Name:** `BrewTheory web`.
3. Under **Authorised JavaScript origins**, add each of these:

   ```
   http://localhost:5180
   http://localhost:4173
   https://liamyardley.github.io
   https://brewtheory.uk
   ```

   - `5180` is the dev server.
   - `4173` is `npm run preview`, which serves the production build.
   - The last two are the live site: GitHub Pages' own address and the custom domain. An origin is the scheme plus the host only, so leave off any path.
4. Leave **Authorised redirect URIs** empty, then click **Create**.
5. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`.

## 5. Put the ID in the app

Do one of these:

- **Commit it:** paste it into `FROM_CODE` in [src/config.ts](src/config.ts). This is the simplest option and also works for the GitHub Pages build.
- **Keep it local:** create `.env.local` with
  ```
  VITE_GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
  ```

Restart `npm run dev` afterwards.

## 6. Test it

1. **Connect:** go to Settings → Google Drive → **Connect Google Drive**, sign in with a test-user account and allow access.
2. **Back up:** tap **Back up now**. To confirm it worked, go to drive.google.com → ⚙ → **Settings → Manage apps**. BrewTheory should be listed with some hidden app data.
3. **Restore:** this is the real test. In another browser profile, open the app, connect, tap **Restore** and check that your brews come back.

## How it behaves

- **Sign-in lasts about an hour.** Google's web sign-in gives a token with no refresh. While it's valid, auto-backup runs a few seconds after any change. After it expires, the home screen reminds you once the last backup is 3 days old, and one tap backs up again.
- **It won't overwrite a fuller backup.** If Drive holds more brews or beans than this device, which usually means a new phone that hasn't been restored yet, backup stops and asks first. Auto-backup never overwrites in that case.
- **Restore replaces this device's data.** It tells you what the backup holds before you confirm.
- **Delete Drive backup** removes BrewTheory's file from your Drive. **Disconnect** signs out but leaves the backup there.
- **Drive keeps earlier versions of the file for about 30 days.**

## Troubleshooting

| What you see | Fix |
|---|---|
| "Not set up in this build" | The client ID isn't reaching the app. Check `src/config.ts` or `.env.local`, then restart the dev server. |
| "The given origin is not allowed" | Add the exact origin (no path, no trailing slash). Changes can take a few minutes to apply. |
| "Access blocked: app has not completed verification" | Add the account as a test user. |
| The popup never opens | Allow popups for the site. Sign-in only works from a tap. |
| "Google sign-in has expired" | Normal after about an hour. Tap Back up or Connect again. |
