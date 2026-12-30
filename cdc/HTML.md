# Author Curve apps with HTML

Run `curve-cdk html apps.html` to deploy from a file. Use `await CDK.html(markup)` from a Node project.

Save this fragment as `apps.html`. The tags describe five independent apps. Loading this text in a browser will not deploy anything.

```html
<curve-wallet name="Tips" limit="5"></curve-wallet>
<curve-vault name="Savings" lock="7 days" limit="100"></curve-vault>
<curve-passes name="Doors" title="Meet &amp; Greet" capacity="50"></curve-passes>
<curve-poll name="City" question="Where next?" options="Lagos|London" duration="2 days"></curve-poll>
<curve-workflow name="Orders" stages="Received|Packed|Delivered" self-service="false"></curve-workflow>
```

Run this example in Node from the CDK directory. Review the parsed definitions and selected network before enabling deployment.

```js
import { readFile } from "node:fs/promises";
import cdk from "./index.mjs";
import { parseHTML, deployHTML } from "./html.mjs";

const html = await readFile("apps.html", "utf8");
console.log(parseHTML(html));
if (process.argv.includes("--deploy")) {
  const apps = await deployHTML(html, cdk);
  console.log(apps.Doors.id);
}
```

## Rules

- Use a fragment up to 64 KiB with lowercase tags, quoted attributes and explicit closing tags. Only whitespace may appear inside or between tags. No document wrapper, comments, scripts, handlers or interpolation. Escape special characters with `&amp;`, `&lt;`, `&gt;`, `&quot;` or `&apos;`.
- Give each app a distinct name of up to 96 characters. Start with an ASCII letter or digit. Spaces, dots, underscores and hyphens are also allowed after the first character. Object prototype keys, `prototype` and `then` are reserved.
- Wallet and vault limits are optional positive XLM amounts with at most seven decimal places. Only vaults accept an optional lock. Durations use whole seconds, minutes, hours, days or weeks up to 365 days.
- Passes require a title and capacity from 1 to 10,000. Polls require a question, duration and 2–32 options. Workflows require 2–16 stages. Separate distinct labels with `|`. Each label may use up to 128 UTF-8 bytes. Workflow self-service defaults to false. Set it to true to let creators advance their own records.
- Keep secrets out of all fields. Assume labels and rules are public. The parser rejects unknown attributes and likely Stellar secret seeds but cannot detect arbitrary confidential text. Treat parsed values as data and never inject them into a page as raw HTML.

Parsing performs no writes. Deployment validates every definition and checks the required CDK methods before calling them in document order. The returned object maps names to clients. Deployment is **not atomic**. If a later call fails, earlier deployments may remain. Inspect `await cdk.list()` before retrying.
