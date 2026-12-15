# Fit Tank

A phone-first fitness app for getting lean and muscular, with three training areas: **At Home** (bodyweight, small room), **Gym** and **Bouldering**, plus food tracking.

It's an installable web app (PWA) that works offline. All data stays on the device (IndexedDB) and can be exported as a backup file.

## Develop

```bash
npm install
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

`npm run build` type-checks and builds to `dist/` for `/fit-tank/` (GitHub Pages). Set `BASE=/` to build for a domain root.

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes to GitHub Pages. In the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

Font: Barlow Condensed (SIL Open Font License), self-hosted in `public/fonts/`.
