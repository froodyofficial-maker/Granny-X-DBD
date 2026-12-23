// does the offline file really decode its sound bank? (menu only)
import { chromium } from 'playwright';
const br = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] }), pg = await br.newPage({ viewport: { width: 480, height: 270 } });
await pg.addInitScript(() => { const P = BaseAudioContext.prototype, d = P.decodeAudioData; window.__dec = [0, 0]; P.decodeAudioData = function (b, ok, no) { return d.call(this, b, x => { window.__dec[0]++; ok && ok(x); }, e => { window.__dec[1]++; no && no(e); }); }; localStorage.setItem('gdbd_settings', JSON.stringify({ quality: 'potato', name: 'T', lb: false })); localStorage.setItem('gdbd_profile', JSON.stringify({ seen: { intro: true, help: true, tut: true } })); window.__nbMqtt = ['ws://127.0.0.1:1']; });
await pg.goto('file:///home/user/granny-x-dbd/GrannyDBD.html', { waitUntil: 'commit' }); await pg.waitForFunction(() => window.__nb, null, { timeout: 60000 }); await pg.mouse.click(200, 130);
await pg.waitForTimeout(12000); console.log('sounds decoded / failed', JSON.stringify(await pg.evaluate(() => window.__dec)));
await br.close();
