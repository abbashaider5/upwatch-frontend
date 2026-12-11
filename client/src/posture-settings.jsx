import { Shield } from 'lucide-react';
import { api, useAction, useData } from './api.js';
import { Loading, QueryState } from './components.jsx';

const toggles = {
  securityMonitoringEnabled: 'Enable security monitoring',
  criticalAlertsEnabled: 'Alert on new critical findings',
  resolvedFindingAlertsEnabled: 'Alert when critical or high findings are verified as resolved',
  domainExpiryAlertsEnabled: 'Alert on observed domain expiry',
  safeBrowsingEnabled: 'Enable optional Google Safe Browsing lookups',
};
export function PostureSettings() {
  const query = useData('/settings/security');
  const save = useAction(body => api('/settings/security', 'PATCH', body), 'Security preferences saved');
  const test = useAction(() => api('/settings/security/test-reputation', 'POST', {}), 'Google Safe Browsing connection verified');
  return <section className="panel"><h2><Shield size={19}/>Security monitoring</h2>
    <QueryState query={query} loading="Loading security preferences…">{data => <>
      <p>{data.usage.enabled} websites enabled · {data.usage.today} reports today · {data.usage.reports} stored reports</p>
      <p>Google Safe Browsing · {data.reputationConfigured ? 'API key saved' : 'Not configured'}</p>
      <form className="setting-form" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        save.mutate({ ...Object.fromEntries(Object.keys(toggles).map(key => [key, values.has(key)])),
          defaultSecurityScanMode: values.get('mode'), defaultSecurityScanIntervalHours: Number(values.get('interval')),
          securityReportRetentionDays: Number(values.get('retention')), maximumDailyManualScans: Number(values.get('limit')),
          domainExpiryWarningDays: Number(values.get('expiry')), channels: values.getAll('channel'),
          ...(values.has('remove-key') ? { reputationKey: null } : values.get('key').trim() ? { reputationKey: values.get('key').trim() } : {}),
        }, { onSuccess: () => {
          form.elements.namedItem('key').value = '';
          form.elements.namedItem('remove-key').checked = false;
        } });
      }}>
        {Object.entries(toggles).map(([key, label]) => <label className="checkbox" key={key}>
          <input type="checkbox" name={key} defaultChecked={data[key]}/>{label}</label>)}
        <label>Default scan mode<select name="mode" defaultValue={data.defaultSecurityScanMode}>
          <option value="passive">Passive</option><option value="deep">Deep after dedicated infrastructure verification</option></select></label>
        <label>Default interval<select name="interval" defaultValue={data.defaultSecurityScanIntervalHours}>
          {[24, 48, 168].map(hours => <option key={hours} value={hours}>{hours} hours</option>)}</select></label>
        <label>New report retention (days)<input type="number" name="retention" min={7} max={90} required defaultValue={data.securityReportRetentionDays}/></label>
        <label>Manual scans per day<input type="number" name="limit" min={1} max={20} required defaultValue={data.maximumDailyManualScans}/></label>
        <label>Domain expiry warning (days)<input type="number" name="expiry" min={1} max={90} required defaultValue={data.domainExpiryWarningDays}/></label>
        {['push', 'email'].map(channel => <label key={channel} className="checkbox"><input type="checkbox" name="channel" value={channel}
          defaultChecked={data.channels.includes(channel)}/>{channel === 'push' ? 'Security push notifications' : 'Security emails'}</label>)}
        <label>Google Safe Browsing API key<input name="key" type="password" autoComplete="off" placeholder={data.reputationConfigured ? 'Key saved' : 'Optional'}/></label>
        <label className="checkbox"><input type="checkbox" name="remove-key"/>Remove saved reputation key</label>
        <small>Google Safe Browsing is intended for non-commercial use. Enabling it sends the monitored URL to Google.</small>
        <div className="button-row"><button className="button primary" disabled={save.isPending}>{save.isPending ? <Loading label="Saving security preferences…" inline/> : 'Save security preferences'}</button>
          <button type="button" className="button" disabled={test.isPending || !data.reputationConfigured} onClick={() => test.mutate()}>{test.isPending ? <Loading label="Testing reputation connection…" inline/> : 'Test reputation connection'}</button></div>
      </form>
    </>}</QueryState>
  </section>;
}