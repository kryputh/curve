import { parseAsset } from "./native.mjs";
export function promotionRules(rules, options = {}) {
  if (
    !options ||
    typeof options !== "object" ||
    Array.isArray(options) ||
    Object.keys(options).some((k) => k !== "asset" && k !== "quote")
  )
    throw Error("Expected optional Mainnet asset and quote mappings.");
  if (rules.assetId && rules.assetId !== "XLM" && options.asset === undefined)
    throw Error(
      "Choose the Mainnet asset explicitly. Testnet issuers are not mapped automatically.",
    );
  if (options.asset !== undefined) parseAsset(options.asset);
  if (options.quote !== undefined && rules.quote === undefined)
    throw Error("Quote mapping requires a contract with a second asset.");
  if (rules.quote !== undefined && rules.quote !== "XLM" && options.quote === undefined)
    throw Error(
      "Choose the Mainnet quote asset explicitly. Testnet collateral issuers are not mapped automatically.",
    );
  if (options.quote !== undefined) parseAsset(options.quote);
  return {
    ...rules,
    ...(options.asset === undefined ? {} : { assetId: options.asset }),
    ...(options.quote === undefined ? {} : { quote: options.quote }),
  };
}
