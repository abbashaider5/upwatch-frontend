import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Activity, Bell, Download, Eye, EyeOff, LayoutDashboard, LogOut, Settings as Cog, Shield } from 'lucide-react';
import { Toaster, toast } from 'sonner';

import { api, useAction, useData } from './api.js';
import { Loading, Logo, Modal, QueryState } from './components.jsx';
import { Dashboard, Incidents } from './monitoring.jsx';
import { SecurityDashboard, SecurityReportPage } from './posture.jsx';
import { Settings } from './settings.jsx';
import { registerWorker, savedDevice } from './push.js';
import './styles.css';

let installPrompt;
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; });
const update = registerWorker(() => toast.info('UpWatch update available', {
  duration: Infinity, action: { label: 'Update', onClick: () => update(true) },
}), () => {});
navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (data?.type === 'UPWATCH_PUSH') toast(data.title, { description: data.body,
    classNames: { toast: 'upwatch-alert-toast', actionButton: 'upwatch-alert-action' },
    action: { label: 'Open', onClick: () => location.assign(data.path) } });
});
const WebsiteDetail = lazy(() => import('./website-detail.jsx').then(module => ({ default: module.WebsiteDetail })));
const sessionKey = ['/auth/me'];
const cache = new QueryClient({
  defaultOptions: { queries: { staleTime: 10000, retry: false } },
  queryCache: new QueryCache({
    onError(error, query) {
      if (error.status === 401 && query.queryKey[0] !== sessionKey[0] && cache.getQueryData(sessionKey)?.user) {
        void cache.invalidateQueries({ queryKey: sessionKey, exact: true }, { cancelRefetch: false });
      }
    },
  }),
});

function Frame({ user }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [manual, setManual] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const status = () => setOnline(navigator.onLine);
    window.addEventListener('online', status);
    window.addEventListener('offline', status);
    return () => {
      window.removeEventListener('online', status);
      window.removeEventListener('offline', status);
    };
  }, []);
  const settings = useData('/settings');
  const devices = useData('/devices');
  const registered = devices.data?.items.some(device => device._id === savedDevice(user)?.id);
  const logout = useAction(async () => {
    await api('/auth/logout', 'POST', { deviceId: savedDevice(user)?.id });
    localStorage.removeItem('upwatch-device:' + user.id);
    await client.cancelQueries({ queryKey: sessionKey, exact: true });
    client.removeQueries({ predicate: query => query.queryKey[0] !== sessionKey[0] });
    client.setQueryData(sessionKey, { user: null });
    navigate('/login');
  });
  return <div className="app">
    <aside className="sidebar"><Link to="/dashboard"><Logo/></Link><nav aria-label="Workspace">
      <NavLink to="/dashboard"><LayoutDashboard size={19}/>Overview</NavLink>
      <NavLink to="/incidents"><Activity size={19}/>Incidents</NavLink>
      <NavLink to="/security"><Shield size={19}/>Security</NavLink>
      <NavLink to="/settings"><Cog size={19}/>Settings</NavLink></nav>
      {!matchMedia('(display-mode: standalone)').matches && !navigator.standalone &&
        <button className="install" aria-label="Install UpWatch" onClick={async () => {
          if (!installPrompt) return setManual(true);
          const prompt = installPrompt;
          installPrompt = undefined;
          try { await prompt.prompt(); } catch { setManual(true); }
        }}><Download size={17}/><span>Install UpWatch</span></button>}
    </aside>
    <div className="workspace"><header className="topbar">
      <Link to="/dashboard" className="mobile-brand"><Logo/></Link><span className="workspace-label">Monitoring workspace</span>
      <div className="top-actions"><Link className="icon-button" to="/settings#push" aria-label={registered ? 'Push registered' : 'Notification settings'}><Bell size={21}/>{registered && <i/>}</Link>
        <details className="profile"><summary><span className="avatar">{user.name[0].toUpperCase()}</span>{user.name}</summary>
          <div className="profile-menu"><small>{user.email}</small><button onClick={() => logout.mutate()} disabled={logout.isPending}><LogOut size={16}/>Sign out</button></div>
        </details></div></header>
      <main>{!online && <div className="notice">You’re offline. Reconnect to see current results.</div>}
        <Outlet context={{ user, preferences: settings.data, pushPrompt: settings.data?.firebase.configured && !registered &&
        !!globalThis.Notification && Notification.permission !== 'denied' }}/></main>
    </div>
    {manual && <Modal title="Install UpWatch" onClose={() => setManual(false)}><div className="modal-body">
      <p>In Safari on iPhone or iPad, open Share and choose Add to Home Screen.</p>
      <p>In Chrome or Edge, look for Install in the address bar or browser menu.</p>
    </div></Modal>}
  </div>;
}
const credentials = z.object({
  email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Enter your password'),
  remember: z.boolean().optional(),
});
const registration = credentials.extend({
  name: z.string().trim().min(1, 'Enter your name').max(100),
  password: z.string().min(12, 'Use at least 12 characters'),
  confirm: z.string(),
}).refine(values => values.password === values.confirm, { path: ['confirm'], message: 'Passwords must match' });

