import { inspect } from "./abi.mjs";
export { inspect };
import { library } from "./library/index.mjs";
export { library };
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
  contract,
  openContract,
  budget,
  notice,
  joint,
  invoice,
  gift,
  store,
  roles,
  credentials,
  registry,
  treasury,
  ballot,
  passbook,
  requests,
  escrow,
  vesting,
  crowdfund,
  split,
  assets,
  exchange,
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
    const { assets, exchange, payments, call, list, account, join, ensure } =
      runtime("mainnet");
    production = {
      assets,
      exchange,
      payments,
      call,
      list,
      account,
      join,
      ensure,
    };
  }
  const { assets, exchange, payments, call, list, account, join } = production;
  return { assets, exchange, payments, call, list, account, join };
}
export async function promote(instance) {
  mainnet();
  const { name, rules } = await test.source(
    typeof instance === "function" ? await instance() : await instance,
  );
  return production.ensure(name, rules);
}
export const wallets = Object.freeze({
  wallet,
  vault,
  treasury,
  budget,
  notice,
  joint,
});
export const dapps = Object.freeze({
  roles,
  credentials,
  registry,
  poll,
  passes,
  workflow,
  ballot,
  passbook,
  requests,
});
export const finance = Object.freeze({
  escrow,
  vesting,
  crowdfund,
  split,
  invoice,
  gift,
  store,
});
export const CDC = {
  inspect,
  contract,
  openContract,
  budget,
  notice,
  joint,
  invoice,
  gift,
  store,
  roles,
  credentials,
  registry,
  library,
  finance,
  treasury,
  ballot,
  passbook,
  requests,
  escrow,
  vesting,
  crowdfund,
  split,
  catalog,
  createCatalog,
  launch,
  html,
  parseHTML,
  assets,
  exchange,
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
