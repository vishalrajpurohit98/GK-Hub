# GK Hub

One web app (`www/`) that runs as a website on Firebase Hosting and as an Android app.
Pushing to `main` updates both.

| Folder or file | What it is |
|---|---|
| `www/` | The app. `index.html` holds everything, `config.js` holds the Firebase settings |
| `android/` | The Android project: widget, read-aloud service, share target, shortcuts |
| `firestore.rules` | Lets each person reach only their own data |
| `.github/workflows/` | Website deploy, APK build, one-time signing key |
| `design/icon.svg` | The icon, editable |

## Setup (once)

### 1. Create the Firebase project

Use a **new** project at [console.firebase.google.com](https://console.firebase.google.com). Don't reuse
Study Hub's: the deploy replaces a project's website and database rules.

1. **Authentication** > Get started > turn on **Google** and **Email/Password**.
2. **Firestore Database** > Create database > production mode > a location near you
   (`asia-south1` is Mumbai). The location can't be changed later.
3. **Hosting** > Get started, and click through to the end. You can skip the commands it shows.

### 2. Add the Firebase settings

**Project settings** (gear) > General > Your apps > **Web** (`</>`) > register an app called GK Hub.
Copy the values it shows into `www/config.js`. They are not secret, so they can be committed.

### 3. Let GitHub deploy

1. **Project settings** > **Service accounts** > Generate new private key. A `.json` file downloads.
2. Open [Google Cloud IAM](https://console.cloud.google.com/iam-admin/iam) for this project, edit the
   `firebase-adminsdk-...` account and add three roles: **Firebase Admin**, **API Keys Viewer** and
   **Service Usage Consumer**.
3. In GitHub: Settings > Secrets and variables > Actions > New repository secret. Name it
   `FIREBASE_SERVICE_ACCOUNT` and paste the whole `.json` file as the value.

The `.json` file **is** a password. Never commit it; delete it once the secret is saved.

### 4. Set the APK signing key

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

1. Add `ANDROID_KEYSTORE_PASSWORD` with a password you choose. The repository must be private.
2. Actions > **Create signing key (run once)** > Run workflow. Download `gkhub-signing-key` from the
   finished run within a day.
3. Paste the contents of `ANDROID_KEYSTORE_BASE64.txt` into the secret of that name.
4. Keep `gkhub-release.jks` and the password somewhere safe. Every later update needs them.
5. On each phone, **make a backup in GK Hub first** and save it outside the app. Then uninstall the old
   app, install the new one and restore the backup. Uninstalling erases the progress on that phone.

### 5. Run it

Actions > **Deploy website** and **Build Android APK** > Run workflow.

- Website: `https://YOUR-PROJECT-ID.web.app`
- APK: the repository's **Releases** page, `GKHub.apk`. Without a signing key you get
  `GKHub-test.apk` under the run's Artifacts instead, which can't update an installed app.

## Signing in

- **Website:** Google.
- **Android app:** email and password, because Google blocks its sign-in inside apps like this one.
  On the website, click your account button > **Set app password**, then use that email and password in
  the app. Both then show the same progress.

Progress is saved on the device first and synced when online. Without sign-in, nothing leaves the device.

## Changing things

- **The app:** edit `www/index.html` and push. Version numbers go up by themselves.
- **Building on your computer:** `npm ci`, `npx cap sync android`, then open `android/` in Android Studio.
