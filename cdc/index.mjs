import { createCatalog, starters } from "./catalog.mjs";
export { createCatalog, starters };
export const catalog = createCatalog();
export const launch = (key, name, overrides) =>
  catalog.deploy(key, name, test, overrides);
import { runtime } from "./runtime.mjs";
import { parseHTML, deployHTML } from "./html.mjs";
export { parseHTML };
export const html = (markup) => deployHTML(markup, test);
const test = runtime(process.env.CURVE_LOCAL === "1" ? "local" : "testnet");
export const {
  payments,
  vault,
  wallet,
  passes,
  poll,
  workflow,
  app,
  define,
  create,
  account,
  list,
  join,
  call,
} = test;
let production;
export function mainnet() {
  if (process.env.CURVE_ENABLE_MAINNET !== "YES")
    throw Error(
      "Mainnet is disabled. Review the rules and explicitly set CURVE_ENABLE_MAINNET=YES.",
    );
  if (!production) {
    const { payments, call, list, account, join, ensure } = runtime("mainnet");
    production = { payments, call, list, account, join, ensure };
  }
  const { payments, call, list, account, join } = production;
  return { payments, call, list, account, join };
}
export async function promote(instance) {
  mainnet();
  const { name, rules } = await test.source(
    typeof instance === "function" ? await instance() : await instance,
  );
  return production.ensure(name, rules);
}
export const wallets = Object.freeze({ wallet, vault });
export const dapps = Object.freeze({ poll, passes, workflow });
export const CDC = {
  catalog,
  createCatalog,
  launch,
  html,
  parseHTML,
  payments,
  wallets,
  dapps,
  vault,
  wallet,
  passes,
  poll,
  workflow,
  app,
  define,
  create,
  account,
  list,
  join,
  call,
  promote,
  mainnet,
};
export default CDC;
