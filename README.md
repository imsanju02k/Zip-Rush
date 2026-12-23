# Zip Rush

A responsive, installable Zip dot-connect puzzle game with **25,000+ guaranteed-solvable levels**, strict sequential level unlocking, daily 6×6 wall puzzles, free hints, six ribbon gradient themes, synthesized Web Audio chimes, global Firebase leaderboards, and friend challenge sharing. Works smoothly on phones, tablets, and desktops.

## Local Development

```bash
npm install
npm run dev
```

## Build & Type-Check

```bash
npm run lint
npm run build
```

## Go Live on GitHub Pages (with GitHub Actions)

This repository includes `.github/workflows/deploy.yml`.

1. Push this project to your GitHub repository (for example, `Game`).
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Open the **Actions** tab and run **Deploy Zip Rush to GitHub Pages** (or push to `main`).

Your live site will be available at:

`https://<your-username>.github.io/<repo-name>/`

> **Firebase Auth Domain Tip:** If you want Google Sign-In for the global leaderboard on your GitHub Pages URL, add `<your-username>.github.io` under **Firebase Console → Authentication → Settings → Authorized domains**.
