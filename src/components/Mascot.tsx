/** "น้องบ้าน" — the house character of บ้านเรา. A small, warm house with a face and a leaf
 * sprouting from its chimney. Moods are used for greetings, empty states, success and errors. */
export type Mood = 'happy' | 'wave' | 'think' | 'cheer' | 'oops';

const INK = '#3B2F25';

export function Mascot({ mood = 'happy', size = 96, bob = false, title }: { mood?: Mood; size?: number; bob?: boolean; title?: string }) {
  const eyesInner = mood === 'cheer'
    ? <><path d="M41 70q5-6 10 0" /><path d="M69 70q5-6 10 0" /></>
    : mood === 'think'
      ? <><circle cx="47" cy="67" r="4" fill={INK} stroke="none" /><circle cx="75" cy="67" r="4" fill={INK} stroke="none" /></>
      : <><circle cx="46" cy="70" r="4.2" fill={INK} stroke="none" /><circle cx="74" cy="70" r="4.2" fill={INK} stroke="none" /><circle cx="47.5" cy="68.5" r="1.3" fill="#fff" stroke="none" /><circle cx="75.5" cy="68.5" r="1.3" fill="#fff" stroke="none" /></>;
  const mouth = mood === 'think' ? <circle cx="60" cy="81" r="3" fill={INK} stroke="none" />
    : mood === 'oops' ? <path d="M51 82q3-3 6 0t6 0t6 0" />
      : mood === 'cheer' ? <path d="M50 77q10 12 20 0z" fill="#E86A55" />
        : <path d="M52 78q8 8 16 0" />;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      className={`mascot m-${mood}${bob && mood !== 'cheer' ? ' mascot-bob' : ''}`} fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="60" cy="112" rx="34" ry="4" fill="#000" opacity=".08" stroke="none" />
      {/* leaf sprout */}
      <g className="m-leaf"><path d="M86 22c0-6 3-10 9-12-1 6-4 10-9 12z" fill="#4CA77A" />
      <path d="M86 22c-1-5-4-8-9-9 1 5 4 8 9 9z" fill="#6CC292" /></g>
      {/* chimney */}
      <rect x="79" y="24" width="14" height="22" rx="3" fill="#B84E2A" />
      {/* body */}
      <rect x="22" y="50" width="76" height="58" rx="16" fill="#FFF4E0" />
      {/* roof */}
      <path d="M12 58 60 18l48 40c3 2.5 1 7-3 7H15c-4 0-6-4.5-3-7z" fill="#D9653B" />
      <path d="M30 52 60 28l30 24" stroke="#F08A63" strokeWidth="3" opacity=".8" />
      {/* door */}
      <path d="M52 108V93a8 8 0 0 1 16 0v15" fill="#1E5B4F" />
      <circle cx="64" cy="100" r="1.4" fill="#F2B441" stroke="none" />
      {/* cheeks */}
      <ellipse cx="37" cy="79" rx="5.5" ry="3.5" fill="#F6A38E" opacity=".75" stroke="none" />
      <ellipse cx="83" cy="79" rx="5.5" ry="3.5" fill="#F6A38E" opacity=".75" stroke="none" />
      <g className={mood === 'cheer' ? undefined : 'm-eyes'}>{eyesInner}</g>
      {mouth}
      {mood === 'wave' && <path className="m-arm" d="M98 76c8-2 12-8 12-14m-4 2 4-3 3 4" />}
      {mood === 'cheer' && <><path d="M22 78c-8-3-11-10-10-16" /><path d="M98 78c8-3 11-10 10-16" /><path className="m-spark" d="M10 40l3 3m-3 0 3-3" stroke="#F2B441" /><path className="m-spark" style={{ animationDelay: '.6s' }} d="M108 36l3 3m-3 0 3-3" stroke="#F2B441" /></>}
      {mood === 'think' && <g className="m-bubble"><circle cx="102" cy="44" r="3" fill="#fff" /><circle cx="110" cy="34" r="4.5" fill="#fff" /></g>}
      {mood === 'oops' && <path d="M96 58c-3 4-3 7 0 8s4-3 0-8z" fill="#8FC9F0" strokeWidth="2" />}
    </svg>
  );
}

/** Mascot with a speech bubble — the friendly voice of the app. */
export function Say({ mood = 'happy', children, size = 84 }: { mood?: Mood; children: React.ReactNode; size?: number }) {
  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
      <div style={{ flex: 'none' }}><Mascot mood={mood} size={size} bob /></div>
      <div className="bubble grow" style={{ marginTop: 8 }}>{children}</div>
    </div>
  );
}
