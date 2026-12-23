// bakes the blood atlases once: FRAMES=3 PAGE=bakeblood-page.js OUTDIR=d node render-devlog.mjs, then tools/sfx/bloodimg.py d
import { bloodTex } from './js/xmasworld.js';
window.setup = async () => {}; window.frame = i => { const w = bloodTex('wet'), s = bloodTex('snow'); return [w.map, w.normalMap, s.map][i].image.toDataURL('image/png'); }; window.ready = true;
