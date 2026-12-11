import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

const cell = value => value == null || value === '' ? 'Unknown' : String(value);
const joined = values => values?.length ? values.map(value =>
  value && typeof value === 'object' ? Object.values(value).join(' / ') : value).join(', ') : '—';
export function createSecurityPdf(report, websiteName, url, zone = 'UTC') {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const navy = [20, 46, 75];
  const details = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: zone });
  const hostname = new URL(url).hostname.replace(/[^a-z0-9.-]/gi, '-');
  const fileName = 'UpWatch-Security-Report-' + hostname + '-' + report.scannedAt.slice(0, 10) + '.pdf';
  doc.setProperties({ title: fileName.slice(0, -4), subject: 'Website security observations', creator: 'UpWatch' });
  doc.setFillColor(...navy);
  doc.rect(0, 0, 210, 27, 'F');
  doc.setTextColor(255, 255, 255).setFontSize(18);
  doc.text('UpWatch Security Report', 15, 17);
  doc.setTextColor(...navy).setFontSize(11);
  const identity = doc.splitTextToSize(websiteName + '  |  ' + url, 180);
  doc.text(identity, 15, 35);
  let y = 37 + identity.length * 6;
  const margin = { top: 15, left: 15, right: 15, bottom: 17 };
  function table(title, columns, rows) {
    if (y > 254) { doc.addPage(); y = 17; }
    doc.setFontSize(12).setTextColor(...navy);
    doc.text(title, 15, y);
    autoTable(doc, {
      startY: y + 3, margin, head: [columns], body: rows.length ? rows.map(row => row.map(cell)) : [['No results available']],
      styles: { fontSize: 9, overflow: 'linebreak', cellPadding: 2.2 },
      headStyles: { fillColor: [36, 77, 118] }, alternateRowStyles: { fillColor: [236, 242, 248] },
      rowPageBreak: 'avoid',
    });
    y = doc.lastAutoTable.finalY + 9;
  }
  table('Overview', ['Measurement', 'Result'], [
    ['Report ID', report._id], ['Scanned', details.format(new Date(report.scannedAt)) + ' · ' + zone],
    ['Score', report.score == null ? 'Unknown' : report.score + ' / 100'], ['Grade', report.grade],
    ['Coverage', report.coverage + '%'], ['Confidence', report.confidence], ['Mode', report.scanMode], ['Version', report.scoreVersion],
  ]);
  table('Scoring', ['Category', 'Points / assessed', 'Observations'], report.categoryScores.map(row =>
    [row.name, row.assessed ? row.points + ' / ' + row.assessed : 'Unassessed', joined(row.deductions)]));
  table('Findings and remediation', ['Finding', 'Severity', 'Evidence', 'Recommendation'], report.findings.map(row =>
    [row.title, row.severity, row.evidence, row.recommendation]));
  table('Ports', ['Port', 'Service', 'Status', 'Risk', 'Recommendation'], report.ports.map(row =>
    [row.port, row.service, row.status, row.risk || '—', row.recommendation || row.reason || '—']));
  table('Attack indicators and reputation', ['Signal', 'Status', 'Observation'], [
    ...report.attackChecks.map(row => [row.id, row.status, row.evidence]),
    ['Reputation', report.blacklist?.status, joined(report.blacklist?.threats)],
  ]);
  table('Headers', ['Header', 'Status', 'Evidence', 'Recommendation'], report.headers.map(row =>
    [row.name, row.status, row.evidence || '—', row.recommendation || '—']));
  table('SSL, TLS and browser protection', ['Check', 'Result'], [
    ['Certificate', report.ssl?.status], ['Issuer', report.ssl?.issuer], ['Expiration', report.ssl?.expiresAt],
    ['Negotiated TLS', report.tls?.negotiated], ['Mixed content', report.mixedContent?.status],
    ...report.cookies.map(row => ['Cookie ' + row.name, 'Secure: ' + row.secure + ' / HttpOnly: ' + row.httpOnly + ' / SameSite: ' + row.sameSite]),
  ]);
  table('DNS and domain', ['Check', 'Status / result', 'Records'], [
    ...Object.entries(report.dns || {}).filter(([, row]) => row && typeof row === 'object').map(([name, row]) =>
      [name, Array.isArray(row) ? joined(row.map(item => item.selector + ': ' + item.status)) : row.status, joined(row.records)]),
    ['Domain expiration', report.domain?.expiresAt, report.domain?.source], ['security.txt', report.domain?.securityTxt?.status, '—'],
  ]);
  table('Limitations', ['Scope'], [
    ...report.limitations.map(value => [value]),
    ['The score reflects observable configuration and potential risk indicators. It is not a penetration test, certification, or security guarantee.'],
  ]);
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page).setTextColor(71, 87, 104).setFontSize(9);
    doc.text('UpWatch  |  ' + fileName + '  |  ' + page + ' / ' + pages, 15, 288);
  }
  return { doc, fileName };
}
