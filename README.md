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

## Hosting (Cloudflare Pages)

Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick `Umo86/dilfiraz-umit`, then:

- Production branch: `main`
- Framework preset: None
- Build command: `node build-media.js`
- Build output directory: `/`

Every upload to the `media` folder triggers a redeploy (about a minute). Add a custom domain under the project's **Custom domains** tab.

Cloudflare Pages also caps each file at 25 MB, so compress long videos first.

## Guest uploads

Anyone can add photos and videos (any size) at `/upload`. They appear under **Family Photos**; files you put in the `media` folder appear under **Professional Photos**. Guest files go into the Cloudflare R2 bucket `dilfiraz-umit-media` and appear in the gallery straight away.

**One-time setup:** Cloudflare dashboard → Workers & Pages → this project → Settings → Bindings → Add → R2 bucket. Variable name `MEDIA_BUCKET`, bucket `dilfiraz-umit-media`. Then redeploy (Deployments → ⋯ → Retry deployment).

**Optional upload code:** Settings → Variables and secrets → add `UPLOAD_CODE` (e.g. `dilumit`). Guests then need that code to upload, which stops strangers posting. Viewing the gallery stays open.

**Removing a guest upload:** R2 → `dilfiraz-umit-media` → `guests/` → delete the file.
