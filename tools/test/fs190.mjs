// auto fullscreen: is it asked for on the first click in a browser, not on phones, not when switched off? (the call is spied on; headless has no screen)
import { chromium } from 'playwright';
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--allow-file-access-from-files'] });
await Promise.all([['pc', {}], ['off', { autoFs: false }], ['phone', { m: 1 }]].map(async ([n, o]) => {
  const pg = await (await br.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  await pg.addInitScript(o => { window.__fs = 0; Element.prototype.requestFullscreen = function () { window.__fs++; return Promise.resolve(); }; if (o.m) window.__forceTouch = true; localStorage.setItem('gdbd_settings', JSON.stringify({ quality: 'potato', name: 'T', lb: false, ...(o.autoFs === false ? { autoFs: false } : {}) })); localStorage.setItem('gdbd_profile', JSON.stringify({ seen: { intro: true, help: true, tut: true }, stats: { matches: 3 } })); window.__nbMqtt = ['ws://127.0.0.1:1']; }, o);
  await pg.goto('file:///home/user/granny-x-dbd/GrannyDBD.html', { waitUntil: 'commit' }); await pg.waitForFunction(() => window.__nb, null, { timeout: 70000 }); const a = await pg.evaluate(() => window.__fs); await pg.mouse.click(320, 180); await pg.waitForTimeout(400); console.log(n, 'before', a, 'after a click', await pg.evaluate(() => window.__fs));
}));
await br.close();
