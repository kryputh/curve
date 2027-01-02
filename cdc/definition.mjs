import { extra, modulePlan } from "./modules.mjs";
const units = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800 };
export function seconds(value) {
  const m = /^(\d+)\s*(second|minute|hour|day|week)s?$/i.exec(value);
  const n = m && Number(m[1]) * units[m[2].toLowerCase()];
  if (!Number.isSafeInteger(n) || n < 1 || n > 31536000)
    throw Error("Use a period from 1 second to 365 days.");
  return n;
}
export function amount(value) {
  if (
    !["string", "number"].includes(typeof value) ||
    !/^\d{1,12}(\.\d{1,7})?$/.test(value)
  )
    throw Error("Enter a positive asset amount with up to seven decimal places.");
  const [whole, fraction = ""] = String(value).split(".");
  const n = BigInt(whole) * 10000000n + BigInt(fraction.padEnd(7, "0"));
  if (n <= 0n) throw Error("Amount must be positive.");
  return n;
}
export function xlm(n) {
  return n / 10000000n + "." + String(n % 10000000n).padStart(7, "0");
}
export function integer(value, max = 4294967295) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max)
    throw Error("Expected an integer between 1 and " + max);
  return Number(value);
}
function text(s, max) {
  if (typeof s !== "string" || !s.trim() || Buffer.byteLength(s) > max)
    throw Error("Provide a label up to " + max + " bytes.");
  return s.trim();
}
function labels(values, max) {
  if (!Array.isArray(values) || values.length < 2 || values.length > max)
    throw Error("Provide 2 to " + max + " labels.");
  const out = values.map((s) => text(s, 128));
  if (new Set(out).size !== out.length) throw Error("Labels must be unique.");
  return out;
}
export function plan(kind, options = {}) {
  if (extra.includes(kind)) return modulePlan(kind, options);
  const keys = {
    vault: ["limit", "lock"],
    wallet: ["limit"],
    poll: ["question", "options", "duration"],
    workflow: ["stages", "selfService"],
    passes: ["title", "capacity"],
  };
  if (
    !Object.hasOwn(keys, kind) ||
    !options ||
    typeof options !== "object" ||
    Array.isArray(options)
  )
    throw Error("Invalid definition.");
  for (const k of Object.keys(options))
    if (!keys[kind].includes(k))
      throw Error("Unsupported " + kind + " rule: " + k);
  const o = options;
  switch (kind) {
    case "vault":
    case "wallet":
      return {
        kind,
        delay: o.lock === undefined ? 0 : seconds(o.lock),
        cap: o.limit === undefined ? "0" : String(amount(o.limit)),
      };
    case "poll":
      return {
        kind,
        question: text(o.question, 1024),
        options: labels(o.options, 32),
        duration: seconds(o.duration),
      };
    case "passes":
      return {
        kind,
        title: text(o.title, 256),
        capacity: integer(o.capacity, 10000),
      };
    case "workflow":
      if (o.selfService !== undefined && typeof o.selfService !== "boolean")
        throw Error("selfService must be true or false.");
      return {
        kind,
        stages: labels(o.stages, 16),
        selfService: o.selfService ?? false,
      };
  }
}

// Anchored grammar. Never ignore an unknown restriction on a financial app.
export function define(description) {
  const s = text(description, 6000).replace(
    /^(?:create |make |build )?(?:a |an )?/i,
    "",
  );
  let m =
    /^(vault|wallet)(?: locked for (\d+ ?[a-z]+))?(?: with a limit of (\d+(?:\.\d+)?) XLM)?$/i.exec(
      s,
    );
  if (m)
    return plan(m[1].toLowerCase(), {
      ...(m[2] ? { lock: m[2] } : {}),
      limit: m[3],
    });
  m = /^(\d+) (?:tickets?|passes|coupons?) for (.+)$/i.exec(s);
  if (m) return plan("passes", { capacity: m[1], title: m[2] });
  m = /^poll for (\d+ ?[a-z]+):\s*(.+)$/i.exec(s);
  if (m) {
    const [question, ...options] = m[2].split("|");
    return plan("poll", { question, options, duration: m[1] });
  }
  m = /^(self-service )?workflow:\s*(.+)$/i.exec(s);
  if (m)
    return plan("workflow", { stages: m[2].split(">"), selfService: !!m[1] });
  throw Error(
    "Unsupported rules. Try “a vault locked for 7 days”, “a wallet”, “50 tickets for Dinner”, “a poll for 2 days: Where? | Lagos | London” or “workflow: new > ready > delivered”.",
  );
}
