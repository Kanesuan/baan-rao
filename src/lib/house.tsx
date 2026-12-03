import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { House, Member } from './types';

interface Ctx {
  session: Session;
  userId: string;
  house: House;
  members: Member[];
  active: Member[];
  me: Member;
  isOwner: boolean;
  nameOf: (id: string | null | undefined) => string;
  reloadHouse: () => Promise<void>;
  switchHouse: () => void;
  toast: (msg: string) => void;
}
const HouseCtx = createContext<Ctx | null>(null);
export const useHouse = () => { const c = useContext(HouseCtx); if (!c) throw new Error('no house'); return c; };

export function HouseProvider({ session, house: initial, onSwitch, children }: { session: Session; house: House; onSwitch: () => void; children: ReactNode }) {
  const [house, setHouse] = useState(initial);
  const [members, setMembers] = useState<Member[]>([]);
  const [msg, setMsg] = useState('');
  const userId = session.user.id;

  const reloadHouse = useCallback(async () => {
    const [h, m] = await Promise.all([
      supabase.from('hm_houses').select('id,name,owner_id,require_approval,sms_rules,created_at').eq('id', initial.id).single(),
      supabase.from('hm_members').select('*').eq('house_id', initial.id).order('created_at'),
    ]);
    if (h.data) setHouse(h.data as House);
    if (m.data) setMembers(m.data as Member[]);
  }, [initial.id]);
  useEffect(() => { void reloadHouse(); }, [reloadHouse]);

  const toast = useCallback((t: string) => { setMsg(t); window.setTimeout(() => setMsg(''), 3800); }, []);
  const active = members.filter((m) => m.status === 'active');
  const me = members.find((m) => m.user_id === userId) ?? { house_id: house.id, user_id: userId, role: 'member', status: 'active', display_name: 'ฉัน', sms_enabled: true, created_at: '' } as Member;
  const nameOf = (id: string | null | undefined) => (id ? members.find((m) => m.user_id === id)?.display_name ?? 'สมาชิก' : '—');

  return (
    <HouseCtx.Provider value={{ session, userId, house, members, active, me, isOwner: me.role === 'owner', nameOf, reloadHouse, switchHouse: onSwitch, toast }}>
      {children}
      {msg && <div className="toast" role="status"><span style={{ width: 28, height: 28, borderRadius: "50%", background: "#F2B441", color: "#1F1D1A", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, flex: "none" }}>✓</span>{msg}</div>}
    </HouseCtx.Provider>
  );
}

/** Load rows of one table for the current house; returns [rows, reload, loading]. */
export function useRows<T>(table: string, opts: { order?: string; asc?: boolean; filter?: (q: any) => any; scope?: 'house' | 'user' } = {}) {
  const { house, userId } = useHouse();
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const { order, asc = true, filter, scope = 'house' } = opts;
  const reload = useCallback(async () => {
    let q: any = supabase.from(table).select('*');
    q = scope === 'house' ? q.eq('house_id', house.id) : q.eq('user_id', userId);
    if (filter) q = filter(q);
    if (order) q = q.order(order, { ascending: asc });
    const { data } = await q;
    setRows((data ?? []) as T[]);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, house.id, userId, order, asc, scope]);
  useEffect(() => { void reload(); }, [reload]);
  return [rows, reload, loading] as const;
}
