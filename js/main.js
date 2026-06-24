import { initHero } from './hero.js';
import { initStack } from './stack.js';
import { initAsync } from './async.js';
import { initNotify } from './notify.js';
import { initLatest } from './latest.js';

/* --- mount 3D scenes ------------------------------------------------- */
initHero(document.getElementById('hero-canvas'));
initStack(document.getElementById('stack-canvas'));
initAsync(document.getElementById('async-canvas'));
initNotify(document.getElementById('notify-canvas'));
initLatest(document.getElementById('latest-canvas'));

/* --- scroll reveal ---------------------------------------------------- */
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (e.isIntersecting) {
      e.target.classList.add('visible');
      revealObserver.unobserve(e.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

/* --- nav: highlight active section + translucent bar on scroll --------- */
const nav = document.querySelector('.nav');
const navLinks = [...document.querySelectorAll('.nav a[href^="#"]')];
const sections = navLinks
  .map((a) => document.querySelector(a.getAttribute('href')))
  .filter(Boolean);

const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    navLinks.forEach((a) =>
      a.classList.toggle('active', a.getAttribute('href') === `#${e.target.id}`));
  });
}, { rootMargin: '-35% 0px -55% 0px' });
sections.forEach((s) => sectionObserver.observe(s));

window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 24);
}, { passive: true });

/* --- async pipeline step sync ------------------------------------------ */
const steps = [...document.querySelectorAll('.pipeline-step')];
window.addEventListener('pipeline:stage', (e) => {
  steps.forEach((el) => {
    el.classList.toggle('active', Number(el.dataset.stage) === e.detail);
  });
});

/* --- tiny python syntax highlighter -------------------------------------- */
const PY_RE = new RegExp(
  [
    '(#.*$)',                                                   // 1 comment
    '("""[\\s\\S]*?"""|"[^"\\n]*"|\'[^\'\\n]*\')',              // 2 string
    '\\b(import|from|as|async|await|def|return|try|except|finally|raise|with|for|in|while|if|elif|else|class|pass|lambda|not|and|or)\\b', // 3 keyword
    '\\b(True|False|None|print|self)\\b',                       // 4 builtin
    '\\b(\\d[\\d_.]*)\\b',                                      // 5 number
  ].join('|'),
  'gm',
);

document.querySelectorAll('pre code.lang-python').forEach((block) => {
  const escaped = block.textContent
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  block.innerHTML = escaped.replace(PY_RE, (m, com, str, kw, builtin, num) => {
    if (com) return `<span class="tok-com">${com}</span>`;
    if (str) return `<span class="tok-str">${str}</span>`;
    if (kw) return `<span class="tok-kw">${kw}</span>`;
    if (builtin) return `<span class="tok-bi">${builtin}</span>`;
    if (num) return `<span class="tok-num">${num}</span>`;
    return m;
  });
});

/* --- footer year ------------------------------------------------------------ */
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();
