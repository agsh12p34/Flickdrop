// Keep GitHub Pages serving FlickDrop itself; Netlify hosts only discovery.
const fs = require('node:fs');
fs.mkdirSync('discovery-functions', {recursive:true});
for (const name of ['discovery.mjs','cleanup.mjs'])
  fs.copyFileSync(name, 'discovery-functions/'+name);
fs.mkdirSync('discovery-public', {recursive:true});
fs.writeFileSync('discovery-public/index.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>FlickDrop discovery</title><style>body{font:16px system-ui;background:#101928;color:#fff;max-width:560px;padding:40px 24px;margin:auto}a{color:#a5cbff}code{overflow-wrap:anywhere}</style><h1>FlickDrop discovery</h1><p>This is the connection-signalling service, not the file-sharing app.</p><p>Copy this site's <code>.netlify.app</code> address into Nearby settings in FlickDrop, or open the app to use QR pairing.</p><p><a href="https://agsh12p34.github.io/Flickdrop/">Open FlickDrop</a></p></html>`);
console.log('FlickDrop discovery functions prepared');
