# dilfiraz-umit

Photo and video gallery from Dilfiraz & Umit's engagement.

## Adding photos and videos

1. On GitHub, open the `media` folder in this repo.
2. Click **Add file → Upload files** and drag in your photos (.jpg, .png, .webp, .heic) and videos (.mp4, .mov, .webm).
3. Click **Commit changes**.

The gallery picks them up automatically and shows them in file-name order, so to control the order name them `01.jpg`, `02.jpg`, and so on.

**File size:** GitHub's website accepts files up to 25 MB each. Phone videos are often bigger, so compress them first (e.g. HandBrake, or export at 1080p) or keep clips short.

## Changing the date or wording

Open `index.html` and edit the `SETTINGS` block near the bottom (the date shown under the names), or the text in the header and footer.

## Hosting (Cloudflare Worker)

The site runs as the Cloudflare Worker `dilfiraz-umit` (https://dilfiraz-umit.umitdilfiraz.workers.dev), connected to this repo. Every push to `main` deploys automatically.

- `public/` holds the pages (gallery and `/upload`).
- `media/` holds the professional photos and videos; `build-media.js` copies them into `public/media` at deploy time.
- `src/worker.js` handles guest uploads, which are stored in the R2 bucket `dilfiraz-umit-media`.
- `wrangler.jsonc` is the Worker config.

Cloudflare caps each file in `media/` at 25 MB. Guest uploads have no size limit.

## Guest uploads

Anyone can add photos and videos at `/upload`. They appear under **Family Photos**; files in `media/` appear under **Professional Photos**.

To remove a guest upload: R2 → `dilfiraz-umit-media` → `guests/` → delete the file.
