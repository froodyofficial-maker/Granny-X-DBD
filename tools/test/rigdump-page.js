import * as THREE from 'three';
import { makeKiller, animate, setDetail } from './js/models.js';
import { loadGranny, loadGrandpa, loadSlendrina, loadNosferatu, loadAngeline, loadFather } from './js/grannyGlb.js';
window.setup = async () => { await Promise.all([loadGranny(), loadGrandpa(), loadSlendrina(), loadNosferatu(), loadAngeline(), loadFather()]); setDetail('high');
  for (const k of ['granny', 'grandpa', 'slendrina', 'angeline', 'nosferatu', 'father']) { const K = makeKiller(k, {}), sc = new THREE.Scene(); sc.add(K.root); for (let i = 0; i < 40; i++) animate(K, { anim: 'idle', speed: 0 }, 1 / 30); sc.updateMatrixWorld(true); const o = []; K.root.traverse(b => { if (b.isBone) { const p = b.getWorldPosition(new THREE.Vector3()); if (!/finger|toe|digit|hair|dress|eye|_end|nub/i.test(b.name)) o.push(b.name + '(' + p.toArray().map(v => v.toFixed(2)).join(',') + ')<' + (b.parent.name || '-')); } }); console.error('RIG ' + k + ' j:' + Object.keys(K.j || {}).join(',') + ' n=' + o.length + ' ' + o.slice(0, 46).join(' ')); } };
window.frame = () => 'data:,x,'; window.ready = true;
