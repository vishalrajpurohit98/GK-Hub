# GK Hub

One web app (`www/`) that runs as a website on GitHub Pages and as an Android app.
Pushing to `main` updates both.

| Folder or file | What it is |
|---|---|
| `www/` | The app. `index.html` holds everything, `config.js` holds the Firebase settings |
| `android/` | The Android project: widget, read-aloud service, share target, shortcuts |
| `firestore.rules` | Lets each person reach only their own data |
| `.github/workflows/` | Website deploy, APK build, one-time signing key |
| `design/icon.svg` | The icon, editable |

## Setup (once)

### 1. Turn on the website

Settings > Pages > Source: **GitHub Actions**. Then Actions > **Deploy website** > Run workflow.
Website: https://vishalrajpurohit98.github.io/GK-Hub/

The repository has to stay public for this on GitHub's free plan.

### 2. Connect Firebase (sign-in and sync)

At [console.firebase.google.com](https://console.firebase.google.com), create a project, then:

1. **Authentication** > Sign-in method: turn on **Google** and **Email/Password**.
   Then Settings > Authorized domains: add `vishalrajpurohit98.github.io`.
2. **Firestore Database** > Create database (production mode). Open **Rules**, replace everything with
   the contents of `firestore.rules`, and click Publish.
3. **Project settings** > Your apps > Web (`</>`): copy the `const firebaseConfig = { ... };` block over
   the one in `www/config.js`, and commit.

The website and the APK both rebuild with sync turned on.

### 3. Set the APK signing key

Android installs an update only if it is signed with the same key as the installed app.

Add these two repository secrets:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | The signing key file, as base64 text |
| `ANDROID_KEYSTORE_PASSWORD` | Its password |

**You have the key that signed GK Hub 1.2.2** (its alias is probably `gkhub`): use it, and the new app
installs straight over the old one. To get the base64 text in Windows PowerShell:
`[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\key.jks")) | Set-Clipboard`

**You don't have it:**

1. Add `ANDROID_KEYSTORE_PASSWORD` with a password you choose. The repository must be private
   while the next step runs. Switch it back to public afterwards and check that Pages is still on.
2. Actions > **Create signing key (run once)** > Run workflow. Download `gkhub-signing-key` from the
   finished run within a day.
3. Paste the contents of `ANDROID_KEYSTORE_BASE64.txt` into the secret of that name.
4. Keep `gkhub-release.jks` and the password somewhere safe. Every later update needs them.
5. On each phone, **make a backup in GK Hub first** and save it outside the app. Then uninstall the old
   app, install the new one and restore the backup. Uninstalling erases the progress on that phone.

### 4. Get the APK

Actions > **Build Android APK** > Run workflow. The APK is on the repository's **Releases** page, `GKHub.apk`. Without a signing key you get
`GKHub-test.apk` under the run's Artifacts instead, which can't update an installed app.

## Signing in

- **Website:** Google.
- **Android app:** email and password, because Google blocks its sign-in inside apps like this one.
  On the website, open **Account** > **Manage** > **Set app password**, then use that email and password in
  the app. Both then show the same progress.

Progress is saved on the device first and synced when online. Without sign-in, nothing leaves the device.

## Changing things

- **The app:** edit `www/index.html` and push. Version numbers go up by themselves.
- **Colours and look:** in `www/index.html`, search for `modern-ui`. The first lines hold every colour, for light and dark mode.
- **Building on your computer:** `npm ci`, `npx cap sync android`, then open `android/` in Android Studio.
