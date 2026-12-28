// 3D checkout when the device can draw it, the plain page when it cannot (or with ?plain).
import { $, lesson } from './core.js';
const plain = async (why) => { if (document.body.dataset.mode === 'plain') return; document.body.dataset.mode = 'plain'; document.body.dataset.why = why;
  $('#game').hidden = true; $('.till').hidden = false; await import('./app.js'); };
const can = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } };
if (new URLSearchParams(location.search).has('plain')) plain('asked');
else if (!can()) plain('no webgl2');
else { lesson(); $('#game').hidden = false; import('./game.js').then((m) => m.start(plain)).catch((e) => { console.warn(e); plain('failed'); }); }
