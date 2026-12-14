const day = 86400000;
export class ReportingPeriodError extends Error { status = 400; }

/** Calendar dates only: retained daily aggregates cannot answer partial days. */
export function reportingPeriod(query = {}, now = new Date()) {
  const custom = query.from !== undefined || query.to !== undefined;
  if (!custom) {
    const days = [1,7,30,90,365,731].includes(Number(query.days)) ? Number(query.days) : 30;
    const start = new Date(now); start.setUTCHours(0,0,0,0); start.setUTCDate(start.getUTCDate() - days + 1);
    return { start, end:new Date(now), days, custom:false };
  }
  if (query.days !== undefined) throw new ReportingPeriodError('Use from/to or days, not both.');
  const parse = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new ReportingPeriodError('Provide both from and to as UTC YYYY-MM-DD dates.');
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) throw new ReportingPeriodError('Invalid UTC calendar date.');
    return date;
  };
  const start = parse(query.from), last = parse(query.to);
  const days = (last - start) / day + 1;
  if (days < 1 || days > 731) throw new ReportingPeriodError('Choose an ordered range of at most 731 UTC days.');
  if (last.toISOString().slice(0,10) > now.toISOString().slice(0,10)) throw new ReportingPeriodError('Reporting dates cannot be in the future.');
  return { start, end:new Date(Math.min(last.getTime() + day - 1, now.getTime())), days, custom:true };
}
