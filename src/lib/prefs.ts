/** Reader preferences kept on this device. */
export const TEXT_SIZES = [
  { key: 'm', label: 'ปกติ', zoom: 1 },
  { key: 'l', label: 'ใหญ่', zoom: 1.12 },
  { key: 'xl', label: 'ใหญ่มาก', zoom: 1.26 },
] as const;
export type TextSize = (typeof TEXT_SIZES)[number]['key'];

export function getTextSize(): TextSize {
  try { return (localStorage.getItem('hm_text') as TextSize) || 'l'; } catch { return 'l'; }
}
export function applyTextSize(k: TextSize = getTextSize()) {
  const z = TEXT_SIZES.find((t) => t.key === k)?.zoom ?? 1.12;
  // zoom scales every inline size too; supported by all current browsers
  (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = String(z);
  try { localStorage.setItem('hm_text', k); } catch { /* private mode */ }
}

export function seen(key: string) { try { return localStorage.getItem('hm_seen_' + key) === '1'; } catch { return false; } }
export function markSeen(key: string, v = true) { try { if (v) localStorage.setItem('hm_seen_' + key, '1'); else localStorage.removeItem('hm_seen_' + key); } catch { /* ignore */ } }

/** "ลดภาพเคลื่อนไหว": some people feel dizzy with motion; remembered on this device. */
export function getReduceMotion() { try { return localStorage.getItem('hm_motion') === 'reduce'; } catch { return false; } }
export function applyReduceMotion(on: boolean = getReduceMotion()) {
  if (on) document.documentElement.dataset.motion = 'reduce'; else delete document.documentElement.dataset.motion;
  try { localStorage.setItem('hm_motion', on ? 'reduce' : 'full'); } catch { /* ignore */ }
}
