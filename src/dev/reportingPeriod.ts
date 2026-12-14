export function customReportingPeriod(from: string, to: string) {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)
    || !Number.isFinite(start) || !Number.isFinite(end)
    || new Date(start).toISOString().slice(0, 10) !== from
    || new Date(end).toISOString().slice(0, 10) !== to) {
    throw new Error('Choose valid start and end dates.');
  }
  const days = (end - start) / 86_400_000 + 1;
  if (days < 1 || days > 731) throw new Error('Choose a date range between 1 and 731 days.');
  return {from, to, days, query: new URLSearchParams({from, to}).toString()};
}
