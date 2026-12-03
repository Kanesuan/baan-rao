import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Mascot, type Mood } from './Mascot';

/** In-app confirm / prompt dialogs. Browser prompt() and confirm() are small, unstyled and
 * confusing on phones (and look like warnings), so every question goes through here. */
type Ask = { title: string; message?: string; ok?: string; cancel?: string; danger?: boolean; mood?: Mood; input?: { label: string; value?: string; type?: string; placeholder?: string; inputMode?: 'numeric' | 'decimal' | 'text' } };
interface Ctx { confirm: (a: Ask) => Promise<boolean>; prompt: (a: Ask) => Promise<string | null> }
const DialogCtx = createContext<Ctx | null>(null);
export const useDialog = () => { const c = useContext(DialogCtx); if (!c) throw new Error('no dialog'); return c; };

export function DialogProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [val, setVal] = useState('');
  const resolver = useRef<(v: string | boolean | null) => void>();
  const open = useCallback((a: Ask) => new Promise<string | boolean | null>((res) => { resolver.current = res; setVal(a.input?.value ?? ''); setAsk(a); }), []);
  const close = (v: string | boolean | null) => { setAsk(null); resolver.current?.(v); };
  const ctx: Ctx = {
    confirm: (a) => open(a).then((v) => v === true),
    prompt: (a) => open({ ...a, input: a.input ?? { label: '' } }).then((v) => (typeof v === 'string' ? v : null)),
  };
  return (
    <DialogCtx.Provider value={ctx}>
      {children}
      {ask && (
        <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(ask.input ? null : false); }}>
          <form className="modal" role="alertdialog" aria-modal="true" aria-label={ask.title} style={{ maxWidth: 460, alignItems: 'center', textAlign: 'center' }}
            onSubmit={(e) => { e.preventDefault(); close(ask.input ? val : true); }}>
            <Mascot mood={ask.mood ?? (ask.danger ? 'oops' : 'think')} size={84} />
            <h2 style={{ fontSize: 22 }}>{ask.title}</h2>
            {ask.message && <p className="m" style={{ fontSize: 16 }}>{ask.message}</p>}
            {ask.input && (
              <label className="field" style={{ width: '100%', textAlign: 'left' }}>{ask.input.label}
                <input autoFocus type={ask.input.type ?? 'text'} inputMode={ask.input.inputMode} placeholder={ask.input.placeholder} value={val} onChange={(e) => setVal(e.target.value)} />
              </label>
            )}
            <div className="row" style={{ width: '100%', flexDirection: 'column-reverse', gap: 10 }}>
              <button type="button" className="btn lg block" onClick={() => close(ask.input ? null : false)}>{ask.cancel ?? 'ยกเลิก'}</button>
              <button className={`btn lg block ${ask.danger ? 'danger solid' : 'pr'}`} autoFocus={!ask.input}>{ask.ok ?? 'ตกลง'}</button>
            </div>
          </form>
        </div>
      )}
    </DialogCtx.Provider>
  );
}
