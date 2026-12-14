/** Deterministic UI sample adapter. These observations are never live collection. */
export type MetricEndpoint = {
  id: string;
  name: string;
  service: string;
  requests: number;
  p50: number;
  p95: number;
  errorRate: number;
  health: string;
  lifecycle: string;
};
export const WEB_WIDGETS = ["activity", "quality", "sources", "mix"] as const;
export const API_WIDGETS = ["health", "volume", "failures", "traces"] as const;
export type WidgetId =
  | "latency"
  | (typeof WEB_WIDGETS)[number]
  | (typeof API_WIDGETS)[number];
export function widgetOrder(
  saved: unknown,
  allowed: readonly string[],
): string[] {
  const valid = Array.isArray(saved)
    ? saved.filter(
        (id): id is string => typeof id === "string" && allowed.includes(id),
      )
    : [];
  return [...new Set([...valid, ...allowed])];
}
export function moveWidget(
  order: string[],
  id: string,
  destination: string,
): string[] {
  if (!order.includes(id) || !order.includes(destination) || id === destination)
    return order;
  const next = order.filter((value) => value !== id);
  next.splice(order.indexOf(destination), 0, id);
  return next;
}
export function advanceEndpointSamples<T extends MetricEndpoint>(
  rows: T[],
  tick: number,
): T[] {
  if (!Number.isSafeInteger(tick) || tick < 0)
    throw new RangeError("Sample tick must be a non-negative integer");
  return rows.map((row, index) => ({
    ...row,
    requests:
      row.requests +
      (row.lifecycle === "Active" ? tick * (3 + (index % 4)) : 0),
  }));
}
const partition = (total: number, names: string[], weights: number[]) => {
  let assigned = 0;
  const all = weights.reduce((a, b) => a + b, 0);
  return names.map((name, index) => {
    const count =
      index === names.length - 1
        ? total - assigned
        : Math.floor((total * weights[index]) / all);
    assigned += count;
    return { name, count, share: total ? (count / total) * 100 : 0 };
  });
};
export function webWidgetSample(tick: number, days = 30) {
  if (
    !Number.isSafeInteger(tick) ||
    tick < 0 ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 731
  )
    throw new RangeError("Invalid sample interval");
  const views = Math.round((29332 * days) / 30) + tick * 13;
  const heatmap = Array.from({ length: 5 }, (_, day) =>
    Array.from({ length: 32 }, (_, slot) => {
      if (day === 4 && slot > 25) return null;
      return (
        Math.max(
          0,
          Math.round(
            9 +
              Math.exp(-((slot - 18) ** 2) / 44) * 54 +
              Math.sin(day * 17 + slot * 9) * 18,
          ),
        ) + (day === 4 && slot === 25 ? tick * 13 : 0)
      );
    }),
  );
  return {
    views,
    visitors: Math.round((21119 * days) / 30) + tick * 7,
    heatmap,
    sources: partition(
      views,
      ["Direct", "Organic search", "Referrals", "Social", "Other"],
      [14138, 7832, 4136, 1877, 1349],
    ),
    browsers: partition(
      Math.round((21119 * days) / 30) + tick * 7,
      ["Chrome", "Safari", "Firefox", "Edge"],
      [62, 22, 9, 7],
    ),
    checks: [
      { name: "Coverage", value: 97.8 },
      { name: "Schema", value: 99.6 },
      { name: "Privacy", value: 100 },
    ],
  };
}
export function requestSampleIntervals(total: number, buckets = 14): number[] {
  if (!Number.isSafeInteger(total) || total < 0)
    throw new RangeError("Invalid request total");
  if (!Number.isInteger(buckets) || buckets < 1 || buckets > 240) throw new RangeError('Invalid interval count');
  return partition(
    total,
    Array.from({ length: buckets }, (_, i) => String(i)),
    Array.from({ length: buckets }, (_, i) => buckets > 14 ? 2 + Math.abs(Math.sin(i * 1.7)) * 4 + (i % 7 === 0 ? 15 : 0) + (i % 11 === 3 ? 10 : 0) : 3 + Math.abs(Math.sin(i * 2.2)) * 5),
  ).map((row) => row.count);
}
export function apiWidgetSummary(rows: MetricEndpoint[]) {
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const failures = rows.reduce(
    (sum, row) => sum + Math.round((row.requests * row.errorRate) / 100),
    0,
  );
  const active = rows.filter((row) => row.lifecycle === "Active");
  return {
    requests,
    failures,
    success: requests ? ((requests - failures) / requests) * 100 : null,
    attention: active.filter(
      (row) => row.health === "slow" || row.health === "errors",
    ).length,
    services: [...new Set(active.map((row) => row.service))].map((name) => ({
      name,
      attention: active.filter(
        (row) =>
          row.service === name &&
          (row.health === "slow" || row.health === "errors"),
      ).length,
    })),
    errors: active
      .filter((row) => row.errorRate > 0)
      .map((row) => ({
        id: row.id,
        name: row.name,
        count: Math.round((row.requests * row.errorRate) / 100),
      }))
      .sort((a, b) => b.count - a.count),
  };
}
