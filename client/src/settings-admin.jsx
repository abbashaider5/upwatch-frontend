import { useState } from 'react';
import { Clock, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { api, date, dateFields, ms, queryString, useAction, useData } from './api.js';
import { BadgeLink, deliveryName, Loading, Pager, QueryState, Records } from './components.jsx';
import { TimeFilters } from './site-controls.jsx';

async function copy(value) {
  try { await navigator.clipboard.writeText(value); toast.success('Copied'); }
  catch { toast.error('Copy failed. Select and copy the value manually.'); }
}
export function SchedulerSettings({ user }) {
  const query = useData('/scheduler/status', { refresh: true });
  const [secret, setSecret] = useState('');
  const save = useAction(input => api('/scheduler/configuration', 'PATCH', input), 'Scheduler configuration saved');
  const generate = useAction(async configured => {
    const result = await api('/scheduler/' + (configured ? 'rotate-token' : 'generate-token'), 'POST');
    setSecret(result.token);
  }, 'Scheduler token created');
  const test = useAction(async () => {
    const result = await api('/scheduler/test', 'POST');
    if (result.busy || result.warning) throw new Error(result.busy ? 'A scheduler run is already in progress' : result.warning);
    toast.success('Scheduler ran successfully · ' + result.checked + ' checks');
  });
  return <section className="panel" id="scheduler"><h2><Clock size={20}/>Scheduler</h2>
    <QueryState query={query} loading="Loading scheduler configuration…">{data => {
      const endpoint = data.origin ? data.origin + '/api/cron/check-websites' : '';
      const fields = { Status: data.configured ? 'Configured' : 'Token required',
        Health: Date.now() - +new Date(data.lastSuccessfulAt) < 180000 ? 'Healthy' : 'Inactive',
        'Last attempt': date(data.lastAttemptedAt, user.timezone), 'Last successful run': date(data.lastSuccessfulAt, user.timezone),
        'Next expected run': date(data.nextExpectedAt, user.timezone), Duration: ms(data.lastExecutionDuration),
        'Websites checked': data.lastCheckedCount ?? '—', Backlog: data.backlog };
      return <>
        <dl className="fact-grid">{Object.entries(fields).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        {data.lastError && <p className="field-error">{data.lastError}</p>}
        <form className="setting-form" key={data.origin} onSubmit={event => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          save.mutate({ origin: values.get('origin'), registrationOpen: values.has('registrationOpen'),
            ...Object.fromEntries(['userLimit', 'userWebsiteLimit', 'activeWebsiteLimit', 'notificationRetentionDays'].map(key => [key, Number(values.get(key))])),
          });
        }}>
          <label>Application origin<input type="url" name="origin" defaultValue={data.origin || location.origin} required/></label>
          <label className="checkbox"><input type="checkbox" name="registrationOpen" defaultChecked={data.limits.registrationOpen}/>Allow public registration</label>
          <div className="form-grid">{Object.entries({ userLimit: ['Maximum accounts', 1, 20], userWebsiteLimit: ['Websites per account', 1, 20],
            activeWebsiteLimit: ['Deployment active website limit', 1, 30], notificationRetentionDays: ['Notification retention (days)', 7, 90] }).map(([key, [label, min, max]]) =>
            <label key={key}>{label}<input type="number" name={key} min={min} max={max} defaultValue={data.limits[key]} required/></label>)}</div>
          <button className="button primary" disabled={save.isPending}>{save.isPending ? <Loading label="Saving scheduler configuration…" inline/> : 'Save configuration'}</button>
        </form>
        {endpoint && <label>Scheduler endpoint<input value={endpoint} readOnly/></label>}
        {secret && <><label>Authorization header value<input value={'Bearer ' + secret} readOnly/></label><small>Copy this token before leaving the section.</small></>}
        <div className="button-row">
          <button className="button primary" disabled={!endpoint || generate.isPending} onClick={() => {
            if (!data.configured || confirm('Rotate the token? Update cron-job.org immediately after rotating.')) generate.mutate(data.configured);
          }}>{data.configured ? 'Rotate scheduler token' : 'Generate scheduler token'}</button>
          <button className="button" disabled={!endpoint} onClick={() => copy(endpoint)}><Copy size={15}/>Copy endpoint</button>
          <button className="button" disabled={!secret} onClick={() => copy('Bearer ' + secret)}><Copy size={15}/>Copy Authorization value</button>
          <button className="button" disabled={!data.configured || test.isPending} onClick={() => test.mutate()}>{test.isPending ? <Loading label="Testing scheduler…" inline/> : 'Test scheduler'}</button>
        </div>
      </>;
    }}</QueryState></section>;
}
export function DeliveryHistory({ user }) {
  const [filters, set] = useState({ channel: '', status: '', notificationType: '', from: '', to: '', page: 1 });
  const update = (key, value) => set(previous => ({ ...previous, [key]: value, ...(key !== 'page' && { page: 1 }) }));
  const query = useData('/notifications/history' + queryString({ ...filters, ...dateFields(filters.from, filters.to, user.timezone) }), { refresh: true });
  return <section className="panel" id="deliveries"><h2>Notification history</h2>
    <div className="filters">
      {Object.entries({ channel: ['email', 'push'], status: ['pending', 'accepted', 'failed', 'skipped', 'retry', 'sending'],
        notificationType: ['down', 'recovered', 'ssl', 'security', 'security-resolved', 'test', 'verification'] }).map(([key, options]) =>
        <label key={key}>{key === 'notificationType' ? 'Type' : key === 'channel' ? 'Channel' : 'Status'}
          <select value={filters[key]} onChange={event => update(key, event.target.value)}><option value="">All</option>
            {options.map(option => <option key={option} value={option}>{key === 'status' ? deliveryName(option) : option}</option>)}</select></label>)}
      <TimeFilters from={filters.from} to={filters.to} onFrom={value => update('from', value)} onTo={value => update('to', value)}/>
    </div>
    <QueryState query={query} loading="Loading notification history…">{data => <><Records columns={['Website', 'Type', 'Channel', 'Recipient', 'Date', 'Status', 'Failure reason']}
      rows={data.items.map(item => [item._id, <BadgeLink id={item.websiteId}>{item.websiteName || '—'}</BadgeLink>, item.notificationType, item.channel,
        item.recipient, date(item.createdAt, user.timezone), deliveryName(item.status), item.errorMessage || '—'])}/>
      <Pager data={data} setPage={value => update('page', value)}/></>}</QueryState>
  </section>;
}
