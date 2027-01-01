# Study Hub

One web app (`www/`) that runs as a website on GitHub Pages and as an Android app.
Pushing to `main` updates both.

It has two sides, chosen with the **Tech | GK** switch at the top of the main screens (in the side menu on
wide screens):

- **GK**: general knowledge, 10 subjects, games, map quiz. This was the GK Hub app.
- **Tech**: the Tech Project Manager course, 6 subjects, 48 chapters, 960 questions.

Each side (track) has its own subjects, timetable, scores and stars. The app has one name, one sign-in and
the same five tabs on both sides. See *The two sides* below.

The repository, the website address and the Android package keep the name GK Hub, so that the site link and
app updates keep working.

| Folder or file | What it is |
|---|---|
| `www/` | The app. `index.html` holds the page frame, the shared styles and the loader; `config.js` holds the Firebase settings |
| `www/app/` | Each side's own files: `gk.js` and `tech.js` (the app), `gk.json` and `tech.json` (chapters, questions, timetable), and two style sheets per side |
| `www/data/ch/` | The Tech chapters, one file each, loaded when a chapter is opened (`all.json` holds them all) |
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
5. On each phone, **make a backup in the app first** and save it outside the app. Then uninstall the old
   app, install the new one and restore the backup. Uninstalling erases the progress on that phone.

### 4. Get the APK

Actions > **Build Android APK** > Run workflow. The APK is on the repository's **Releases** page, `StudyHub.apk`. Without a signing key you get
`StudyHub-test.apk` under the run's Artifacts instead, which can't update an installed app.

## Signing in

- **Website:** Google.
- **Android app:** email and password, because Google blocks its sign-in inside apps like this one.
  On the website, open **Account** > **Manage** > **Set app password**, then use that email and password in
  the app. Both then show the same progress.

Progress is saved on the device first and synced when online. Without sign-in, nothing leaves the device.

One sign-in covers both sides.

If the first sync after sign-in fails, the app says why. *Blocked by the Firebase rules* means the rules in
step 2 were not published for this project. Progress stays on the device either way and syncs once it works.

## The two sides

Each app is whole and keeps its own files in `www/app/`. Only the side you choose runs, and only its files are
loaded when the app opens; the other side's files are fetched in the background a moment later. Tapping the
switch saves the choice, closes the running side and starts the other one in the same page, without a reload.
Neither app's study logic was rewritten.

To the app a switch is the same as a fresh start. The loader in `index.html` gives each run a `REALM`, which
remembers every timer and listener that run sets up and takes them down when the side is closed. If anything
unexpected happens while a side starts, the loader falls back to a plain reload.

| | Tech | GK |
|---|---|---|
| Saved on the device under | `sh-…` and `mcq-…` | `gk-…` and `gq-…` |
| Saved in the cloud under | `gkhub/{you}/tech-…` | `gkhub/{you}/…` (unchanged) |
| Timetable | 90 days | 3 or 6 months |
| Practise screen holds | Mixed test, Missed questions, Interview prep | Mixed test, Missed questions, games, quick reference |

Shared by both sides: sign-in, the theme, font, text size, line spacing, line width and contrast, recent
searches, the AI tutor key and model, voice settings, the fingerprint lock, the daily reminder time.

- **Backup** (Account > Backup and restore) makes one file with both sides. A backup made before the two
  apps were joined holds GK only; restoring it leaves Tech progress alone.
- **Daily reminder and home-screen widget** name both sides when both have a timetable, for example
  *Tech: 1 new chapter + 1 revision · GK: 1 revision*. Each side notes its coming days when it is open, so
  a side that has not been opened for two weeks drops out until it is opened again.
- **The dot on the switch** means the other side has timetable work left today. Home also shows a card,
  for example *Tech today: a test · about 15 min*, that switches to it.
- **Search** is on the Learn tab, and the search button at the top of Home and Progress opens it. It finds
  chapters, text inside the notes and starred questions; a starred question opens in Starred with its
  answer shown. It also lists matching chapters of the other side, under *In Tech* or *In GK*; tapping one
  switches side and opens the chapter. An empty search field shows the last six searches.
- **Account** has the same layout on both sides: sign-in, then *Whole app* (appearance, AI tutor, backup,
  install), then *This track* (plan and reminders, download notes). When signed in it says when the last
  sync was (*Last synced 2 minutes ago*). Without a connection every tab shows a small *Offline* label and
  Account says that changes are kept on the device. Backup itself lives on the GK side; opened from Tech
  it comes back to Tech when you leave it.
- **Three tabs, each for one question.** *Home*: what do I do now (today's chapter, today's tasks with
  their tick boxes, anything not finished, the other track's card, then the calendar and the plan bar;
  the timetable has no tab of its own). On a day with no chapter Home says so and names the next chapter
  and its date; it does not offer to read ahead. *Learn*: where are the notes (subjects, search, Starred,
  Import a Word file), with a *Practise* button at the top that opens every exercise. *Progress*: how am I
  doing (figures only). Weak chapters are listed on Progress and as the *Needs review* filter on Learn, by
  the same rule (latest score below 70%).
