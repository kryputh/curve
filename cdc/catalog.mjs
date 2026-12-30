import { plan } from "./definition.mjs";

function record(value, allowed) {
  if (
    !value ||
    Object.getPrototypeOf(value) !== Object.prototype ||
    Object.keys(value).some((key) => allowed && !allowed.includes(key))
  )
    throw Error("Expected a plain object with supported fields.");
}

function label(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 128)
    throw Error("Expected a nonempty catalog label of at most 128 characters.");
  return value.trim();
}

function configuration(kind, options) {
  record(options);
  const copy = structuredClone(options);
  for (const [key, value] of Object.entries(copy)) {
    if (
      Array.isArray(value) &&
      ["options", "stages", "features", "recipients", "shares"].includes(key)
    ) {
      if (
        Array.from(value).some(
          (item) =>
            typeof item !== "string" &&
            !(key === "shares" && Number.isInteger(item)),
        )
      )
        throw Error("Expected a list of strings.");
      Object.freeze(value);
    } else if (!["string", "number", "boolean"].includes(typeof value)) {
      throw Error("Invalid option value.");
    }
  }
  plan(kind, copy);
  return Object.freeze(copy);
}

function blueprint(input) {
  record(input, ["slug", "name", "category", "section", "kind", "options"]);
  const { slug, name, category, section, kind, options } = input;
  if (
    typeof slug !== "string" ||
    slug.length > 96 ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
  )
    throw Error("Expected a lowercase hyphenated slug.");
  if (typeof kind !== "string") throw Error("Expected a module name.");
  return Object.freeze({
    slug,
    name: label(name),
    category: label(category),
    section: label(section),
    kind,
    options: configuration(kind, options),
  });
}

export const starters = Object.freeze(
  [
    {
      slug: "travel-wallet",
      name: "Travel wallet",
      category: "Finance",
      section: "Spending",
      kind: "wallet",
      options: { limit: "25" },
    },
    {
      slug: "rent-reserve",
      name: "Rent reserve",
      category: "Finance",
      section: "Savings",
      kind: "vault",
      options: { lock: "30 days" },
    },
    {
      slug: "workshop-seats",
      name: "Workshop seats",
      category: "Community",
      section: "Events",
      kind: "passes",
      options: { title: "Stellar developer workshop", capacity: 40 },
    },
    {
      slug: "meetup-time",
      name: "Meetup time",
      category: "Community",
      section: "Events",
      kind: "poll",
      options: {
        question: "When should we meet?",
        options: ["Saturday morning", "Sunday afternoon"],
        duration: "3 days",
      },
    },
    {
      slug: "grant-review",
      name: "Grant review",
      category: "Community",
      section: "Grants",
      kind: "workflow",
      options: {
        stages: ["Submitted", "In review", "Decision issued"],
        selfService: false,
      },
    },
    {
      slug: "course-progress",
      name: "Course progress",
      category: "Education",
      section: "Learning",
      kind: "workflow",
      options: {
        stages: ["Enrolled", "Started", "Finished"],
        selfService: true,
      },
    },
    {
      slug: "team-expenses",
      name: "Team expenses",
      category: "Wallets",
      section: "Treasuries",
      kind: "treasury",
      options: { features: ["cap", "reserve", "allowance"] },
    },
    {
      slug: "member-election",
      name: "Member election",
      category: "Governance",
      section: "Voting",
      kind: "ballot",
      options: {
        features: ["invite", "withdraw", "revise"],
        options: ["Yes", "No"],
        duration: "7 days",
      },
    },
    {
      slug: "door-list",
      name: "Door list",
      category: "Access",
      section: "Check-in",
      kind: "passbook",
      options: { features: ["invite", "redeem"], capacity: 100 },
    },
    {
      slug: "appeals",
      name: "Appeals desk",
      category: "DApps",
      section: "Review",
      kind: "requests",
      options: { features: ["appeal", "cancel", "amend"] },
    },
    {
      slug: "community-fund",
      name: "Community fund",
      category: "Finance",
      section: "Fundraising",
      kind: "crowdfund",
      options: { goal: 1000, duration: "30 days" },
    },
  ].map(blueprint),
);

const fold = (text) => text.trim().toLowerCase();

export function createCatalog(initial = starters) {
  const entries = [];
  const aliases = new Map();
  const indexes = { category: new Map(), section: new Map(), kind: new Map() };

  function declareAll(batch) {
    if (!Array.isArray(batch)) throw Error("Expected an array of blueprints.");
    const additions = Array.from(batch, blueprint);
    const pending = new Map();
    for (const item of additions) {
      for (const key of new Set([item.slug, fold(item.name)])) {
        if (aliases.has(key) || pending.has(key))
          throw Error("Duplicate catalog name or slug.");
        pending.set(key, item);
      }
    }
    for (const [key, item] of pending) aliases.set(key, item);
    for (const item of additions) {
      entries.push(item);
      for (const [field, index] of Object.entries(indexes)) {
        const key = fold(item[field]);
        if (!index.has(key)) index.set(key, new Set());
        index.get(key).add(item);
      }
    }
    return additions;
  }

  function filter(criteria = {}) {
    record(criteria, ["category", "section", "kind", "query"]);
    const groups = [];
    for (const [field, index] of Object.entries(indexes)) {
      if (criteria[field] !== undefined)
        groups.push(index.get(fold(label(criteria[field]))) ?? new Set());
    }
    groups.sort((a, b) => a.size - b.size);
    const query = fold(criteria.query ?? "");
    const matches = [];
    for (const item of groups[0] ?? entries) {
      if (!groups.every((group) => group.has(item))) continue;
      if (
        !query ||
        [item.name, item.slug, item.kind, item.category, item.section].some(
          (value) => fold(value).includes(query),
        )
      )
        matches.push(item);
    }
    return matches;
  }

  function find(key) {
    return aliases.get(fold(label(key)));
  }

  function use(key, overrides = {}) {
    const item = find(key);
    if (!item) throw Error("Unknown blueprint.");
    record(overrides);
    return blueprint({ ...item, options: { ...item.options, ...overrides } });
  }

  async function deploy(key, instanceName, cdc, overrides = {}) {
    const { kind, options } = use(key, overrides);
    if (
      typeof instanceName !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,95}$/.test(instanceName)
    )
      throw Error("Invalid instance name.");
    if (typeof cdc?.[kind] !== "function") throw Error("Missing CDC method.");
    return cdc[kind](instanceName, options);
  }

  declareAll(initial);
  return Object.freeze({
    get size() {
      return entries.length;
    },
    declare: (item) => declareAll([item])[0],
    declareAll,
    find,
    filter,
    use,
    deploy,
    categories: () =>
      Array.from(
        indexes.category.values(),
        (group) => group.values().next().value.category,
      ),
    sections(category) {
      const groups = new Map();
      for (const { section } of filter({ category }))
        groups.set(fold(section), section);
      return [...groups.values()];
    },
  });
}
