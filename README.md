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
