// Runs before each deploy: copies the media folder into public/media
// and writes public/media.json listing the professional photos and videos.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, 'media');
const out = path.join(__dirname, 'public', 'media');
const exts = /\.(jpe?g|png|gif|webp|avif|heic|mp4|webm|mov|m4v)$/i;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const files = fs.existsSync(src)
  ? fs.readdirSync(src)
      .filter(f => exts.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  : [];

for (const f of files) fs.copyFileSync(path.join(src, f), path.join(out, f));
fs.writeFileSync(path.join(__dirname, 'public', 'media.json'), JSON.stringify(files, null, 2));
console.log(`Copied ${files.length} media files and wrote public/media.json`);
