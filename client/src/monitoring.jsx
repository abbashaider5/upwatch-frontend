import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Activity, AlertTriangle, Bell, Check, Clock, Gauge, Globe2, Mail, Pause, Plus, Search, X } from 'lucide-react';
import { date, dateFields, duration, ms, pct, queryString, useData } from './api.js';
import { BadgeLink, deliveryName, Loading, Metric, PageHeading, Pager, QueryState, Records } from './components.jsx';
import { WebsiteRegister, SiteEditor, TimeFilters } from './site-controls.jsx';


export function Dashboard() {
  const { user, pushPrompt, preferences } = useOutletContext();
  const sites = useData('/websites', { refresh: true });
  const stats = useData('/dashboard/stats', { refresh: true });
  const health = useData('/dashboard/health', { refresh: true });
  const [editor, edit] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  return <>
    <section className="welcome">
      <div>{health.isPending ? <Loading label="Loading scheduler status…" inline/> : <span className="engine">
        <i className={health.data?.healthy ? 'running' : ''}/>{health.isError ? 'Scheduler status unavailable' : health.data?.healthy ? 'Monitoring active' : 'Scheduler inactive'}</span>}
        <h1>Monitoring overview</h1>
        <small>Last scheduler run · {date(health.data?.lastSuccessfulAt, user.timezone)}</small></div>
      <button className="button white" onClick={() => edit({})}><Plus size={20}/>Add website</button>
    </section>
    <QueryState query={stats} loading="Loading uptime summary…">{data => <section className="metrics-grid" aria-label="Monitoring statistics">
      <Metric label="Total websites" value={data.total} icon={Globe2}/><Metric label="Websites up" value={data.up} icon={Check} tone="green"/>
      <Metric label="Websites down" value={data.down} icon={X} tone="red"/><Metric label="Paused" value={data.paused} icon={Pause} tone="amber"/>
      <Metric label="Avg. latest response" value={ms(data.response)} icon={Gauge} tone="blue"/><Metric label="Uptime · 24 hours" value={pct(data.uptime)} icon={Activity}/>
    </section>}</QueryState>
    {health.data && <div className="notice-stack">
      {!health.data.healthy && <div className="notice"><AlertTriangle size={19}/>Monitoring engine is not responding. Please check your scheduler configuration.
        {user.role === 'owner' && <Link to="/settings#scheduler">Scheduler settings</Link>}</div>}
      {health.data.backlog > 4 && <div className="notice"><Clock size={18}/>{health.data.backlog} checks are waiting for the scheduler.</div>}
      {!health.data.emailConfigured && <div className="notice info"><Mail size={19}/>Please add Resend API Key in Settings to receive Email alerts.<Link to="/settings#email">Email settings</Link></div>}
      {!health.data.firebaseConfigured && <div className="notice info"><Bell size={19}/>Configure Firebase Cloud Messaging in Settings to receive push notifications.<Link to="/settings#push">Push settings</Link></div>}
      {pushPrompt && <div className="notice info"><Bell size={19}/>Enable notifications to receive alerts on this device.<Link to="/settings#push">Enable notifications</Link></div>}
      {health.data.quota && <div className="notice"><AlertTriangle size={18}/>A notification quota was reached in the last 24 hours.</div>}
    </div>}
    <section className="monitor-list"><div className="section-heading"><div><h2>Websites</h2><p>Manage your monitors and see their latest results.</p></div></div>
      <QueryState query={sites} loading="Loading monitored websites…">{data => {
        if (!data.items.length) return <div className="empty"><span className="empty-icon"><Globe2 size={42}/></span><h3>No websites yet</h3>
          <p>Add your first website and start monitoring its uptime.</p><button className="button primary" onClick={() => edit({})}><Plus size={18}/>Add website</button></div>;
        const compare = { recent: (a, b) => +(new Date(b.lastCheckedAt || 0)) - +(new Date(a.lastCheckedAt || 0)),
          name: (a, b) => a.name.localeCompare(b.name), response: (a, b) => (a.lastResponseTimeMs ?? Infinity) - (b.lastResponseTimeMs ?? Infinity),
          uptime: (a, b) => (b.uptime ?? -1) - (a.uptime ?? -1) };
        const items = data.items.filter(site => (filter === 'all' || site.status === filter || filter === 'PENDING' && site.status === 'UNKNOWN') &&
          (site.name + ' ' + site.url).toLowerCase().includes(search.toLowerCase())).sort(compare[sort]);
        const current = Math.min(page, Math.ceil(items.length / 9) || 1);
        return <><div className="filters">
          <label className="search"><Search size={18}/><input aria-label="Search websites" placeholder="Search by name or URL" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></label>
          <select aria-label="Filter status" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
            {Object.entries({ all: 'All websites', UP: 'Up', DOWN: 'Down', PAUSED: 'Paused', PENDING: 'Pending or unknown', MAINTENANCE: 'Maintenance' }).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Sort websites" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}>
            <option value="recent">Last checked</option><option value="name">Name</option><option value="response">Response time</option><option value="uptime">Uptime</option>
          </select>
        </div>
        {items.length ? <WebsiteRegister sites={items.slice((current - 1) * 9, current * 9)} edit={edit} zone={user.timezone}/>
          : <div className="empty compact">No websites match these filters.</div>}
        {items.length > 9 && <Pager data={{ page: current, total: items.length, pages: Math.ceil(items.length / 9) }} setPage={setPage}/>}</>;
      }}</QueryState>
    </section>
    {editor && <SiteEditor site={editor._id ? editor : undefined} preferences={preferences} user={user} close={() => edit(null)}/>}
  </>;
}
export function IncidentTable({ data, user, setPage, links }) {
  return <><Records columns={['Website', 'Started', 'Confirmed', 'Recovered', 'Duration', 'Status', 'Reason', 'Notifications']}
    rows={data.items.map(item => [item._id, links ? <BadgeLink id={item.websiteId}>{item.websiteName}</BadgeLink> : item.websiteName,
      date(item.startedAt, user.timezone), date(item.confirmedAt, user.timezone), date(item.resolvedAt, user.timezone),
      duration(item.estimatedDowntimeMs ?? Date.now() - +new Date(item.startedAt)), item.status === 'active' ? 'Active' : 'Resolved', item.failureReason,
      item.deliveries.length ? item.deliveries.map(log => log.notificationType + ' · ' + log.channel + ' · ' + deliveryName(log.status)).join('; ') : '—'])}/>
    <Pager data={data} setPage={setPage}/></>;
}
export function Incidents() {
  const { user } = useOutletContext();
  const [filters, set] = useState({ search: '', status: '', website: '', from: '', to: '', page: 1 });
  const update = (name, value) => set(previous => ({ ...previous, [name]: value, ...(name !== 'page' && { page: 1 }) }));
  const query = useData('/incidents' + queryString({ ...filters, ...dateFields(filters.from, filters.to, user.timezone) }), { refresh: true });
  const sites = useData('/websites');
  return <><PageHeading title="Incidents" description="Review confirmed downtime and recovery events."/>
    {query.data && <div className="metrics-grid incident-metrics">
      <Metric label="Active" value={query.data.counts.find(item => item._id === 'active')?.count || 0} icon={AlertTriangle} tone="red"/>
      <Metric label="Resolved" value={query.data.counts.find(item => item._id === 'resolved')?.count || 0} icon={Check} tone="green"/>
      <Metric label="Total" value={query.data.counts.reduce((total, item) => total + item.count, 0)} icon={Activity}/>
      <Metric label="Avg. resolved downtime" value={duration(query.data.counts.find(item => item._id === 'resolved')?.average)} icon={Clock} tone="blue"/>
    </div>}
    <section className="panel"><div className="filters">
      <label>Search<input placeholder="Website name" value={filters.search} onChange={event => update('search', event.target.value)}/></label>
      <label>Website<select value={filters.website} onChange={event => update('website', event.target.value)}><option value="">All websites</option>
        {sites.data?.items.map(site => <option key={site._id} value={site._id}>{site.name}</option>)}</select></label>
      <label>Status<select value={filters.status} onChange={event => update('status', event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="resolved">Resolved</option></select></label>
      <TimeFilters from={filters.from} to={filters.to} onFrom={value => update('from', value)} onTo={value => update('to', value)}/>
    </div>
    <QueryState query={query} loading="Loading incidents…">{data => {
      if (!data.counts.length) return <div className="empty">
        <h3>No confirmed incidents yet</h3>
        <p>When two-check protection is on, a website can appear as Down after its first failed check. An incident opens after the next check also fails.</p>
        <Link to="/dashboard">View website checks</Link>
      </div>;
      return <IncidentTable data={data} user={user} links setPage={value => update('page', value)}/>;
    }}</QueryState></section></>;
}
