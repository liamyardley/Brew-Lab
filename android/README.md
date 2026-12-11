# BrewTheory for Android

The Play Store app is a Trusted Web Activity: a thin Android shell that opens
https://brewtheory.uk/app/ full-screen in Chrome. The app itself is the website;
updating the site updates the app. Generated with
[Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap).

- `twa-manifest.json`: the settings (package `uk.brewtheory.app`, colours,
  icons, start URL, version). Edit this, not the generated files.
- The **upload key** lives outside the repo, in
  `C:\Users\Liam\Documents\BrewTheory-signing\` (keystore and a README with the
  password). Never commit it.
- `../site/.well-known/assetlinks.json` proves the site and app belong together.
  It must list the SHA-256 of the upload key **and** of Google's app signing key
  (Play Console → Test and release → App integrity), or the app shows a
  browser bar.

## Tools (on this PC)

Bubblewrap, Java 17 and the Android SDK are in `C:\Users\Liam\.bubblewrap\`
(`config.json` there points Bubblewrap at them).

## Releasing a new version

Only needed when the Android shell changes (name, icons, colours, package
settings), not for app updates, which come from the website.

1. In `twa-manifest.json`, raise `appVersionCode` by 1 (and `appVersion`, the name people see).
2. From this folder, in Git Bash:

   ```sh
   B=/c/Users/Liam/.bubblewrap/cli/node_modules/.bin/bubblewrap
   $B update --skipVersionUpgrade
   export BUBBLEWRAP_KEYSTORE_PASSWORD='<password from the signing README>'
   export BUBBLEWRAP_KEY_PASSWORD="$BUBBLEWRAP_KEYSTORE_PASSWORD"
   export PATH="/c/Users/Liam/.bubblewrap/jdk/jdk-17.0.21.1+2/bin:$PATH"   # for jarsigner
   env -u NoDefaultCurrentDirectoryInExePath $B build --skipPwaValidation
   ```

3. Upload `app-release-bundle.aab` to Play Console.
   (`app-release-signed.apk` is for installing directly on a phone to test.)
