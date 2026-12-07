# SMARTINFRA — Campus Maintenance (ELP 3)

**Report it. Assign it. Resolve it.**
A student project at Woxsen University by Harsha Vardhan, Revan Sabbidi, Akshay and Mahith, guided by Dr. Veeresh Biradar.

What's new in ELP 3:

- **Campus-only sign-in.** Only verified `@woxsen.edu.in` emails can get in. Everyone else is blocked by the database rules, not just by the page.
- **Shared live database.** A complaint reported on a phone appears instantly on the maintenance staff's screen.
- **Real QR stickers.** Scanning a room sticker opens SMARTINFRA with the building, floor and room filled in.

---

## Quick start: live in 5 minutes (demo mode)
Until Firebase is connected, the site runs in **demo mode**. Sign-in is simulated, data stays on each phone, and a strip at the top says "Demo mode".
1. **github.com** → sign in → **New repository** → name `smartinfra` → **Public** → **Create repository**.
2. Click **uploading an existing file** → drag in **all the files from this folder** → **Commit changes**.
3. **Settings → Pages** → **Deploy from a branch** → **main** / **(root)** → **Save**.
4. After 1–2 minutes the site is live at `https://YOUR-USERNAME.github.io/smartinfra/`.
   The poster QR opens `https://YOUR-USERNAME.github.io/smartinfra/?b=Law+Block&f=Ground+floor`, which fills in **Law Block · Ground floor**.

For the real Woxsen-only login, follow the full setup below (Steps 2–4). Demo mode switches off by itself once `config.js` has your Firebase keys.

---

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The website |
| `config.js` | **The only file you edit** — Firebase keys, buildings, QR rooms, notices |
| `firebase.js` | Connection to Firebase (don't edit) |
| `demo.js` | Demo mode, used until Firebase is connected (don't edit) |
| `firestore.rules` | Security rules — paste into Firebase |
| `qr.html`, `qr-lib.js` | Printable QR stickers |
| `campus.jpg` | Login page photo |

---

## Setup (about 20 minutes, no coding)

### Step 1 — Put the website on GitHub
1. Sign in at **github.com** → **New repository** → name it `smartinfra` → **Public** → **Create repository**.
2. Click **uploading an existing file**. Drag in **all the files from this folder** (not the folder itself) → **Commit changes**.
3. **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main**, folder **/(root)** → **Save**.
4. Wait 1–2 minutes. Your site is at **`https://YOUR-GITHUB-USERNAME.github.io/smartinfra/`**.

**Add teammates:** **Settings → Collaborators → Add people** → type each teammate's GitHub username. They accept the invite from their email.

### Step 2 — Create the Firebase project (free)
1. Go to **console.firebase.google.com** → sign in with any Google account → **Create a project** → name `smartinfra` → turn **Google Analytics off** → **Create**.
2. **Build → Authentication → Get started → Sign-in method**:
   - **Email/Password** → turn on the **first** switch only → **Save**.
   - (Optional) **Google** → Enable → choose a support email → **Save**. This only helps if Woxsen emails are Google accounts.
3. **Authentication → Settings → Authorized domains → Add domain** → type `YOUR-GITHUB-USERNAME.github.io` → **Add**.
4. **Build → Firestore Database → Create database** → location **asia-south1 (Mumbai)** → **Start in production mode** → **Create**.
5. Open the **Rules** tab → delete everything → paste the whole of `firestore.rules` → **Publish**.

### Step 3 — Connect the website to Firebase
This project is already connected to the Firebase project **SMARTINFRA** (`smartinfra-990ca`) — every value is filled in except the API key:
1. In Firebase: **⚙ Project settings → General** → copy the **Web API Key**.
2. On GitHub, open **`config.js`** → click the **pencil (Edit)** → replace `PASTE_API_KEY_HERE` with the key (keep the quotes) → **Commit changes**.
3. Wait about a minute and reload the site. The "Demo mode" strip disappears and real sign-in is on.

(For a different Firebase project: **Your apps → Web (`</>`)** → register an app and copy all the `firebaseConfig` values into `config.js`.)

> These keys are meant to be public. Security comes from the Firestore rules (only verified Woxsen emails get in).

### Step 4 — Choose who is maintenance staff
Everyone who signs in is a **student** by default. Staff are listed in two places. Keep the two lists the same:
1. **`config.js`** → `staffEmails` (edit on GitHub → **Commit changes**).
2. **`firestore.rules`** → the list inside `isStaff()` → paste the file into **Firestore → Rules** again → **Publish**.

Staff right now: **Prof. Veeresh Biradar** (`veeresh.biradar@woxsen.edu.in`) and **Harsha Vardhan** (`harsha.vardhan@woxsen.edu.in`). Use lowercase emails.

(Another way: in **Firestore Database → Data**, add a document `staff/<their email>` with a field `role` = `maintenance`.)

Staff see the Maintenance portal and can tap **Switch to student view** to report issues themselves.

### Step 5 — Print the QR stickers
Open **`https://YOUR-GITHUB-USERNAME.github.io/smartinfra/qr.html`** from the live link.
- **Law Block · Ground floor**, **Tower 5 · Room 616** and **SOT Block · Room F302** are ready → **Download PNG** or **Print**.
- Need another room? Use **Make a sticker for another room** on the same page, or add it to `qrLocations` in `config.js`.

### Step 6 — Try it
1. Open the site on your phone → **Create account** with your Woxsen email and a password.
2. Open the verification email (check **Spam**) → tap the link → come back → **I've verified — continue**.
3. Scan a sticker with the phone camera → report a problem.
4. On a laptop, sign in with a **staff** email → the complaint is already on the **Task board**.

---

## Demo plan for the review
1. A student scans the **Tower 5 · Room 616** sticker on their phone, signs in and reports an issue.
2. On the projector, the staff account shows it arriving live on the Task board → **Start work** → **Mark as resolved**.
3. The student gets a notification on their phone → rates the fix → it closes.
4. Show that a non-Woxsen email (e.g. Gmail) is blocked.

---

## Troubleshooting
| Problem | Fix |
|---|---|
| No verification email | Check Spam/Junk. University mail filters may hold mail from `noreply@...firebaseapp.com`. Tap **Resend email**. |
| "This website address isn't approved in Firebase" | Step 2.3 — add `YOUR-USERNAME.github.io` to Authorized domains. |
| "The database refused access" | Publish the rules (Step 2.5), and make sure the email is verified. For staff, check the email is in both staff lists (`config.js` and `firestore.rules`) and that the rules were published again. |
| "Firebase isn't connected yet" | Fill in `config.js` (Step 3). |
| A change doesn't show | GitHub Pages takes 1–2 minutes. Refresh the page. |
| "Scan QR" inside the app shows a message | In-page scanning works in Chrome on Android. On iPhone and other browsers, scan the sticker with the **camera app**, which opens the site with the room filled in. |

## Free-plan limits
- 1,000 verification emails per day.
- Firestore free daily quota (50,000 reads and 20,000 writes per day) — plenty for a class demo.
- Photos are shrunk and stored with the complaint. For videos, only the file name is saved.
