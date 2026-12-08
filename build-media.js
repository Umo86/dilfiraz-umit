// Runs on Cloudflare Pages at each deploy: lists the media folder into media.json
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'media');
const exts = /\.(jpe?g|png|gif|webp|avif|heic|mp4|webm|mov|m4v)$/i;

const files = fs.existsSync(dir)
  ? fs.readdirSync(dir)
      .filter(f => exts.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  : [];

fs.writeFileSync(path.join(__dirname, 'media.json'), JSON.stringify(files, null, 2));
console.log(`media.json written with ${files.length} files`);
