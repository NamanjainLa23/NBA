// Turns the downloaded Rocketbox files into public/people/.
// Needs the dev server running, Chrome, and puppeteer-core:
//   node tools/convert.mjs <download-dir> [inspect]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const puppeteer = createRequire(process.env.PUPPETEER_FROM ?? import.meta.url)('puppeteer-core');
const [, , dir, mode] = process.argv;
const url = process.env.URL ?? 'http://localhost:5179';
const out = new URL('../public/people/', import.meta.url).pathname;

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true, protocolTimeout: 900000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.setRequestInterception(true);
page.on('request', (r) => {
  const at = new URL(r.url()).pathname;
  if (!at.startsWith('/_dl/')) return r.continue();
  const file = path.join(dir, at.slice(5));
  if (!file.startsWith(path.resolve(dir)) || !fs.existsSync(file)) return r.respond({ status: 404, body: '' });
  r.respond({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(file) });
});
await page.goto(`${url}/tools/convert.html`);
await page.waitForFunction('window.ready');

if (mode === 'inspect') console.log(await page.evaluate(() => window.inspect('Male_Adult_01')));
else {
  fs.mkdirSync(out, { recursive: true });
  for (const line of fs.readFileSync(path.join(dir, 'avatars/ids.txt'), 'utf8').trim().split('\n')) {
    const name = line.split(' ')[0];
    const glb = await page.evaluate((n) => window.avatar(n), name);
    fs.writeFileSync(path.join(out, `${name}.glb`), Buffer.from(glb, 'base64'));
    console.log(name, (fs.statSync(path.join(out, `${name}.glb`)).size / 1e6).toFixed(2), 'MB');
  }
  const clips = fs.readdirSync(path.join(dir, 'anims')).filter((f) => f.endsWith('.fbx')).map((f) => f.slice(0, -4));
  fs.writeFileSync(path.join(out, 'anims.json'), await page.evaluate((c) => window.clips(c), clips));
  console.log('clips', clips.length);
}
await browser.close();
