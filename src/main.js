import './style.css';
import { runSelfTest } from './selftest.js';
import { createFx } from './fx.js';
import { createPlanner } from './ui.js';
import { initMotion } from './motion.js';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (new URLSearchParams(window.location.search).get('selftest') === '1') {
  const result = runSelfTest();
  const el = document.getElementById('selftest');
  el.textContent = result.message;
  el.hidden = false;
  el.classList.toggle('is-fail', result.failures.length > 0);
  if (result.failures.length) console.error(result.message);
  else console.log(result.message);
}

const fx = createFx(reduced);
fx.squashOnPress(document);
createPlanner({ fx });
initMotion(reduced);
