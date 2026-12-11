import { useEffect, useRef } from 'react';
import { Activity, AlertCircle, ChevronLeft, ChevronRight, LoaderCircle, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Logo() {
  return <span className="brand"><span className="brand-icon"><Activity size={21}/></span>UpWatch</span>;
}
export function Status({ status }) {
  return <span className={'status status-' + status?.toLowerCase()}><i/>{status === 'UP' ? 'Up' : status === 'DOWN' ? 'Down' :
    status ? status.slice(0, 1).toUpperCase() + status.slice(1).toLowerCase() : 'Pending'}</span>;
}
export function Loading({ label = 'Loading…', inline = false }) {
  return <span className={inline ? 'loading-inline' : 'loading-state'} role="status">
    <LoaderCircle className="loading-spinner" size={inline ? 15 : 19} aria-hidden="true"/>{label}
  </span>;
}
export function QueryState({ query, children, loading = 'Loading data…' }) {
  if (query.isPending) return <Loading label={query.fetchStatus === 'paused' ? 'Waiting for connection…' : loading}/>;
  if (query.isError) return <div className="notice error" role="alert"><AlertCircle size={18}/><span>{query.error.message}</span>
    <button className="button" onClick={() => query.refetch()}>Retry</button></div>;
  return <>{query.isFetching && <Loading label="Refreshing…" inline/>}{children(query.data)}</>;
}
export function Metric({ label, value, icon: Icon, tone = 'purple' }) {
  return <div className="metric"><span className={'tile-icon ' + tone}><Icon size={19}/></span><div><span>{label}</span><strong>{value}</strong></div></div>;
}
export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-header"><h2>{title}</h2><button className="icon-button" type="button" aria-label="Close" onClick={onClose}><X size={20}/></button></div>
    {children}
  </dialog>;
}
export function Pager({ data, setPage }) {
  return <div className="pager"><span>{data.total} records · Page {data.page} of {data.pages}</span>
    <button aria-label="Previous page" onClick={() => setPage(data.page - 1)} disabled={data.page <= 1}><ChevronLeft size={18}/></button>
    <button aria-label="Next page" onClick={() => setPage(data.page + 1)} disabled={data.page >= data.pages}><ChevronRight size={18}/></button>
  </div>;
}
export function Records({ columns, rows, empty = 'No matching records' }) {
  if (!rows.length) return <div className="empty compact">{empty}</div>;
  return <div className="table-wrap"><table><thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map(([key, ...cells]) => <tr key={key}>{cells.map((cell, index) => <td key={columns[index]} data-label={columns[index]}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}
export function PageHeading({ title, description, children }) {
  return <header className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</header>;
}
export function BadgeLink({ id, children }) { return id ? <Link to={'/websites/' + id}>{children}</Link> : children; }
export const deliveryName = status => ({
  accepted: 'Accepted by provider', failed: 'Failed', skipped: 'Skipped', pending: 'Pending', retry: 'Retry scheduled', sending: 'Processing',
})[status] || status;
