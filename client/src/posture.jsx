import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { Bug, Globe, Lock, Printer, Server, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, date, dateFields, queryString, useAction, useData } from './api.js';
import { Loading, Metric, Modal, PageHeading, Pager, QueryState, Records } from './components.jsx';

const tabs = [['Overview', Shield], ['Ports', Server], ['Attack indicators', Bug], ['Headers & SSL', Lock], ['DNS & domain', Globe]];
const PostureCharts = lazy(() => import('./posture-charts.jsx'));
const dataList = values => values.map(value => typeof value === 'object' ? Object.values(value).join(' · ') : value).join(', ');
const disclaimer = 'This score represents observable website security configuration and potential risk indicators. It is not a penetration test, security certification, or guarantee that the website is free from vulnerabilities.';
const securityPath = id => '/websites/' + id + '/security';
const scoreText = report => report?.score == null ? '—' : report.grade + ' · ' + report.score;
function printReport(report, url) {
  const original = document.title;
  const hostname = new URL(url).hostname.replace(/[^a-z0-9.-]/gi, '-');
  document.title = 'UpWatch-Security-Report-' + hostname + '-' + report.scannedAt.slice(0, 10);
  window.addEventListener('afterprint', () => { document.title = original; }, { once: true });
  window.print();
}
export function SecurityBadge({ site }) {
  const [open, setOpen] = useState(false);
  const { user } = useOutletContext();
  const status = !site.securityScanEnabled ? 'Disabled' : site.securityScanStatus === 'scanning' ? 'Scanning…' :
    site.securityScanStatus === 'failed' ? 'Scan failed' : site.securityScore == null ? 'Pending' : scoreText({ score: site.securityScore, grade: site.securityGrade });
  const color = !site.securityScanEnabled || site.securityScore == null ? 'neutral' :
    site.securityCoverage < 100 ? 'caution' : site.securityScore >= 70 ? 'good' : 'bad';
  return <>
    <button className={'posture-badge ' + color} onClick={() => setOpen(true)}><Shield size={14}/>{status}</button>
    {open && <Modal title={'Security report · ' + site.name} onClose={() => setOpen(false)}>
      <div className="modal-body"><ReportContent id={site._id} user={user} compact/></div>
    </Modal>}
  </>;
}
function SiteSecuritySettings({ id, onClose, enabled, config }) {
  const [method, setMethod] = useState('dns');
  const [challenge, setChallenge] = useState(null);
  const [authorize, setAuthorize] = useState(false);
  const [selected, setSelected] = useState(config.securityScanMode || 'passive');
  const url = securityPath(id);
  const verification = useData(url + '/verification/status');
  const action = useAction(({ path, method, body }) => api(url + path, method, body));
  const split = value => value.split(/[,\s]+/).filter(Boolean);
  return <Modal title="Website security settings" onClose={onClose}>
    <div className="modal-body">
      <form className="setting-form" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        action.mutate({ path: '/settings', method: 'PATCH', body: {
          securityScanEnabled: values.has('enabled'), securityScanMode: selected,
          securityScanIntervalHours: Number(values.get('interval')), securityAlertEnabled: values.has('alert'),
          securityAlertChannels: values.getAll('channel'),
          trustedRedirectDomains: split(values.get('redirects')), trustedExternalScriptDomains: split(values.get('scripts')),
          dkimSelectors: split(values.get('dkim')),
        } }, { onSuccess: onClose });
      }}>
        <label className="checkbox"><input type="checkbox" name="enabled" defaultChecked={enabled}/>Enable advanced security monitoring</label>
        <label>Scan mode<select value={selected} onChange={event => setSelected(event.target.value)}><option value="passive">Passive security scan</option><option value="deep">Deep security scan</option></select></label>
        {selected === 'deep' && <p className="notice">Only enable active checks on dedicated server infrastructure you own or are authorized to assess. Verify the DNS record and HTTPS file below. Raw TCP checks are unavailable on Vercel.</p>}
        <label>Scan interval<select name="interval" defaultValue={config.securityScanIntervalHours || 24}>
          <option value={24}>Every 24 hours</option><option value={48}>Every 48 hours</option><option value={168}>Every 7 days</option>
        </select></label>
        <label className="checkbox"><input type="checkbox" name="alert" defaultChecked={config.securityAlertEnabled ?? true}/>Enable security alerts</label>
        {['push', 'email'].map(channel => <label key={channel} className="checkbox"><input name="channel" type="checkbox" value={channel}
          defaultChecked={(config.securityAlertChannels || ['push', 'email']).includes(channel)}/>{channel === 'push' ? 'Push notifications' : 'Email notifications'}</label>)}
        <label>Trusted redirect hostnames<input name="redirects" defaultValue={config.trustedRedirectDomains?.join(', ')}/></label>
        <label>Trusted external script hostnames<input name="scripts" defaultValue={config.trustedExternalScriptDomains?.join(', ')}/></label>
        <label>DKIM selectors<input name="dkim" defaultValue={config.dkimSelectors?.join(', ')}/></label>
        <button className="button primary" disabled={action.isPending}>Save website security settings</button>
      </form>
      <div className="divide setting-form">
        <h3>Ownership and infrastructure verification</h3>
        <QueryState query={verification}>{data => <p>{data.verification?.verificationStatus || 'Unverified'}
          {data.verification?.authorizedAddress && data.verification?.expiresAt && Date.parse(data.verification.expiresAt) > Date.now() ? ' · Dedicated infrastructure authorized' : ''}</p>}</QueryState>
        <label>Verification method<select value={method} onChange={event => { setMethod(event.target.value); setChallenge(null); }}>
          <option value="dns">DNS TXT</option><option value="https">HTTPS file</option></select></label>
        <div className="button-row">
          <button className="button" disabled={action.isPending} onClick={() => action.mutate({ path: '/verification/start', method: 'POST', body: { method } }, { onSuccess: setChallenge })}>Generate challenge</button>
          <button className="button" disabled={action.isPending} onClick={() => action.mutate({ path: '/verification', method: 'DELETE' }, { onSuccess: () => setChallenge(null) })}>Revoke verification</button>
        </div>
        {challenge && <p>Publish <code>{challenge.value}</code> {method === 'dns' ? <>as a TXT record at <code>{challenge.name}</code></> : <>at the HTTPS path <code>{challenge.filename}</code></>}.
          {method === 'dns' && <> For Deep mode, publish the same value at <code>{challenge.filename}</code> on the dedicated host.</>}</p>}
        <label className="checkbox"><input type="checkbox" checked={authorize} disabled={method !== 'dns'} onChange={event => setAuthorize(event.target.checked)}/>
          I am authorized to assess the dedicated server and it is outside shared hosting or CDN infrastructure.</label>
        <button className="button" disabled={action.isPending} onClick={() => action.mutate({ path: '/verification/check', method: 'POST',
          body: { authorizeInfrastructure: method === 'dns' && authorize } })}>Verify ownership</button>
        {action.isError && <small className="field-error" role="alert">{action.error.message}</small>}
      </div>
    </div>
  </Modal>;
}
function ReportSections({ report, tab, zone, print = false }) {
  const section = (index, body) => (print || tab === index ? <section className="posture-section" key={index}>
    {print && <h2>{tabs[index][0]}</h2>}{body}</section> : null);
  return <>
    {section(0, <>
      <div className="posture-overview"><strong className="posture-score">{report.score ?? '—'}<small>/100</small></strong>
        <div><h2>{report.grade ? 'Grade ' + report.grade : 'Insufficient data'}</h2>
          <p>Coverage {report.coverage}% · {report.confidence} confidence · {report.scanStatus}</p>
          <p>Scanned {date(report.scannedAt, zone)} · {report.scanMode} mode</p>
          <p>Report ID {report._id} · Score version {report.scoreVersion}</p></div></div>
      <Records columns={['Category', 'Points', 'Deductions']} rows={report.categoryScores.map(row =>
        [row.name, row.name, row.assessed ? row.points + ' / ' + row.assessed : 'Unassessed', row.deductions.join(' ') || '—'])}/>
      <h3>Findings and remediation</h3>
      <Records columns={['Finding', 'Severity', 'Evidence', 'Recommendation']} rows={report.findings.map(row =>
        [row.findingFingerprint, row.title, row.severity, row.evidence, row.recommendation])} empty="No findings in this report"/>
      {report.limitations.map(value => <small key={value}>{value}</small>)}
    </>)}
    {section(1, <Records columns={['Port', 'Service', 'Status', 'Risk', 'Remediation']} rows={report.ports.map(row =>
      [row.port, row.port, row.service, row.status, <span className={'posture-badge ' + (row.risk === 'critical' ? 'bad' : row.risk === 'warning' ? 'caution' : row.risk ? 'good' : 'neutral')}>{row.risk || '—'}</span>,
        row.recommendation || row.reason || '—'])} empty="Passive mode does not make TCP connectivity checks."/>)}
    {section(2, <>
      <Records columns={['Indicator', 'Status', 'Observation']} rows={report.attackChecks.map(row =>
        [row.id, row.id.replaceAll('_', ' '), row.status, row.evidence])} empty="Homepage indicators could not be assessed"/>
      <p>Reputation · {report.blacklist?.status || 'Unknown'}{report.blacklist?.threats?.length ? ' · ' + report.blacklist.threats.join(', ') : ''}</p>
    </>)}
    {section(3, <>
      <Records columns={['Header', 'Status', 'Observation', 'Remediation']} rows={report.headers.map(row =>
        [row.id, row.name, row.status, row.evidence || '—', row.recommendation || '—'])} empty="Response headers could not be assessed"/>
      <p>Certificate · {report.ssl?.status || 'Unknown'} · {report.ssl?.issuer || 'Unknown issuer'} · {report.ssl?.daysRemaining ?? 'Unknown'} days remaining</p>
      <p>Negotiated TLS · {report.tls?.negotiated || 'Unknown'}. Full protocol support was not tested.</p>
      <p>Mixed content · {report.mixedContent?.status || 'Unknown'}</p>
      <Records columns={['Cookie name', 'Secure', 'HttpOnly', 'SameSite']} rows={report.cookies.map((cookie, index) =>
        [index, cookie.name, cookie.secure ? 'Yes' : 'No', cookie.httpOnly ? 'Yes' : 'No', cookie.sameSite])} empty="No cookie attributes observed in the sample"/>
    </>)}
    {section(4, <>
      <Records columns={['DNS check', 'Status', 'Observation']} rows={Object.entries(report.dns || {}).filter(([, row]) => typeof row === 'object').map(([name, row]) =>
        [name, name, Array.isArray(row) ? row.map(item => item.selector + ' · ' + item.status).join(', ') || 'No selectors configured' : row.status,
          Array.isArray(row) ? 'Selector-specific checks' : [dataList(row.records || []) || '—', row.source].filter(Boolean).join(' · ')])}/>
      <p>Domain expiration · {report.domain?.expiresAt ? date(report.domain.expiresAt, zone) : 'Unknown'}</p>
      <p>security.txt · {report.domain?.securityTxt?.status || 'Unknown'}</p>
    </>)}
  </>;
}
function Findings({ id }) {
  const [page, setPage] = useState(1);
  const query = useData(securityPath(id) + '/findings?page=' + page);
  const update = useAction(({ finding, action, body }) => api('/security/findings/' + finding + '/' + action, 'PATCH', body), 'Finding updated');
  return <><h3>Finding history</h3><QueryState query={query}>{data => <>
    <Records columns={['Finding', 'Severity', 'Status', 'Notes', 'Actions']} rows={data.items.map(row => [row._id, row.title, row.severity, row.status,
      <form className="button-row" onSubmit={event => {
        event.preventDefault();
        update.mutate({ finding: row._id, action: 'notes', body: { notes: new FormData(event.currentTarget).get('notes') } });
      }}><input aria-label={'Notes for ' + row.title} name="notes" defaultValue={row.notes || ''}/><button className="button small" disabled={update.isPending}>Save note</button></form>,
      row.status !== 'resolved' ? <div className="button-row">
        <button className="button small" disabled={update.isPending} onClick={() => update.mutate({ finding: row._id, action: 'acknowledge' })}>Acknowledge</button>
        <button className="button small" disabled={update.isPending} onClick={() => update.mutate({ finding: row._id, action: 'accept-risk' })}>Accept risk</button>
      </div> : '—'])}/>
    {data.pages > 1 && <Pager data={data} setPage={setPage}/>}</>}</QueryState></>;
}
function ReportContent({ id, user, compact = false }) {
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState('');
  const [comparison, setComparison] = useState('');
  const url = securityPath(id);
  const site = useData(url, { refresh: true });
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const end = Date.parse(site.data?.cooldownUntil);
    if (!(end > Date.now())) return;
    const timer = setTimeout(() => setNow(Date.now()), end - Date.now() + 100);
    return () => clearTimeout(timer);
  }, [site.data?.cooldownUntil]);
  const website = useData('/websites/' + id);
  const historical = useData(url + '/reports/' + selected, { enabled: Boolean(selected) });
  const compare = useData(url + '/reports/' + comparison, { enabled: Boolean(comparison) });
  const history = useData(url + '/history' + queryString({ page: historyPage, ...dateFields(from, to, user.timezone) }), { enabled: !compact });
  const scan = useAction(() => api(url + '/scan', 'POST'), 'Security scan completed');
  const download = useAction(async ({ report, data }) => {
    const { createSecurityPdf } = await import('./posture-pdf.js');
    const { doc, fileName } = createSecurityPdf(report, data.websiteName, data.url, user.timezone);
    doc.save(fileName);
  });
  return <QueryState query={site} loading="Loading security report…">{data => {
    const report = selected ? historical.data?.report : data.report;
    const prior = compare.data?.report;
    const difference = report?.score != null && prior?.score != null && report.scoreVersion === prior.scoreVersion &&
      Math.abs(report.coverage - prior.coverage) <= 10 ? report.score - prior.score : null;
    const reportFindings = new Map((report?.findings || []).map(item => [item.findingFingerprint, item]));
    const priorFindings = new Map((prior?.findings || []).map(item => [item.findingFingerprint, item]));
    const introduced = prior && report ? [...reportFindings.values()].filter(item => !priorFindings.has(item.findingFingerprint)).map(item => item.title) : [];
    const cleared = prior && report ? [...priorFindings.values()].filter(item => !reportFindings.has(item.findingFingerprint)).map(item => item.title) : [];
    const changed = prior && report ? [...reportFindings.values()].filter(item => priorFindings.has(item.findingFingerprint) &&
      priorFindings.get(item.findingFingerprint).severity !== item.severity).map(item => item.title) : [];
    return <div className="posture-content">
      <div className="button-row posture-controls">
        <button className="button primary" disabled={!data.enabled || scan.isPending || data.status === 'scanning' || Date.parse(data.cooldownUntil) > Math.max(now, Date.now())}
          onClick={() => scan.mutate()}>{scan.isPending || data.status === 'scanning' ? <Loading label="Running security scan…" inline/> : 'Rescan'}</button>
        <button className="button" disabled={!website.data} onClick={() => setEditing(true)}>Scan settings</button>
        {report && <button className="button" disabled={download.isPending} onClick={() => download.mutate({ report, data })}>Export PDF</button>}
        {report && <button className="button" onClick={() => printReport(report, data.url)}><Printer size={15}/>Print</button>}
        {compact && <Link className="button" to={url}>Open full report</Link>}
      </div>
      {editing && <SiteSecuritySettings id={id} config={website.data} enabled={data.enabled} onClose={() => setEditing(false)}/>}
      {data.cooldownUntil && Date.parse(data.cooldownUntil) > Date.now() && <small>Manual scan cooldown ends {date(data.cooldownUntil, user.timezone)}.</small>}
      {selected && (historical.isPending || historical.isError) && <QueryState query={historical} loading="Loading selected report…"/>}
      {report ? <>
        <nav className="tabs posture-controls" aria-label="Security report sections">{tabs.map(([label, Icon], index) => <button
          className="button" key={label} aria-pressed={tab === index} onClick={() => setTab(index)}><Icon size={15}/>{label}</button>)}</nav>
        <div className="posture-screen"><ReportSections report={report} tab={tab} zone={user.timezone}/><small>{disclaimer}</small></div>
        <div className="posture-print"><h1>UpWatch security report · {data.websiteName}</h1><p>{data.url}</p>
          <ReportSections report={report} zone={user.timezone} print/><p>{disclaimer}</p></div>
      </> : <div className="empty"><h3>{data.enabled ? 'No security report yet' : 'Security monitoring is disabled'}</h3>
        <p>{data.enabled ? 'Run a scan now or wait for the next scheduler run.' : 'Enable security monitoring in Scan settings.'}</p></div>}
      {!compact && <div className="posture-controls"><h3>Stored reports</h3>
        <div className="filters"><label>From<input type="date" value={from} onChange={event => { setFrom(event.target.value); setHistoryPage(1); }}/></label>
          <label>Through<input type="date" value={to} onChange={event => { setTo(event.target.value); setHistoryPage(1); }}/></label></div>
        <QueryState query={history} loading="Loading stored reports…">{historyData => <>
          {selected && <button className="button" onClick={() => setSelected('')}>Return to latest</button>}
          {prior && <div className="posture-section">
            <div className="notice info">Compared with {date(prior.scannedAt, user.timezone)} · {difference == null ? 'Scores are not comparable at this coverage or version' : (difference > 0 ? '+' : '') + difference + ' points'}</div>
            {introduced.length > 0 && <p>Newly observed · {introduced.join(', ')}</p>}
            {cleared.length > 0 && <p>Absent from this report · {cleared.join(', ')}</p>}
            {changed.length > 0 && <p>Changed severity · {changed.join(', ')}</p>}
          </div>}
          {comparison && (compare.isPending || compare.isError) && <QueryState query={compare} loading="Loading comparison report…"/>}
          <Records columns={['Scanned', 'Score', 'Coverage', 'Findings', 'Status', 'Actions']} rows={historyData.items.map(item => [
            item._id, date(item.scannedAt, user.timezone), scoreText(item), item.coverage + '%',
            (item.summary?.criticalChecks || 0) + ' critical / ' + (item.summary?.warningChecks || 0) + ' warnings', item.scanStatus,
            <div className="button-row"><button className="button small" onClick={() => setSelected(item._id)}>View</button>
            <button className="button small" onClick={() => setComparison(item._id)}>Compare</button></div>,
          ])}/>{historyData.pages > 1 && <Pager data={historyData} setPage={setHistoryPage}/>}</>}</QueryState>
        <Findings id={id}/></div>}
    </div>;
  }}</QueryState>;
}
export function SecurityReportPage() {
  const { id } = useParams();
  const { user } = useOutletContext();
  return <><PageHeading title="Website security report"><Link className="button" to={'/websites/' + id}>Website details</Link></PageHeading>
    <section className="panel"><ReportContent id={id} user={user}/></section></>;
}
export function SecurityDashboard() {
  const { user } = useOutletContext();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [grade, setGrade] = useState('');
  const [severity, setSeverity] = useState('');
  const [verification, setVerification] = useState('');
  const [sort, setSort] = useState('recent');
  const query = useData('/security/dashboard', { refresh: true });
  return <><PageHeading title="Security monitoring"/>
    <QueryState query={query}>{data => {
      const measured = data.websites.filter(site => site.securityScore != null);
      const distribution = ['A', 'B', 'C', 'D'].map(label => ({ label, count: measured.filter(site =>
        site.securityCoverage === 100 && site.securityGrade?.startsWith(label)).length }));
      distribution.push({ label: 'Incomplete', count: data.websites.filter(site => site.securityCoverage !== 100).length });
      const shown = data.websites.filter(site => (site.name + ' ' + site.url).toLowerCase().includes(search.toLowerCase()) &&
        (!status || (site.securityScanStatus || 'pending') === status) && (!grade || site.securityGrade?.startsWith(grade)) &&
        (!severity || (severity === 'critical' ? site.criticalSecurityFindings : site.warningSecurityFindings) > 0) &&
        (!verification || site.ownershipVerified === (verification === 'verified'))).sort((left, right) => {
        if (sort === 'score') return (right.securityScore ?? -1) - (left.securityScore ?? -1);
        if (sort === 'critical') return (right.criticalSecurityFindings || 0) - (left.criticalSecurityFindings || 0);
        return (Date.parse(right.lastSecurityScanAt) || 0) - (Date.parse(left.lastSecurityScanAt) || 0);
      });
      return <>
        <div className="metrics-grid incident-metrics">
          <Metric label="Enabled websites" value={data.websites.length} icon={Shield}/>
          <Metric label="Avg. assessed score" value={measured.length ? Math.round(measured.reduce((total, site) => total + site.securityScore, 0) / measured.length) : '—'} icon={ShieldCheck} tone="green"/>
          <Metric label="Critical findings" value={data.websites.reduce((total, site) => total + (site.criticalSecurityFindings || 0), 0)} icon={ShieldAlert} tone="red"/>
          <Metric label="Awaiting report" value={data.websites.length - measured.length} icon={Server}/>
        </div>
        <section className="panel"><h2>Website security</h2>
          <div className="filters"><label>Search<input value={search} onChange={event => setSearch(event.target.value)}/></label>
          <label>Scan status<select value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">All statuses</option>{['pending', 'scanning', 'completed', 'partial', 'failed'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Grade<select value={grade} onChange={event => setGrade(event.target.value)}><option value="">All grades</option>{['A','B','C','D'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Severity<select value={severity} onChange={event => setSeverity(event.target.value)}><option value="">All findings</option><option value="critical">Critical</option><option value="warning">Warning</option></select></label>
          <label>Ownership<select value={verification} onChange={event => setVerification(event.target.value)}><option value="">Any verification</option><option value="verified">Verified</option><option value="unverified">Unverified</option></select></label>
          <label>Sort by<select value={sort} onChange={event => setSort(event.target.value)}><option value="recent">Latest scan</option><option value="score">Score</option><option value="critical">Critical findings</option></select></label></div>
          <Records columns={['Website', 'Score', 'Coverage', 'Findings', 'Ownership', 'Scan status', 'Last / Next scan', 'Report']} rows={shown.map(site => [
            site._id, <div>{site.name}<small className="block">{site.url}</small></div>,
            scoreText({ score: site.securityScore, grade: site.securityGrade }), site.securityCoverage == null ? '—' : site.securityCoverage + '%',
            (site.criticalSecurityFindings || 0) + ' critical / ' + (site.warningSecurityFindings || 0) + ' warning',
            site.ownershipVerified ? 'Verified' : 'Unverified',
            site.securityScanStatus || 'pending', date(site.lastSecurityScanAt, user.timezone) + ' / ' + date(site.nextSecurityScanAt, user.timezone),
            <Link to={securityPath(site._id)}>View report</Link>,
          ])} empty="No websites match these filters. Enable monitoring in a website’s scan settings."/></section>
        {data.websites.length ? <Suspense fallback={<Loading label="Loading security charts…"/>}>
          <PostureCharts distribution={distribution} trend={data.trend}/>
        </Suspense> : <Link className="button" to="/dashboard">Enable security monitoring</Link>}
      </>;
    }}</QueryState></>;
}
