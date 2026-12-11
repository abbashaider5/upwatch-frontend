import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bell, Clock, Globe2, Mail } from 'lucide-react';
import { api, date, intervalLabel, intervals, ms, pct, relative, useAction } from './api.js';
import { Loading, Modal, Records, Status } from './components.jsx';
import { SecurityBadge } from './posture.jsx';

const localDate = value => {
  if (!value) return '';
  const parsed = new Date(value);
  return new Date(+parsed - parsed.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export function SiteEditor({ site, preferences, user, close }) {
  const save = useAction(values => api('/websites' + (site ? '/' + site._id : ''), site ? 'PATCH' : 'POST', values),
    site ? 'Website updated' : 'Website added');
  const [scheduled, setScheduled] = useState(Boolean(site?.maintenance?.start));
  const [security, setSecurity] = useState(Boolean(site?.securityScanEnabled));
  return <Modal title={site ? 'Edit website' : 'Add website'} onClose={close}>
    <form className="modal-body" onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      save.mutate({ name: values.get('name'), url: values.get('url'), intervalMinutes: Number(values.get('interval')),
        alertChannels: values.getAll('channel'), alertEmail: values.get('email') || null, sslMonitoringEnabled: values.has('ssl'),
        securityScanEnabled: values.has('security'), ...(!site && { securityScanMode: 'passive' }),
        maintenance: scheduled ? { start: new Date(values.get('start')).toISOString(), end: new Date(values.get('end')).toISOString(), reason: values.get('reason') } : null,
      }, { onSuccess: close });
    }}>
      <label>Website name<input name="name" defaultValue={site?.name} placeholder="My website" required maxLength={100}/></label>
      <label>Website URL<input name="url" type="url" defaultValue={site?.url} placeholder="https://example.com" required maxLength={2048}/></label>
      {site && <small>Changing the URL clears this monitor’s existing history.</small>}
      <label>Check interval<select name="interval" defaultValue={site?.intervalMinutes || preferences?.defaultCheckInterval || 30}>
        {intervals.map(value => <option value={value} key={value}>Every {intervalLabel(value)}</option>)}</select></label>
      <fieldset><legend>Alert channels</legend>
        <label className="checkbox"><input name="channel" type="checkbox" value="push" defaultChecked={site?.alertChannels.includes('push') ?? true}/>Push notifications</label>
        <label className="checkbox"><input name="channel" type="checkbox" value="email" defaultChecked={site?.alertChannels.includes('email') ?? true}/>Email notifications</label>
      </fieldset>
      <label>Alert email<input name="email" type="email" defaultValue={site?.alertEmail} placeholder={user.email}/></label>
      <small>Verify alert recipients in Settings. A blank field uses your account email.</small>
      <label className="checkbox"><input name="ssl" type="checkbox" defaultChecked={site?.sslMonitoringEnabled ?? true}/>Monitor HTTPS certificates</label>
      <label className="checkbox"><input name="security" type="checkbox" checked={security} onChange={event => setSecurity(event.target.checked)}/>Enable advanced security monitoring</label>
      {security && <small>UpWatch will check security headers, TLS, DNS and homepage indicators. Enable Deep mode in Scan settings after verifying the dedicated server.</small>}
      <label className="checkbox"><input type="checkbox" checked={scheduled} onChange={event => setScheduled(event.target.checked)}/>Schedule maintenance</label>
      {scheduled && <><small>Maintenance inputs use your device’s local time.</small><div className="form-grid">
        <label>Starts<input name="start" type="datetime-local" defaultValue={localDate(site?.maintenance?.start)} required/></label>
        <label>Ends<input name="end" type="datetime-local" defaultValue={localDate(site?.maintenance?.end)} required/></label>
      </div><label>Reason<input name="reason" defaultValue={site?.maintenance?.reason} required maxLength={300}/></label></>}
      {save.isError && <small className="field-error">{save.error.message}</small>}
      <div className="button-row end"><button type="button" className="button" onClick={close}>Cancel</button><button className="button primary" disabled={save.isPending}>{save.isPending ? <Loading label="Saving website…" inline/> : 'Save website'}</button></div>
    </form>
  </Modal>;
}
export function SiteActions({ site, edit, detail = false }) {
  const [confirm, setConfirm] = useState(false);
  const navigate = useNavigate();
  const action = useAction(command => api('/websites/' + site._id + (command === 'delete' ? '' : '/' + command),
    command === 'delete' ? 'DELETE' : 'POST'), 'Website updated');
  const busy = action.isPending;
  return <div className="button-row">
    {!detail && <Link className="button small primary-soft" to={'/websites/' + site._id}>View details <ArrowUpRight size={14}/></Link>}
    <button className="button small" disabled={busy || !site.isActive || site.status === 'MAINTENANCE'} onClick={() => action.mutate('check')}>{busy && action.variables === 'check' ? <Loading label="Checking website…" inline/> : 'Check now'}</button>
    <button className="button small" onClick={() => edit(site)}>Edit</button>
    <button className="button small" disabled={busy} onClick={() => action.mutate(site.isActive ? 'pause' : 'resume')}>{site.isActive ? 'Pause' : 'Resume'}</button>
    <button className="button small danger" onClick={() => setConfirm(true)}>Delete</button>
    {confirm && <Modal title="Delete website?" onClose={() => setConfirm(false)}><div className="modal-body">
      <p>Delete {site.name} and its check history, incidents, and notification records?</p>
      <div className="button-row end"><button className="button" onClick={() => setConfirm(false)}>Cancel</button>
        <button className="button danger-solid" disabled={busy} onClick={() => action.mutate('delete', { onSuccess: () => {
          setConfirm(false); if (detail) navigate('/dashboard');
        } })}>Delete website</button></div>
    </div></Modal>}
  </div>;
}
function WebsitePreview({ site, zone }) {
  const [open, setOpen] = useState(false);
  if (!site.screenshotAt) return null;
  const src = '/api/websites/' + site._id + '/screenshot?v=' + encodeURIComponent(site.screenshotAt);
  const stampedAt = site.screenshotCapturedAt || site.screenshotAt;
  const stamp = (site.screenshotCapturedAt ? 'Captured ' : 'Saved ') + date(stampedAt, zone);
  return <div className="site-preview">
    <button type="button" className="site-preview-trigger" aria-label={'Preview homepage of ' + site.name} onClick={() => setOpen(true)}>
      <img src={src} loading="lazy" alt="" width={88} height={50}/>
    </button>
    <small title={stamp}>{stamp}</small>
    {open && <Modal title={site.name + ' homepage'} onClose={() => setOpen(false)}>
      <figure className="modal-body"><img className="site-preview-full" src={src} alt={'Homepage preview of ' + site.name}/>
        <figcaption>{stamp}</figcaption></figure>
    </Modal>}
  </div>;
}
export function WebsiteRegister({ sites, edit, zone }) {
  const rows = sites.map(site => {
    const bars = [...Array(Math.max(0, 20 - site.recent.length)).fill(null), ...site.recent];
    return [site._id,
      <div className="site-identity">
        {site.screenshotAt ? <WebsitePreview key={site.screenshotAt} site={site} zone={zone}/> :
          site.favicon ? <img width="16" height="16" src={site.favicon} alt=""/> : <Globe2 size={16}/>}
        <div><Link to={'/websites/' + site._id}>{site.name}</Link>
          <a className="external" href={site.url} target="_blank" rel="noopener noreferrer">{new URL(site.url).hostname} <ArrowUpRight size={12}/></a>
        </div>
      </div>,
      <Status status={site.status}/>,
      <div>{pct(site.uptime)}<div className="bars" aria-label="Last 20 checks">{bars.map((bar, index) =>
        <span key={index} className={bar?.status.toLowerCase() || 'unknown'}
          title={bar ? bar.status + ' · ' + date(bar.checkedAt, zone) : 'No check'}/>)}</div></div>,
      ms(site.lastResponseTimeMs),
      <div className="check-times">
        <span title={date(site.lastCheckedAt, zone)}><Clock size={13}/>Checked {relative(site.lastCheckedAt).toLowerCase()}</span>
        <small title={date(site.nextCheckAt, zone)}>{site.isActive ? 'Next ' + relative(site.nextCheckAt).toLowerCase() : 'No upcoming check'} · Every {intervalLabel(site.intervalMinutes)}</small>
      </div>,
      <div className="alert-icons">
        {site.alertChannels.includes('push') && <span role="img" aria-label="Push enabled"><Bell size={14}/></span>}
        {site.alertChannels.includes('email') && <span role="img" aria-label="Email enabled"><Mail size={14}/></span>}
        {!site.alertChannels.length && '—'}
      </div>,
      <SecurityBadge site={site}/>,
      <SiteActions site={site} edit={edit}/>,
    ];
  });
  return <Records columns={['Website', 'Status', 'Uptime (24h)', 'Response', 'Checks', 'Alerts', 'Security', 'Actions']} rows={rows}/>;
}
export function TimeFilters({ from, to, onFrom, onTo }) {
  return <><label>From<input type="date" value={from} onChange={event => onFrom(event.target.value)}/></label>
    <label>Through<input type="date" value={to} onChange={event => onTo(event.target.value)}/></label></>;
}
