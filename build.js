const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

const files = [
  ['badar-traders-website.html', 'index.html'],
  ['admin.html', 'admin.html'],
  ['robots.txt', 'robots.txt'],
  ['sitemap.xml', 'sitemap.xml']
];

for (const [src, dest] of files) {
  const srcPath = path.join(ROOT, src);
  const destPath = path.join(PUBLIC_DIR, dest);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source file: ${srcPath}`);
  }
  fs.copyFileSync(srcPath, destPath);
  console.log(`Synced ${src} -> public/${dest}`);
}

const imagesSrc = path.join(ROOT, 'images');
const imagesDest = path.join(PUBLIC_DIR, 'images');
if (fs.existsSync(imagesSrc)) {
  fs.cpSync(imagesSrc, imagesDest, { recursive: true });
  console.log('Synced images/ -> public/images/');
}
