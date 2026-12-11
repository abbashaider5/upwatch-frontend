import { useEffect, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
import { Bell, Mail, Monitor, Settings as Cog, ShieldCheck, UserRound } from 'lucide-react';
import { api, date, intervalLabel, intervals, useAction, useData } from './api.js';
import { Loading, PageHeading, QueryState, Records } from './components.jsx';
import { enableDevice, pushSupported, removeDevice, savedDevice, validateFirebaseWebConfig } from './push.js';
import { DeliveryHistory, SchedulerSettings } from './settings-admin.jsx';
import { PostureSettings } from './posture-settings.jsx';

const submit = (action, transform = values => Object.fromEntries(values)) => event => {
  event.preventDefault();
  action.mutate(transform(new FormData(event.currentTarget)));
};
const saveAction = (path, message) => useAction(input => api('/settings/' + path, 'PATCH', input), message);
const Toggle = ({ name, checked, children }) => <label className="checkbox"><input type="checkbox" name={name} defaultChecked={checked}/>{children}</label>;
function Profile({ user }) {
  const profile = saveAction('profile', 'Profile saved');
  const password = useAction(input => api('/settings/change-password', 'POST', input), 'Password changed');
  const zones = [...new Set(['UTC', user.timezone, ...Intl.supportedValuesOf('timeZone')])];
  return <>
    <section className="panel" id="profile"><h2><UserRound size={20}/>Profile</h2>
      <form className="setting-form" key={user.email + user.timezone} onSubmit={submit(profile)}>
        <label>Full name<input name="name" defaultValue={user.name} required maxLength={100}/></label>
        <label>Email address<input name="email" type="email" defaultValue={user.email} required/></label>
        <label>Timezone<select name="timezone" defaultValue={user.timezone}>{zones.map(zone => <option key={zone}>{zone}</option>)}</select></label>
        <label>Current password to change email<input name="currentPassword" type="password" autoComplete="current-password"/></label>
        <button className="button primary" disabled={profile.isPending}>{profile.isPending ? <Loading label="Saving profile…" inline/> : 'Save profile'}</button>
      </form>
    </section>
    <section className="panel"><h2><ShieldCheck size={20}/>Change password</h2>
      <form className="setting-form" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        password.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() });
      }}>
        <label>Current password<input name="currentPassword" type="password" required autoComplete="current-password"/></label>
        <label>New password<input name="password" type="password" required minLength={12} autoComplete="new-password"/></label>
        <button className="button primary" disabled={password.isPending}>{password.isPending ? <Loading label="Changing password…" inline/> : 'Change password'}</button>
      </form>
    </section>
  </>;
}
function Email({ config, user }) {
  const [show, setShow] = useState(false);
  const [secret, setSecret] = useState('');
  const save = saveAction('email', 'Email settings saved');
  const test = useAction(() => api('/settings/test-email', 'POST'), 'Resend accepted the test email');
  const verify = useAction(({ command, ...values }) => api('/settings/recipients/' + command, 'POST', values));
  const [address, setAddress] = useState(user.email);
  return <section className="panel" id="email">
    <div className="section-heading"><h2><Mail size={20}/>Email notifications</h2><span className="pill">{config.status}</span></div>
    <form className="setting-form" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      save.mutate({ fromName: values.get('fromName'), fromEmail: values.get('fromEmail'), enabled: values.has('enabled'),
        apiKey: values.has('remove') ? null : secret.trim() || undefined,
      }, { onSuccess: () => {
        setSecret('');
        setShow(false);

        if (form.elements.namedItem('remove')) form.elements.namedItem('remove').checked = false;
      } });
    }}>
      <label>Resend API key<input type={show ? 'text' : 'password'} value={secret} onChange={event => setSecret(event.target.value)} placeholder={config.configured ? '•••••••• Saved' : 're_…'} autoComplete="off"/></label>
      <label className="checkbox"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)}/>Show newly entered key</label>
      {config.configured && <Toggle name="remove">Remove saved key</Toggle>}
      <div className="form-grid"><label>Sender name<input name="fromName" defaultValue={config.fromName} required maxLength={100}/></label>
        <label>Sender email<input name="fromEmail" type="email" defaultValue={config.fromEmail} placeholder="alerts@yourdomain.com"/></label></div>
      <Toggle name="enabled" checked={config.enabled}>Enable email alerts</Toggle>
      <div className="button-row"><button className="button primary" disabled={save.isPending}>{save.isPending ? <Loading label="Saving email settings…" inline/> : 'Save email settings'}</button>
        <button type="button" className="button" disabled={!config.configured || test.isPending} onClick={() => test.mutate()}>{test.isPending ? <Loading label="Sending test email…" inline/> : 'Send test email'}</button></div>
    </form>
    <form className="setting-form divide" onSubmit={event => {
      event.preventDefault();
      verify.mutate({ command: 'confirm', email: address, code: new FormData(event.currentTarget).get('code') });
    }}>
      <h3>Verify an alert recipient</h3>
      <p>Automatic alerts require the selected recipient to be verified. A successful test email confirms the Resend connection.</p>
      <label>Recipient email<input type="email" value={address} onChange={event => setAddress(event.target.value)} required/></label>
      <button type="button" className="button" disabled={!config.configured || verify.isPending} onClick={() => verify.mutate({ command: 'request', email: address })}>Send verification code</button>
      <label>Verification code<input name="code" required minLength={12} maxLength={12}/></label>
      <button className="button primary" disabled={verify.isPending}>Verify recipient</button>
      {verify.isSuccess && <small>{verify.variables.command === 'request' ? 'Code sent. Check your inbox.' : 'Recipient verified.'}</small>}
    </form>
  </section>;
}
const firebaseFields = { apiKey: 'Firebase Web API key', authDomain: 'Auth domain', projectId: 'Project ID', messagingSenderId: 'Messaging sender ID', appId: 'App ID' };
function Push({ config, user }) {
  const devices = useData('/devices');
  const local = savedDevice(user);
  const registered = devices.data?.items.find(item => item._id === local?.id);
  const [service, setService] = useState('');
  const [supported, setSupported] = useState(null);
  useEffect(() => {
    let active = true;
    pushSupported().then(value => { if (active) setSupported(value); }, () => { if (active) setSupported(false); });
    return () => { active = false; };
  }, []);
  const save = useAction(input => {
    validateFirebaseWebConfig(input.publicConfig);
    return api('/settings/firebase', 'PATCH', input);
  }, 'Firebase settings saved');
  const enable = useAction(() => enableDevice(config, user), 'Device registered');
  const remove = useAction(id => removeDevice(id, config, user), 'Device removed');
  const test = useAction(() => api('/settings/test-push', 'POST', { deviceId: registered?._id }), 'Firebase accepted the test push');
  const permission = supported === false ? 'unsupported' : globalThis.Notification?.permission || 'unsupported';
  return <>
    <section className="panel" id="push"><div className="section-heading"><h2><Bell size={20}/>Push notifications</h2><span className="pill">{config.status}</span></div>
    <form className="setting-form" onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      save.mutate({
        publicConfig: Object.fromEntries(Object.keys(firebaseFields).map(key => [key, values.get(key).trim()])),
        vapidKey: values.get('vapidKey').trim(), enabled: values.has('enabled'),
        serviceAccount: values.has('remove') ? null : service.trim() || undefined,
      }, { onSuccess: () => setService('') });
    }}>
      <div className="form-grid">{Object.entries(firebaseFields).map(([key, label]) =>
        <label key={key}>{label}<input name={key} defaultValue={config.publicConfig[key]} required/></label>)}
        <label>VAPID public key<input name="vapidKey" defaultValue={config.vapidKey} required/></label></div>
      <small>Copy apiKey from Firebase → Project settings → Your apps → your Web app → SDK setup and configuration.</small>
      {save.isError && <p className="field-error" role="alert">{save.error.message}</p>}
      <label>Service account JSON<textarea rows={4} value={service} onChange={event => setService(event.target.value)} placeholder={config.configured ? 'Service account saved' : 'Paste the service account JSON'} autoComplete="off"/></label>
      <label>Upload service account<input type="file" accept=".json,application/json" onChange={async event => {
        const file = event.target.files[0];
        if (file?.size <= 14000) setService(await file.text());
        event.target.value = '';
      }}/></label>
      {config.configured && <Toggle name="remove">Remove saved service account</Toggle>}
      <Toggle name="enabled" checked={config.enabled}>Enable push alerts</Toggle>
      <button className="button primary" disabled={save.isPending}>{save.isPending ? <Loading label="Saving Firebase settings…" inline/> : 'Save Firebase settings'}</button>
    </form>
    <div className="divide">{supported === null && <Loading label="Checking push support…" inline/>}<p>Permission · {permission} · {registered ? 'Current device registered' : 'Current device unregistered'}</p>
      <p>Last successful test · {date(config.lastSuccessfulTest, user.timezone)}</p>
      <div className="button-row">
        <button className="button primary" disabled={!config.configured || !supported || permission === 'denied' || enable.isPending} onClick={() => enable.mutate()}>{enable.isPending ? <Loading label="Registering this device…" inline/> : 'Enable notifications'}</button>
        <button className="button" disabled={!registered || test.isPending} onClick={() => test.mutate()}>{test.isPending ? <Loading label="Sending test push…" inline/> : 'Test push notification'}</button>
        {registered && <button className="button danger" onClick={() => remove.mutate(registered._id)}>Remove current device</button>}
      </div>
      {enable.isError && <p className="field-error" role="alert">{enable.error.message}</p>}
    </div></section>
    <section className="panel" id="devices"><h2><Monitor size={20}/>Registered devices</h2>
      <QueryState query={devices} loading="Loading registered devices…">{data => <><p>{data.items.length} registered devices</p><Records columns={['Browser', 'Type', 'Registered', 'Last active', 'Actions']}
        rows={data.items.map(item => [item._id, item.browser, item.deviceType, date(item.createdAt, user.timezone), date(item.lastActiveAt, user.timezone),
          <button className="button small danger" disabled={remove.isPending} onClick={() => remove.mutate(item._id)}>Remove</button>])}/></>}</QueryState>
    </section>
  </>;
}
function General({ data }) {
  const save = saveAction('general', 'Monitoring defaults saved');
  return <section className="panel" id="general"><h2><Cog size={20}/>Monitoring defaults</h2>
    <form className="setting-form" onSubmit={submit(save, values => ({
      defaultCheckInterval: Number(values.get('interval')), falseAlertProtection: values.has('falseAlertProtection'),
      recoveryNotifications: values.has('recoveryNotifications'), sslAlertsEnabled: values.has('sslAlertsEnabled'),
      sslWarningDays: Number(values.get('sslWarningDays')), notificationChannelBehavior: values.get('behavior'),
    }))}>
      <label>Default interval<select name="interval" defaultValue={data.defaultCheckInterval}>{intervals.map(value => <option key={value} value={value}>{intervalLabel(value)}</option>)}</select></label>
      <Toggle name="falseAlertProtection" checked={data.falseAlertProtection}>Send downtime alerts after two consecutive failed checks</Toggle>
      <Toggle name="recoveryNotifications" checked={data.recoveryNotifications}>Send recovery notifications</Toggle>
      <Toggle name="sslAlertsEnabled" checked={data.sslAlertsEnabled}>Send SSL expiration warnings</Toggle>
      <label>SSL warning threshold (days)<input name="sslWarningDays" type="number" min={1} max={90} defaultValue={data.sslWarningDays} required/></label>
      <label>Alert delivery<select name="behavior" defaultValue={data.notificationChannelBehavior}>
        <option value="both">Send through both enabled channels</option><option value="fallback">Use email if push is unavailable or rejected</option></select></label>
      <small>FCM acceptance means Firebase accepted the request. It does not confirm that the recipient saw the notification.</small>
      <button className="button primary" disabled={save.isPending}>{save.isPending ? <Loading label="Saving monitoring defaults…" inline/> : 'Save monitoring defaults'}</button>
    </form>
  </section>;
}
export function Settings() {
  const { user } = useOutletContext();
  const location = useLocation();
  const query = useData('/settings');
  const available = { profile: 'Profile', email: 'Email', push: 'Push and devices', general: 'Monitoring', security: 'Security',
    ...(user.role === 'owner' && { scheduler: 'Scheduler' }), usage: 'Usage', deliveries: 'Delivery history' };
  const hash = location.hash.slice(1);
  const section = Object.hasOwn(available, hash) ? hash : 'profile';
  return <><PageHeading title="Settings" description="Manage your account, alert channels, and monitoring defaults."/>
    <nav className="tabs" aria-label="Settings sections">{Object.entries(available).map(([key, label]) =>
      <a key={key} href={'#' + key} aria-current={section === key ? 'page' : undefined}>{label}</a>)}</nav>
    <QueryState query={query} loading="Loading settings…">{data => {
      if (section === 'profile') return <Profile user={user}/>;
      if (section === 'email') return <Email config={data.email} user={user}/>;
      if (section === 'push') return <Push config={data.firebase} user={user}/>;
      if (section === 'general') return <General data={data}/>;
      if (section === 'scheduler') return <SchedulerSettings user={user}/>;
      if (section === 'deliveries') return <DeliveryHistory user={user}/>;
      if (section === 'security') return <PostureSettings/>;
      return <section className="panel" id="usage"><h2>Usage and limits</h2><p>Counts are based on records retained by UpWatch.</p>
        <dl className="fact-grid">{Object.entries({ 'Website monitors': data.usage.sites + ' / ' + data.usage.limits.userWebsiteLimit,
          'Stored checks': data.usage.checks, 'Email requests': data.usage.email, 'Push requests': data.usage.push,
          'Raw history retention': '30 days', 'Notification history retention': data.usage.limits.notificationRetentionDays + ' days',
          'Deployment active website limit': data.usage.limits.activeWebsiteLimit, 'Manual check cooldown': '60 seconds',
        }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>;
    }}</QueryState>
  </>;
}
