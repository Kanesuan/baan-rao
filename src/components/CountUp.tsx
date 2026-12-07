import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../lib/celebrate';

/** Numbers roll up to their value (and roll smoothly when they change). */
export function CountUp({ value, format, duration = 700 }: { value: number; format: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (reducedMotion()) { setShown(value); return; }
    const start = performance.now(); const a = from.current; const b = value; let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration); const e = 1 - Math.pow(1 - k, 3);
      const v = a + (b - a) * e; setShown(v); from.current = v;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format(Math.round(shown))}</>;
}