- **Up to five tests in a chapter.** The Practice tab of a chapter has the test that comes with it, and a
  card that lets AI write the next one from the chapter notes (20 questions, with your own Gemini or Groq
  key): *Key ideas*, *New situations*, *Tricky cases*, *Full revision*. Each request lists the questions
  the chapter already has so they are not repeated. The ⋯ on a test views or downloads its questions; on a
  test written by AI it can also review them or write new ones. These tests are saved like any other set
  (on the device, in the cloud and in backups), and their questions take part in mixed tests, missed
  questions and Quick revision.
- **No flashcards.** Flashcards and Quick cards are no longer shown anywhere, including the Android widget
  and app shortcut. What was recorded about cards stays in storage.
- **Undo.** Ticking, un-ticking or moving a task shows *Undo* for a few seconds. It takes back only what
  that one action changed, so a change that arrived from another device in between is kept.
- **After a test on several chapters**, the mistakes are grouped by chapter, each with a *Revise* button.
- **Topics to revisit.** A wrong answer shows *Revisit: <section>*, which opens that part of the chapter
  notes over the question. The result lists the parts of the notes the wrong answers came from, most
  missed first, and can open the chapter at that part. The part is found by matching the wording of the
  question, the right answer and the explanation against each section of the notes, so it is a
  suggestion and can point to a neighbouring section.
- **Accessibility.** Calendar days carry a small mark as well as a colour, dialogs keep keyboard focus
  inside and return it when closed, short messages are announced to screen readers, and tests written
  by AI say that AI can get a question wrong.
- **Appearance** (Account) sets the theme (Auto, which follows the phone, Light, Sepia, Black & white,
  Dark), the font, the text size (90% to 135%), the line spacing and line width of the notes, and the
  contrast (Soft, Standard, High), for the whole app on this device. The eight fonts are in `www/fonts`;
  each file is fetched only when its font is used. All are under the SIL Open Font License 1.1, and the
  licence texts are in `www/fonts/licenses`.
- **GK no longer has Explain it or the News diary.** Their timetable tasks are gone too. Questions and
  diary entries written earlier stay in storage, in the cloud and in backups; they are just not shown.
- **Links from the Android widget, shortcuts and the read-aloud notice** use `gkhub://`. Both sides follow
  them, and a link to a chapter of the other side switches side.

### Bringing in progress from the old Tech Project Manager app

The old app keeps its progress in its own Firebase project, so it has to be copied once:

1. In the old app (website or Android), sign in and tap **Sync now**.
2. In this app, switch to **Tech** > **Account** > **Bring in old progress**.
3. Sign in with the account of the old app. In the Android app use the email and its app password.

Scores, question sets, notes, stars, missed questions and timetable ticks are added to what is on the
device, then saved in this app's account. The old app and its cloud data are only read, never changed.

If you used the old *website* in the same browser, its progress is already there: the Tech side reads the
same saved data.

## Changing things

- **The app:** edit the files in `www/` and push. Version numbers go up by themselves.
- **Which part is which:**
  - `www/index.html`: the first `<script>` is the loader that picks the side, loads its files, starts it and
    switches sides, with the wording of the reminders; the styles are the shared ones, and `hub-switch` styles
    the switch; `hub-shell-tech` and `hub-shell-gk` are each side's page frame; the last script draws the switch;
  - `www/app/tech.js` is the Tech app and `www/app/gk.js` is GK Hub;
  - `www/app/tech.json` and `www/app/gk.json` hold each side's data. Every entry is one block, on a line of its own:
    those named `tech-…` belong to Tech (`tech-topics`, `tech-plandata`, `tech-builtin`), the others to GK;
  - `www/app/<side>-base.css` and `www/app/<side>-plus.css` are each side's own styles. The first is applied
    before the shared styles in `index.html`, the second after them.
- **After adding or renaming a file in `www/app/`:** list it in `APP` at the top of `www/sw.js`, so the website
  keeps a copy for offline use.
- **Tech chapter notes:** edit the chapter's file in `www/data/ch/` and the same chapter inside `all.json`,
  then change `CH_VER` in `www/app/tech.js`, and the same value after `all.json?v=` in `www/index.html`, to any
  new value so that browsers fetch the new copy.
- **Colours and look:** in `www/app/gk-plus.css` and `www/app/tech-plus.css`, search for `modern-ui`. Each side has its own; the first lines hold every colour, for light and dark mode.
- **Reminder wording:** `remindText` is in the loader and, as a copy, in `www/sw.js`. Change both.
- **Icon:** `design/icon.svg` is the drawing. The PNG sizes in `www/icons/` and in
  `android/app/src/main/res/` (launcher icons, splash screens, `ic_launcher_foreground.xml`) were made from it.
- **Backup files** still carry the marker `GK Hub` inside and are saved under `Documents/GKHub` on the phone,
  so that backups made before the rename keep restoring. Do not change either.
- **Building on your computer:** `npm ci`, `npx cap sync android`, then open `android/` in Android Studio.
