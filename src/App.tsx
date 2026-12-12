import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { HashRouter, Route, Routes, Navigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import type { House } from './lib/types';
import { HouseProvider } from './lib/house';
import { AuthPage } from './pages/Auth';
import { HouseSelect } from './pages/HouseSelect';
import { Layout, MorePage } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { CalendarPage } from './pages/Calendar';
import { ExpensesPage } from './pages/Expenses';
import { SummaryPage } from './pages/Summary';
import { ItemsPage } from './pages/Items';
import { PetsPage } from './pages/Pets';
import { AssetsPage } from './pages/Assets';
import { CashflowPage } from './pages/Cashflow';
import { MembersPage } from './pages/Members';
import { DialogProvider } from './components/dialog';
import { LoansPage } from './pages/Loans';
import { SettlePage } from './pages/Settle';
import { PropDetailPage, PropsPage } from './pages/Props';
import { PinGate } from './components/Pin';
import { Mascot } from './components/Mascot';
import { applyReduceMotion, applyTextSize } from './lib/prefs';

applyTextSize();
applyReduceMotion();

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [house, setHouse] = useState<House | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) setHouse(null); });
    return () => data.subscription.unsubscribe();
  }, []);
  // Clean the ?code= left in the URL after a magic-link / OAuth sign-in
  useEffect(() => {
    const dirty = window.location.search.includes('code=') || /access_token=|error=/.test(window.location.hash);
    if (dirty && session !== undefined) window.history.replaceState(null, '', window.location.pathname);
  }, [session]);

  if (session === undefined) return <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}><Mascot size={110} bob /><p className="m" style={{ fontSize: 18 }}>กำลังเปิดบ้าน…</p></div>;
  return <DialogProvider>{session && <PinGate key={session.user.id} session={session} />}{!session ? <AuthPage /> : !house ? <HouseSelect session={session} onPick={(h) => { localStorage.setItem('hm_house', h.id); setHouse(h); }} /> : (
    <HouseProvider key={house.id} session={session} house={house} onSwitch={() => { localStorage.removeItem('hm_house'); setHouse(null); }}>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="expenses" element={<ExpensesPage />} />
            <Route path="summary" element={<SummaryPage />} />
            <Route path="loans" element={<LoansPage />} />
            <Route path="settle" element={<SettlePage />} />
            <Route path="props" element={<PropsPage />} />
            <Route path="props/:id" element={<PropDetailPage />} />
            <Route path="installments" element={<Navigate to="/expenses?tab=installment" replace />} />
            <Route path="cashflow" element={<CashflowPage />} />
            <Route path="maint" element={<Navigate to="/assets" replace />} />
            <Route path="clean" element={<ItemsPage key="clean" module="clean" />} />
            <Route path="plans" element={<ItemsPage key="plan" module="plan" />} />
            <Route path="pets" element={<PetsPage />} />
            <Route path="assets" element={<AssetsPage />} />
            <Route path="members" element={<MembersPage />} />
            <Route path="more" element={<MorePage />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Route>
        </Routes>
      </HashRouter>
    </HouseProvider>
  )}</DialogProvider>;
}
