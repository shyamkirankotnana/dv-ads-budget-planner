import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

function bindJumps(scrollTo) {
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      scrollTo(target);
    });
  });
}

export function initMotion(reduced) {
  if (reduced) {
    bindJumps((t) => t.scrollIntoView());
    return;
  }

  const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  bindJumps((t) => lenis.scrollTo(t, { offset: -8 }));

  gsap.from('.hero-copy > *', { y: 40, opacity: 0, scale: 0.9, duration: 0.8, stagger: 0.12, ease: 'back.out(1.8)' });
  gsap.from('.logo-sticker', { y: -40, rotation: -12, opacity: 0, duration: 0.7, ease: 'back.out(2)' });

  document.querySelectorAll('[data-speed]').forEach((el) => {
    const speed = Number(el.dataset.speed);
    gsap.to(el, {
      y: () => speed * 220,
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
    });
  });

  const popIn = (selector, opts = {}) => {
    const els = gsap.utils.toArray(selector);
    if (!els.length) return;
    gsap.set(els, { opacity: 0, y: 40, scale: 0.92 });
    ScrollTrigger.batch(els, {
      start: 'top 90%',
      once: true,
      onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, scale: 1, duration: 0.6, stagger: 0.1, ease: 'back.out(1.7)', overwrite: true, ...opts }),
    });
  };

  popIn('.reveal');
  popIn('.metric');
  popIn('.cash-card, .whatif-strip, .ramp-card');
  popIn('.preset', { stagger: 0.06 });

  const mm = gsap.matchMedia();
  mm.add('(min-width: 960px)', () => {
    const story = document.querySelector('#story');
    const track = document.querySelector('#story-track');
    const inner = story.querySelector('.story-inner');
    story.classList.add('is-pinned');
    const distance = () => Math.max(0, track.scrollWidth - inner.clientWidth + 64);
    gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: { trigger: story, start: 'top top', end: () => `+=${distance() + 200}`, pin: true, scrub: 1, invalidateOnRefresh: true },
    });
    return () => story.classList.remove('is-pinned');
  });
  mm.add('(max-width: 959px)', () => {
    popIn('.story-panel');
  });

  window.addEventListener('load', () => ScrollTrigger.refresh());
}
