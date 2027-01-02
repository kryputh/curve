import { parseAsset } from "./native.mjs";
export function promotionRules(rules, options = {}) {
  if (
    !options ||
    typeof options !== "object" ||
    Array.isArray(options) ||
    Object.keys(options).some((k) => k !== "asset")
  )
    throw Error("Expected optional Mainnet asset mapping.");
  if (rules.assetId && rules.assetId !== "XLM" && options.asset === undefined)
    throw Error(
      "Choose the Mainnet asset explicitly. Testnet issuers are not mapped automatically.",
    );
  if (options.asset !== undefined) parseAsset(options.asset);
  return {
    ...rules,
    ...(options.asset === undefined ? {} : { assetId: options.asset }),
  };
}