function Access({ register = false }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [show, setShow] = useState(false);
  const { register: field, handleSubmit, watch, formState: { errors } } = useForm({
    resolver: zodResolver(register ? registration : credentials),
  });
  const action = useAction(async values => {
    const result = await api('/auth/' + (register ? 'register' : 'login'), 'POST', { ...values,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    await client.cancelQueries({ queryKey: sessionKey, exact: true });
    client.removeQueries({ predicate: query => query.queryKey[0] !== sessionKey[0] });
    client.setQueryData(sessionKey, result);
    navigate('/dashboard', { replace: true });
  });
  const password = watch('password') || '';
  const strength = Number(password.length >= 8) + Number(password.length >= 12) + Number(/\d/.test(password)) + Number(/[^\da-z\s]/i.test(password));
  return <div className="access"><header className="access-header"><Logo/></header>
  <section className="access-form"><div className="access-box">
    <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
    <p>{register ? 'Start monitoring your websites.' : 'Sign in to your monitoring workspace.'}</p>
    <form noValidate onSubmit={handleSubmit(values => action.mutate(values))}>
      {register && <label>Full name<input required autoComplete="name" {...field('name')}/><small className="field-error">{errors.name?.message}</small></label>}
      <label>Email address<input type="email" required autoComplete="email" {...field('email')}/><small className="field-error">{errors.email?.message}</small></label>
      <label>Password<div className="password-field"><input type={show ? 'text' : 'password'} required minLength={register ? 12 : 1}
        autoComplete={register ? 'new-password' : 'current-password'} {...field('password')}/>
        <button type="button" className="icon-button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
        <small className="field-error">{errors.password?.message}</small></label>
      {register ? <><progress max={4} value={strength} aria-label="Password strength"/><small>Use at least 12 characters.</small>
        <label>Confirm password<input type={show ? 'text' : 'password'} autoComplete="new-password" required {...field('confirm')}/>
          <small className="field-error">{errors.confirm?.message}</small></label></> :
        <label className="checkbox"><input type="checkbox" {...field('remember')}/>Remember me</label>}
      {action.isError && <small role="alert" className="field-error">{action.error.message}</small>}
      <button className="button primary wide" disabled={action.isPending}>{action.isPending ? <Loading label={register ? 'Creating account…' : 'Signing in…'} inline/> : register ? 'Create account' : 'Sign in'}</button>
    </form><p>{register ? 'Already registered?' : 'New to UpWatch?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
  </div></section></div>;
}
function Application() {
  const { pathname } = useLocation();
  const auth = useQuery({
    queryKey: sessionKey,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      try { return await api('/auth/me', 'GET', undefined, { signal }); }
      catch (error) {
        if (error.status === 401) return { user: null };
        throw error;
      }
    },
  });
  const publicPage = pathname === '/login' || pathname === '/register';
  if (auth.isPending && !publicPage) return <div className="auth-loading"><Logo/><Loading label="Checking your session…"/></div>;
  if (auth.isError && !auth.data && !publicPage) return <div className="auth-loading"><Logo/><QueryState query={auth}/></div>;
  const user = auth.data?.user;
  return <Routes>
    <Route path="/login" element={user ? <Navigate to="/dashboard" replace/> : <Access key="login"/>}/>
    <Route path="/register" element={user ? <Navigate to="/dashboard" replace/> : <Access key="register" register/>}/>
    <Route element={user ? <Frame user={user}/> : <Navigate to="/login" replace/>}>
      <Route path="/dashboard" element={<Dashboard/>}/><Route path="/websites/:id" element={<Suspense fallback={<Loading label="Loading website details…"/>}><WebsiteDetail/></Suspense>}/>
      <Route path="/incidents" element={<Incidents/>}/><Route path="/settings" element={<Settings/>}/>
      <Route path="/security" element={<SecurityDashboard/>}/><Route path="/websites/:id/security" element={<SecurityReportPage/>}/>
    </Route>
    <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace/>}/>
  </Routes>;
}
createRoot(document.getElementById('root')).render(<QueryClientProvider client={cache}><BrowserRouter><Application/><Toaster richColors position="bottom-right"/></BrowserRouter></QueryClientProvider>);
