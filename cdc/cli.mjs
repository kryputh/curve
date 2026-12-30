#!/usr/bin/env node
import { readFileSync } from "node:fs";
import {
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
        'Use curve-cdk create NAME "a wallet", curve-cdk call NAME balance, curve-cdk join NAME ID, curve-cdk list or curve-cdk account.',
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
