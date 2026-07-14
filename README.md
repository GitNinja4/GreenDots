<div align="center">

# 🟢 GreenDots

**Auto-track your competitive programming solutions and push them to GitHub — without lifting a finger.**

[![Built with TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://react.dev/)
[![Chrome MV3](https://img.shields.io/badge/Chrome-MV3-4285F4?logo=googlechrome)](https://developer.chrome.com/docs/extensions/mv3/)
[![Made by Aditya Anand](https://img.shields.io/badge/made%20by-Aditya%20Anand-22c55e)](https://github.com/GitNinja4)

> Solve a problem → get Accepted → GreenDots automatically pushes it to your GitHub repo with a clean folder structure, a full README, performance stats, and a commit message that tells the whole story.

</div>

---

## ✨ What it does

Every time you solve a problem on **LeetCode**, **GeeksForGeeks**, or **HackerRank** and hit Accepted:

1. GreenDots detects the result automatically (no button click needed)
2. Fetches the full solution code + language + difficulty + topics from the platform API
3. Pushes two files to your GitHub repo:
   - `solution.cpp` (or `.py`, `.java`, etc.) — your actual code
   - `README.md` — problem details, performance stats, and your solution in a code block
4. Updates the repo's root `README.md` with your latest stats, streak, and recently solved problems
5. Shows a Chrome notification confirming the push

**Your repo ends up looking like this:**
```
DSA-Solutions/
  LeetCode/
    Array/
      #001. Two Sum/
        solution.cpp
        README.md
      #003. Longest Substring Without Repeating Characters/
        solution.cpp
        README.md
    Dynamic Programming/
      #005. Longest Palindromic Substring/
        solution.py
        README.md
```

---

## 🖼️ Screenshots

| Popup | Dashboard Overview | Problems Tab |
|-------|-------------------|--------------|
| <img width="502" height="723" alt="image" src="https://github.com/user-attachments/assets/1006c782-6bec-4bd9-9fef-976657e274c3" />
 | <img width="1582" height="875" alt="image" src="https://github.com/user-attachments/assets/b44168b3-ba55-48a9-bb85-ce59a58206b1" />
 | <img width="1576" height="453" alt="image" src="https://github.com/user-attachments/assets/60c1408f-ca1e-43a8-b680-4165561eace8" />
 |

---

## 🛠️ Self-Setup Guide

> This repo does **not** include my OAuth credentials — you need to set up your own in ~10 minutes. Here's exactly how.

### Prerequisites

- Node.js 18+
- A GitHub account
- A Vercel account (free tier is enough)

---

### Step 1 — Fork & clone

```bash
git clone https://github.com/GitNinja4/GreenDots.git
cd greenDots
npm install
```

---

### Step 2 — Create a GitHub OAuth App

1. Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**
2. Fill in:
   - **Application name:** GreenDots (or anything you want)
   - **Homepage URL:** `https://github.com/YOUR_USERNAME/greenDots`
   - **Authorization callback URL:** `https://<your-extension-id>.chromiumapp.org/github`
     *(You'll get the extension ID in Step 4 — use a placeholder for now and update it after)*
3. Click **Register application**
4. Copy the **Client ID** — you'll need it in the next step
5. Click **Generate a new client secret** and copy it — store it safely, you won't see it again

---

### Step 3 — Deploy the token exchange backend

The OAuth `client_secret` must **never** be in the extension. It lives on a Vercel serverless function.

```bash
cd backend
npm install -g vercel
vercel login
vercel
```

Follow the prompts (any project name works). After deploy:

1. Go to **Vercel dashboard → your project → Settings → Environment Variables**
2. Add these three variables:

| Variable | Value |
|----------|-------|
| `GITHUB_CLIENT_ID` | The Client ID from Step 2 |
| `GITHUB_CLIENT_SECRET` | The Client Secret from Step 2 |
| `ALLOWED_EXTENSION_ID` | Your Chrome extension ID (get it in Step 5) |

3. Redeploy: `vercel --prod`

Your endpoint will be: `https://YOUR-PROJECT-NAME.vercel.app/api/github/token`

---

### Step 4 — Configure the extension source

Open `manifest.json` and update the `oauth2.client_id`:

```json
{
  "oauth2": {
    "client_id": "YOUR_GITHUB_OAUTH_APP_CLIENT_ID",
    "scopes": ["repo", "user:email", "read:user"]
  }
}
```

Open `src/services/github/auth.ts` and update the backend URL:

```typescript
const EXCHANGE_ENDPOINT = 'https://YOUR-PROJECT-NAME.vercel.app/api/github/token';
```

Also update the attribution links in `src/services/github/sync.ts` — search for `GitNinja4` and replace with your GitHub username.

---

### Step 5 — Build and load

```bash
npm run build
```

1. Open Chrome → `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** → select the `dist/` folder
4. Copy the **Extension ID** shown on the card (looks like `fgalagfjhbddfoofi...`)

Go back to:
- Your **GitHub OAuth App** → update the callback URL to `https://YOUR_EXTENSION_ID.chromiumapp.org/github`
- Your **Vercel env vars** → set `ALLOWED_EXTENSION_ID` to that ID
- Redeploy: `vercel --prod`

---

### Step 6 — Connect and go

1. Click the GreenDots icon → **Get Started**
2. Click **Connect GitHub** → authorize the app
3. Select or create a repository for your solutions
4. Set a root folder name (default: `DSA-Solutions`)
5. Toggle **Auto-push on accepted submission** — ON

Now open LeetCode, solve a problem, submit, and watch it auto-push to your GitHub. 🚀

---

## 🔧 Tech stack

| Layer | Tech |
|-------|------|
| Extension | Chrome MV3, TypeScript, React 18, Tailwind CSS |
| Build | Vite + CRXJS |
| Storage | IndexedDB (idb), chrome.storage.local |
| Charts | Recharts |
| Backend | Vercel Serverless (Node.js) |
| Auth | GitHub OAuth via chrome.identity |

---

## 📁 Project structure

```
greenDots/
├── src/
│   ├── background/     Service worker (submission detection → GitHub push)
│   ├── content/        Content scripts for each platform
│   ├── platforms/      Platform parsers (LeetCode, GFG, HackerRank)
│   ├── services/
│   │   ├── github/     OAuth auth + GitHub sync service
│   │   ├── ai/         AI features (explain, optimize, flashcards)
│   │   └── notifications/
│   ├── storage/        IndexedDB + chrome.storage wrappers
│   ├── analytics/      Streak, heatmap, goal progress engine
│   ├── popup/          Extension popup UI
│   ├── dashboard/      Full analytics dashboard
│   ├── options/        Settings page
│   └── types/          TypeScript type definitions
├── backend/
│   └── api/github/     Vercel serverless token exchange function
├── assets/             Extension icons
├── manifest.json       Extension manifest (update oauth2.client_id here)
└── vite.config.ts      Build config
```

---

## 🔒 Security

- The `client_secret` lives **only** on your Vercel backend — never in the extension bundle
- `manifest.json` contains only the `client_id`, which is safe to commit (Chrome extensions inherently expose it)
- All tokens are stored in `chrome.storage.local` (sandboxed to the extension)
- No telemetry, no external analytics, no data leaves your machine except to your own GitHub repo

---

## 🤝 Contributing

Issues and PRs welcome. If you add support for a new platform (Codeforces, CodeChef, AtCoder etc.), please open a PR — the parser architecture makes it straightforward.

---

## 📜 License

MIT — do whatever you want, just keep the attribution.

---

<div align="center">
Made with ☕ by <a href="https://github.com/GitNinja4">Aditya Anand</a>
</div>
