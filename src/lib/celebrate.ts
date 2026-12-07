/** A small burst of confetti from a point (default: centre-bottom, where buttons usually are).
 *  Pure DOM + CSS, cleans itself up, and does nothing when the reader prefers less motion. */
const COLORS = ['#D9653B', '#F2B441', '#1E5B4F', '#4CA77A', '#2F6FDE', '#D9487A'];
export function reducedMotion() {
  return document.documentElement.dataset.motion === 'reduce' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function celebrate(from?: { x: number; y: number }) {
  if (typeof document === 'undefined' || reducedMotion()) return;
  const x = from?.x ?? window.innerWidth / 2; const y = from?.y ?? window.innerHeight * 0.7;
  const n = 28;
  for (let i = 0; i < n; i++) {
    const el = document.createElement('span');
    el.className = 'confetti-piece';
    const ang = (Math.PI * 2 * i) / n + Math.random() * 0.4;
    const dist = 90 + Math.random() * 140;
    el.style.left = `${x}px`; el.style.top = `${y}px`;
    el.style.background = COLORS[i % COLORS.length];
    el.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(ang) * dist - 120}px`);
    el.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    el.style.animationDelay = `${Math.random() * 0.08}s`;
    if (i % 3 === 0) { el.style.width = '8px'; el.style.height = '8px'; el.style.borderRadius = '50%'; }
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 1400);
  }
}
