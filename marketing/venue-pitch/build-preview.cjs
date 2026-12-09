/* Builds preview.html (a local look at the email with its images) from email.md.
 * Run: node marketing/venue-pitch/build-preview.cjs */
const fs = require('node:fs');
const path = require('node:path');

const md = fs.readFileSync(path.join(__dirname, 'email.md'), 'utf8');
const subject = md.match(/^1\. \*\*(.+?)\*\*/m)[1];
const body = md.split('## Email')[1].split('\n---')[0].trim();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]/g, '<mark>[$1]</mark>');

const html = body.split(/\n{2,}/).map((block) => {
  const img = block.match(/^\[Insert screenshot (\S+)\]$/);
  if (img) return `<img src="screenshots/${img[1]}" alt="" width="300" style="display:block;margin:8px 0 18px;border:1px solid #e4e4e7;border-radius:10px">`;
  return `<p>${block.split('\n').map(inline).join('<br>')}</p>`;
}).join('\n');

fs.writeFileSync(path.join(__dirname, 'preview.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Venue pitch preview</title>
<style>
body{margin:0;background:#f6f6f7;font:15px/1.55 Arial,Helvetica,sans-serif;color:#202124}
.wrap{max-width:640px;margin:24px auto;background:#fff;border:1px solid #e4e4e7;border-radius:8px;padding:24px 28px}
.meta{color:#5f6368;font-size:13px;border-bottom:1px solid #eee;padding-bottom:12px;margin-bottom:16px}
h1{font-size:20px;font-weight:600;margin:0 0 8px} mark{background:#fde68a;padding:0 2px} p{margin:0 0 14px}
</style></head><body><div class="wrap">
<div class="meta"><h1>${inline(subject)}</h1>To: [Owner email] · From: [Your name]<br><em>Local preview only, built from email.md: placeholders are highlighted. Images are inline at about 300 px.</em></div>
${html}
</div></body></html>
`);
console.log('preview.html written');
