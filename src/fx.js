import { animate, utils } from 'animejs';
import { gsap } from 'gsap';

const COLORS = ['#FF3D81', '#FF7A1A', '#FFC93C', '#00C9A7', '#3FA9F5', '#FFF3DC'];
const SVG_NS = 'http://www.w3.org/2000/svg';

export function createFx(reduced) {
  const tickers = new WeakMap();

  function tick(el, value, format) {
    const prev = tickers.get(el);
    if (prev?.anim) prev.anim.pause();
    if (reduced) {
      el.textContent = format(value);
      tickers.set(el, { v: value });
      return;
    }
    const obj = { v: prev ? prev.v : 0 };
    const entry = { v: obj.v };
    entry.anim = animate(obj, {
      v: value,
      duration: 650,
      ease: 'outExpo',
      onUpdate: () => {
        entry.v = obj.v;
        el.textContent = format(obj.v);
      },
      onComplete: () => {
        entry.v = value;
        el.textContent = format(value);
      },
    });
    tickers.set(el, entry);
  }

  function squashOnPress(root) {
    const selector = '.btn, .seg-btn, .mode-key, .preset, .tip-btn';
    root.addEventListener('pointerdown', (e) => {
      const el = e.target.closest(selector);
      if (!el) return;
      el.classList.add('is-pressed');
      if (!reduced) animate(el, { scale: 0.94, duration: 90, ease: 'outQuad' });
      const release = () => {
        el.classList.remove('is-pressed');
        if (!reduced) animate(el, { scale: 1, duration: 700, ease: 'outElastic(1, .45)' });
        window.removeEventListener('pointerup', release);
        window.removeEventListener('pointercancel', release);
      };
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    });
  }

  function slam(el, fromRotate = 0, toRotate = utils.random(-4, 4)) {
    if (reduced) {
      el.style.rotate = `${toRotate}deg`;
      return;
    }
    animate(el, {
      scale: [2.6, 1],
      opacity: [0, 1],
      rotate: [fromRotate - 18, toRotate],
      duration: 650,
      ease: 'outElastic(1, .6)',
    });
  }

  function wiggle(el) {
    if (reduced) return;
    animate(el, { rotate: [-1.5, 2, -3, 1, -1.5], duration: 600, ease: 'inOutSine' });
  }

  function confetti(container) {
    if (reduced) return;
    for (let i = 0; i < 26; i += 1) {
      const bit = document.createElement('span');
      bit.className = 'confetti-bit';
      bit.style.background = COLORS[i % COLORS.length];
      container.appendChild(bit);
      animate(bit, {
        x: utils.random(-160, 200),
        y: [{ to: utils.random(-170, -60), duration: 450, ease: 'outQuad' }, { to: utils.random(120, 260), duration: 800, ease: 'inQuad' }],
        rotate: utils.random(-540, 540),
        opacity: [{ to: 1, duration: 900 }, { to: 0, duration: 350 }],
        onComplete: () => bit.remove(),
      });
    }
  }

  let lastDrop = 0;
  function dropCoins(svg, spend) {
    if (reduced) return;
    const now = performance.now();
    if (now - lastDrop < 380) return;
    lastDrop = now;
    const layer = svg.querySelector('#coins');
    const count = Math.max(3, Math.min(10, Math.round(Math.log10(Math.max(spend, 10)) * 2 - 3)));
    for (let i = 0; i < count; i += 1) {
      const coin = document.createElementNS(SVG_NS, 'g');
      coin.innerHTML = '<circle r="11" fill="#FFC93C" stroke="#170B26" stroke-width="3"/><path d="M-4 -5h8M-4 -1h8M-3 -5c6 0 6 7 0 7l5 6" fill="none" stroke="#170B26" stroke-width="2" stroke-linecap="round"/>';
      layer.appendChild(coin);
      const startX = gsap.utils.random(40, 260);
      gsap.fromTo(
        coin,
        { x: startX, y: -20, rotation: 0, opacity: 1 },
        {
          keyframes: [
            { x: 150 + gsap.utils.random(-50, 50), y: 150, rotation: 120, duration: 0.45, ease: 'power1.in' },
            { x: 150 + gsap.utils.random(-20, 20), y: 300, rotation: 260, duration: 0.35, ease: 'none' },
            { x: 150, y: 345, duration: 0.15, ease: 'none' },
            { x: 150 + gsap.utils.random(-35, 35), y: 430, rotation: 400, duration: 0.3, ease: 'bounce.out' },
            { opacity: 0, duration: 0.2 },
          ],
          delay: i * 0.08,
          onComplete: () => coin.remove(),
        },
      );
    }
    const gear = svg.querySelector('#gear');
    gsap.to(gear, { rotation: '+=120', transformOrigin: '50% 50%', duration: 1, ease: 'power2.out' });
  }

  function fillJar(svg, roas) {
    const h = Math.max(0, Math.min(roas / 4, 1)) * 84;
    const fill = svg.querySelector('#jar-fill');
    const wave = svg.querySelector('#jar-wave');
    const attrs = { y: 456 - h, height: h };
    if (reduced) {
      gsap.set(fill, { attr: attrs });
      gsap.set(wave, { attr: { y: 452 - h }, opacity: h > 2 ? 1 : 0 });
      return;
    }
    gsap.to(fill, { attr: attrs, duration: 0.8, delay: 0.6, ease: 'elastic.out(1, 0.6)' });
    gsap.to(wave, { attr: { y: 452 - h }, opacity: h > 2 ? 1 : 0, duration: 0.8, delay: 0.6, ease: 'elastic.out(1, 0.6)' });
  }

  return { tick, squashOnPress, slam, wiggle, confetti, dropCoins, fillJar };
}
