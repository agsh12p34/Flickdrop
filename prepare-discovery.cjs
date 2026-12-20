// Publish the existing app AND the signalling functions on this Netlify project.
// GitHub Pages can continue hosting the same website independently.
const fs = require('node:fs');
fs.mkdirSync('discovery-functions', {recursive:true});
for (const name of ['discovery.mjs','cleanup.mjs'])
  fs.copyFileSync(name, 'discovery-functions/'+name);
fs.mkdirSync('discovery-public', {recursive:true});
for (const name of ['index.html','icon.png','app.webmanifest','sw.js'])
  fs.copyFileSync(name, 'discovery-public/'+name);
console.log('FlickDrop app and connection-signalling functions prepared');
