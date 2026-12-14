import { digest } from './core.mjs';

export class ReportExportError extends Error {
  constructor(message) { super(message); this.name = 'ReportExportError'; this.status = 400; }
}

function invalid(message) { throw new ReportExportError(message); }

export function validateReportDocument(report) {
  if (!report || typeof report !== 'object' || Array.isArray(report) || report.schemaVersion !== 'curve-report/1' || typeof report.digest !== 'string') invalid('Snapshot document is invalid.');
  const { digest: supplied, ...content } = JSON.parse(JSON.stringify(report));
  if (digest(content) !== supplied) invalid('Snapshot digest does not verify.');
  return report;
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function csvCell(value) {
  const stringValue = typeof value === 'string';
  let text = value === null || value === undefined ? '' : stringValue ? value : JSON.stringify(value);
  if (stringValue && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${String(text).replaceAll('"', '""')}"`;
}

function metricRows(value, section, path = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  if (Object.hasOwn(value, 'value') && Object.hasOwn(value, 'unit')) return [{ section, source: path[0] ?? '', metric: path.slice(1).join('.') || 'value', value: value.value, unit: value.unit }];
  return Object.entries(value).flatMap(([key, child]) => metricRows(child, section, [...path, key]));
}

export function renderReportJson(report) {
  validateReportDocument(report);
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function renderReportHtml(report) {
  validateReportDocument(report);
  const e = escapeHtml;
  const table = (head, rows) => `<table><thead><tr>${head.map(x => `<th>${e(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(x => `<td>${e(x === null || x === undefined ? 'Unknown' : x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const sources = Object.keys(report.sourceStatus ?? {});
  const sourceTable = table(['Source', 'Availability', 'Synthetic'], sources.map(source => [source, report.sourceStatus[source], report.synthetic?.[source] === true ? 'Yes' : 'No']));
  const sections = Object.entries(report.sections ?? {}).map(([section, value]) => {
    const rows = metricRows(value, section);
    // Preserve the remaining section context as escaped, portable text too:
    // confidence, methodology and status codes must not disappear in exports.
    const context = JSON.stringify(value, (key, item) => item && typeof item === 'object' && Object.hasOwn(item, 'value') && Object.hasOwn(item, 'unit') ? undefined : item, 2);
    return `<section><h2>${e(section)}</h2>${rows.length ? table(['Metric', 'Source', 'Value', 'Unit'], rows.map(row => [row.metric, row.source || 'report', row.value, row.unit])) : ''}${context && context !== '{}' ? `<pre>${e(context)}</pre>` : ''}</section>`;
  }).join('');
  const series = Array.isArray(report.series) ? `<h2>Selected activity series</h2>${table(['UTC date', ...sources], report.series.map(point => [point.date, ...sources.map(source => point[source] ?? null)]))}` : '';
  const comparison = report.comparison ?? { state: 'not-calculated', reason: 'not-requested' };
  const { metrics: comparisonMetrics = {}, ...comparisonContext } = comparison;
  const comparisonSection = `<section><h2>Period comparison</h2><pre>${e(JSON.stringify(comparisonContext, null, 2))}</pre>${Object.keys(comparisonMetrics).length ? table(['Metric', 'Current', 'Previous', 'Delta', 'Relative change (%)', 'State', 'Unit'], Object.entries(comparisonMetrics).map(([field, item]) => [field, item.current, item.previous, item.delta, item.relativeChangePercent, item.state, item.unit])) : ''}</section>`;
  const limitations = `<h2>Limitations</h2><ul>${(report.limitations ?? []).map(item => `<li>${e(item)}</li>`).join('')}</ul>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(report.draft?.title || 'Curve report')}</title><style>body{font:14px/1.5 Arial,sans-serif;color:#111;background:#f4f6f7;margin:0;padding:32px}main{max-width:960px;margin:auto;background:#fff;padding:32px}h1{margin-top:0}table{border-collapse:collapse;width:100%;margin:0 0 24px}th,td{border:1px solid #dce5df;padding:7px;text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{background:#fff;padding:0}main{max-width:none}}</style></head><body><main><h1>${e(report.draft?.title || 'Curve report')}</h1><p>${e(report.project?.name ?? '')}</p><p>${e(report.period?.start ?? '')} to ${e(report.period?.end ?? '')} (UTC)</p><p>Generated ${e(report.generatedAt ?? '')}</p>${sourceTable}${sections}${comparisonSection}${series}${limitations}<p>Integrity digest: ${e(report.digest)}</p></main></body></html>`;
}

export function renderReportCsv(report) {
  validateReportDocument(report);
  const rows = [['kind', 'section', 'source', 'metric', 'value', 'unit', 'source_status', 'synthetic']];
  for (const [key, value] of Object.entries({project_id: report.project?.id, project: report.project?.name, title: report.draft?.title, period_start: report.period?.start, period_end: report.period?.end, generated_at: report.generatedAt, digest: report.digest})) rows.push(['context', '', 'report', key, value, 'text', '', '']);
  const statuses = report.sourceStatus ?? {};
  for (const [section, value] of Object.entries(report.sections ?? {})) {
    for (const row of metricRows(value, section)) rows.push(['metric', row.section, row.source, row.metric, row.value, row.unit, statuses[row.source] ?? '', report.synthetic?.[row.source] ?? '']);
    for (const [key, context] of Object.entries(value ?? {})) {
      if ((key === 'web' || key === 'api') && metricRows(context, section).length) continue;
      rows.push(['context', section, '', key, context, typeof context === 'string' ? 'text' : 'json', '', '']);
    }
  }
  for (const [source, status] of Object.entries(statuses)) rows.push(['context', '', source, 'source_status', status, 'state', status, report.synthetic?.[source] ?? false]);
  const comparison = report.comparison ?? { state: 'not-calculated', reason: 'not-requested' };
  const { metrics: comparisonMetrics = {}, ...comparisonContext } = comparison;
  for (const [key, value] of Object.entries(comparisonContext)) rows.push(['context', 'Period comparison', '', key, value, typeof value === 'string' ? 'text' : 'json', '', '']);
  const webFields = new Set(['pageviews', 'visitors', 'sessions', 'bounceRate', 'avgDuration']);
  for (const [field, item] of Object.entries(comparisonMetrics)) {
    const source = webFields.has(field) ? 'web' : 'api';
    for (const [key, value] of Object.entries(item)) rows.push(['comparison', 'Period comparison', source, `${field}.${key}`, value, key === 'relativeChangePercent' ? 'percent' : item.unit, statuses[source] ?? '', report.synthetic?.[source] ?? false]);
  }
  for (const point of report.series ?? []) {
    for (const source of Object.keys(statuses)) {
      if (Object.hasOwn(point, source)) rows.push(['series', '', source, point.date, point[source], 'count', statuses[source], report.synthetic?.[source] ?? false]);
    }
  }
  for (const limitation of report.limitations ?? []) rows.push(['context', 'Limitations', '', 'limitation', limitation, 'text', '', '']);
  return `${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export function exportReportSnapshot(report, format = 'json') {
  if (!['json', 'html', 'csv'].includes(format)) invalid('format must be json, html, or csv.');
  const body = format === 'html' ? renderReportHtml(report) : format === 'csv' ? renderReportCsv(report) : renderReportJson(report);
  return { body, contentType: format === 'html' ? 'text/html; charset=utf-8' : format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8' };
}
