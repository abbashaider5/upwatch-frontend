import { useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { date, dateFields, duration, intervalLabel, ms, pct, queryString, useData } from './api.js';
import { PageHeading, Pager, QueryState, Records, Status } from './components.jsx';
import { SiteActions, SiteEditor, TimeFilters } from './site-controls.jsx';
import { IncidentTable } from './monitoring.jsx';

function Facts({ fields }) {
  return <dl className="fact-grid">{Object.entries(fields).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export function WebsiteDetail() {
  const { id } = useParams();
  const { user } = useOutletContext();
  const zone = user.timezone;
  const base = '/websites/' + id;
  const [editor, edit] = useState(null);
  const [days, setDays] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [incidentPage, setIncidentPage] = useState(1);
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const query = useData(base, { refresh: true });
  const analytics = useData(base + '/analytics?days=' + days, { enabled: query.isSuccess, refresh: true });
  const ssl = useData(base + '/ssl', { enabled: query.isSuccess });
  const filter = { status, ...dateFields(from, to, zone) };
  const history = useData(base + '/history' + queryString({ ...filter, page: historyPage }), { enabled: query.isSuccess });
  const incidents = useData(base + '/incidents?page=' + incidentPage, { enabled: query.isSuccess });
  return <><Link className="back-link" to="/dashboard"><ArrowLeft size={17}/>Overview</Link>
    <QueryState query={query} loading="Loading website details…">{site => <>
      <PageHeading title={site.name}><div className="button-row"><Status status={site.status}/>
        <Link className="button" to={base + '/security'}>Security report</Link></div></PageHeading>
      <div className="panel"><a className="external" href={site.url} target="_blank" rel="noopener noreferrer">{site.url}<ArrowUpRight size={16}/></a>
        <Facts fields={{ 'Response time': ms(site.lastResponseTimeMs), 'Last checked': date(site.lastCheckedAt, zone),
          'Next scheduled check': site.isActive ? date(site.nextCheckAt, zone) : 'Paused', Interval: intervalLabel(site.intervalMinutes),
          ...(site.activeIncident && { 'Active incident': duration(Date.now() - +new Date(site.activeIncident.startedAt)) }),
          ...(site.maintenance?.start && { Maintenance: date(site.maintenance.start, zone) + ' – ' + date(site.maintenance.end, zone) + ' · ' + site.maintenance.reason }),
        }}/><SiteActions site={site} detail edit={edit}/></div>
      <section className="panel"><div className="section-heading"><div><h2>Uptime and response</h2><p>Observed availability from completed checks.</p></div>
        <select aria-label="Analytics date range" value={days} onChange={event => setDays(Number(event.target.value))}>
          <option value={1}>Last 24 hours</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></div>
        <QueryState query={analytics} loading="Loading uptime analytics…">{data => <><Facts fields={{ 'Observed uptime': pct(data.uptime), 'Successful checks': data.up,
          'Failed checks': data.down, 'Completed checks': data.completed, 'Unknown results': data.unknown, Incidents: data.incidentCount,
          'Estimated downtime': duration(data.downtime), 'Observed gaps': data.gaps.length,
          'Average measured response': ms(data.response?.average), 'Min / max response': ms(data.response?.min) + ' / ' + ms(data.response?.max),
        }}/>
        {data.response ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.points}>
          <CartesianGrid vertical={false} stroke="#d7dfe7"/><XAxis dataKey="checkedAt" tickFormatter={value => date(value, zone).split(',')[0]} minTickGap={42}/>
          <YAxis width={56} unit=" ms"/><Tooltip labelFormatter={value => date(value, zone)} formatter={value => [ms(value), 'Response']}/>
          <Area dataKey="responseTimeMs" stroke="#244d76" fill="#e1e8ef" strokeWidth={2} dot={data.points.length < 2} isAnimationActive={false}/>
        </AreaChart></ResponsiveContainer></div> : <div className="empty compact">No response measurements in this range.</div>}
        {data.gaps.length > 0 && <details><summary>Missing monitoring periods</summary><ul>{data.gaps.map(gap => <li key={gap.start}>{date(gap.start, zone)} – {date(gap.end, zone)}</li>)}</ul></details>}</>}</QueryState>
      </section>
      <section className="panel"><h2><ShieldCheck size={20}/> SSL certificate</h2>
        <QueryState query={ssl} loading="Loading SSL certificate…">{data => <>{data.expiring && <div className="notice">{data.daysRemaining < 0 ? 'Certificate expired' : 'Certificate expiration is approaching'}</div>}
          <Facts fields={{ Status: data.status + (data.message ? ' · ' + data.message : ''),
            Issuer: data.issuer || '—', 'Valid from': date(data.validFrom, zone), Expiration: date(data.expiresAt, zone),
            'Days remaining': data.daysRemaining ?? '—', 'Last inspected': date(data.lastCheckedAt, zone),
          }}/></>}</QueryState>
      </section>
      <section className="panel"><div className="section-heading"><h2>Monitoring history</h2><a className="button" href={'/api' + base + '/export' + queryString(filter)}>Export CSV</a></div>
        <div className="filters"><label>Status<select value={status} onChange={event => { setStatus(event.target.value); setHistoryPage(1); }}>
          <option value="">All results</option><option>UP</option><option>DOWN</option><option>UNKNOWN</option></select></label>
          <TimeFilters from={from} to={to} onFrom={value => { setFrom(value); setHistoryPage(1); }} onTo={value => { setTo(value); setHistoryPage(1); }}/></div>
        <QueryState query={history} loading="Loading monitoring history…">{data => <><Records columns={['Checked at', 'Status', 'HTTP', 'Response time', 'Message']}
          rows={data.items.map(row => [row._id, date(row.checkedAt, zone), <Status status={row.status}/>, row.statusCode ?? '—', ms(row.responseTimeMs), row.message])}/>
          <Pager data={data} setPage={setHistoryPage}/></>}</QueryState>
      </section>
      <section className="panel"><h2>Incident history</h2><QueryState query={incidents} loading="Loading incident history…">{data => <IncidentTable data={data} user={user} setPage={setIncidentPage}/>}</QueryState></section>
    </>}</QueryState>
    {editor && <SiteEditor site={editor} user={user} close={() => edit(null)}/>}
  </>;
}
