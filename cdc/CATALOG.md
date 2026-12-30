# CDC blueprint catalog

A blueprint names one reusable configuration of a CDC module. The catalog ships with eleven examples across ten modules. It stores definitions in memory. Browsing, declaring and customizing them never creates an account or sends a transaction.

| Category | Section | Blueprint | Slug | Module |
|---|---|---|---|---|
| Finance | Spending | Travel wallet | travel-wallet | wallet |
| Finance | Savings | Rent reserve | rent-reserve | vault |
| Community | Events | Workshop seats | workshop-seats | passes |
| Community | Events | Meetup time | meetup-time | poll |
| Community | Grants | Grant review | grant-review | workflow |
| Education | Learning | Course progress | course-progress | workflow |
| Wallets | Treasuries | Team expenses | team-expenses | treasury |
| Governance | Voting | Member election | member-election | ballot |
| Access | Check-in | Door list | door-list | passbook |
| DApps | Review | Appeals desk | appeals | requests |
| Finance | Fundraising | Community fund | community-fund | crowdfund |

The names describe suggested uses. Grant review tracks stages only. It does not award funds. The travel wallet limit applies per transfer.

## Browse and customize

Run these examples from the CDC directory in Node.

```js
import { createCatalog } from "./catalog.mjs";

const catalog = createCatalog();
console.log(catalog.categories());
console.log(catalog.sections("Community"));
console.table(catalog.filter({ category: "Community", section: "Events" }));
console.log(catalog.find("Workshop seats"));
const larger = catalog.use("workshop-seats", { capacity: 80 });
console.log(larger.options);
```

## Add your own library

```js
catalog.declare({
  slug: "repair-desk",
  name: "Repair desk",
  category: "Operations",
  section: "Maintenance",
  kind: "workflow",
  options: { stages: ["Received", "Diagnosed", "Repaired", "Collected"] },
});

// Save to your own storage and reload without duplicating the starters.
const json = JSON.stringify(catalog.filter());
const restored = createCatalog([]);
restored.declareAll(JSON.parse(json));
console.log(restored.size);
```

Every blueprint requires all six fields. Use lowercase ASCII letters, digits and single separating hyphens for slugs up to 96 characters. Names, categories and sections accept up to 128 characters. Names and slugs share a case-insensitive namespace. Use CDC constructor options for the selected kind, including an empty object for default wallet or vault settings. Each batch is validated in full before insertion.

## Deploy deliberately

```js
import cdc from "./index.mjs";

// Review the runtime network, signer and rules before executing this call.
const client = await catalog.deploy("Workshop seats", "June workshop", cdc, { capacity: 80 });
console.log(client.id);
```

The first argument selects the blueprint by slug or display name. The second names the deployed instance. The injected runtime controls network access, signing, and how existing instances are handled. Deployment passes the validated options to the corresponding runtime method.

## API

- `createCatalog(initial = starters)` creates an independent catalog. `starters` is also exported.
- `size` counts blueprints. `declare(item)` returns the stored item. `declareAll(items)` returns the stored batch.
- `categories()` and `sections(category)` list distinct labels.
- `filter({ category, section, kind, query } = {})` combines exact case-insensitive indexed filters with optional substring search over names, slugs, categories, sections and kinds. The smallest matching index is searched first. Free text alone scans all entries. Results retain insertion order.
- `find(slugOrName)` uses an exact case-insensitive index and returns the stored blueprint or `undefined`.
- `use(slugOrName, overrides = {})` returns a validated frozen copy. Overrides replace individual options, including entire arrays. Missing blueprints throw.
- `await deploy(slugOrName, instanceName, runtime, overrides = {})` returns the runtime client.

Run `node --test catalog.test.mjs` to exercise the API. The scale test creates 2,500 distinct wallet limits in memory. These fixtures remain separate from the shipped catalog.
