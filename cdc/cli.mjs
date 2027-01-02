#!/usr/bin/env node
import CDC from "./index.mjs";
import { extra } from "./modules.mjs";
import { readFileSync } from "node:fs";
import {
  library,
  html,
  promote,
  create,
  join,
  list,
  call,
  account,
  define,
} from "./index.mjs";

const [op, name, ...args] = process.argv.slice(2);
async function run() {
  switch (op) {
    case "--version":
      return JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
    case "--help":
    case "help":
      return {commands:["curve-cdc deploy KIND NAME JSON_OPTIONS", "curve-cdc call NAME ACTION [ARG...]", "curve-cdc join NAME CONTRACT_ID", "curve-cdc html FILE", "curve-cdc library", "curve-cdc sectors [SECTOR_ID]", "curve-cdc account", "curve-cdc list"],example:'curve-cdc deploy quota api \'{"capacity":100,"duration":"1 day"}\''};
    case "deploy": {
      const [instanceName, json="{}", ...remaining]=args;
      if(![...extra,"wallet","vault","passes","poll","workflow"].includes(name) || !instanceName || remaining.length) throw Error("Use curve-cdc deploy KIND NAME JSON_OPTIONS.");
      let options;
      try { options=JSON.parse(json); } catch { throw Error("Options must be valid JSON."); }
      return CDC[name](instanceName,options);
    }
    case "library":
      return library.sections();
    case "sectors":
      if (args.length) throw Error("Use curve-cdc sectors [SECTOR_ID].");
      return name ? CDC.sectors.get(name) : CDC.sectors.list();
    case "html":
      return html(readFileSync(name, "utf8"));
    case "promote":
      return promote(name);
    case "create":
      return create(name, args.join(" "));
    case "define":
      return define([name, ...args].join(" "));
    case "list":
      return list();
    case "account":
      return account();
    case "join":
      return join(name, args[0]);
    case "call":
      return call(name, args[0], args.slice(1));
    default:
      throw Error(
        'Use curve-cdc create NAME "a wallet", curve-cdc call NAME balance, curve-cdc join NAME ID, curve-cdc list or curve-cdc account.',
      );
  }
}
if (op === "bridge") {
  await (await import("./bridge.mjs")).bridge();
} else
  try {
    console.log(JSON.stringify((await run()) ?? { confirmed: true }, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
