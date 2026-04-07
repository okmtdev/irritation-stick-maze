const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, 'dist');
const SRC = path.join(__dirname, 'src');

// Clean dist
if (fs.existsSync(DIST)) {
  fs.rmSync(DIST, { recursive: true });
}
fs.mkdirSync(DIST, { recursive: true });

// Copy all files from src/ to dist/
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

copyDir(SRC, DIST);

// Inline JS and CSS into a single HTML file for optimal delivery
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(DIST, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(DIST, 'main.js'), 'utf8');

const inlined = html
  .replace('<link rel="stylesheet" href="style.css" />', `<style>\n${css}\n</style>`)
  .replace('<script src="main.js"></script>', `<script>\n${js}\n</script>`);

fs.writeFileSync(path.join(DIST, 'index.html'), inlined);

// Remove separate CSS and JS from dist (they are inlined)
fs.unlinkSync(path.join(DIST, 'style.css'));
fs.unlinkSync(path.join(DIST, 'main.js'));

console.log('Build complete! Output: dist/index.html');
