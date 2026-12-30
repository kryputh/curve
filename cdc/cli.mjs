#!/usr/bin/env node
import { create, join, list, call, account, define } from "./index.mjs";

const [op, name, ...args] = process.argv.slice(2);
async function run() {
  switch (op) {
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
        'Use curve create NAME "a wallet", curve call NAME balance, curve join NAME ID, curve list or curve account.',
      );
  }
}
try {
  console.log(JSON.stringify((await run()) ?? { confirmed: true }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
