import {parseAsset} from "./stellar-assets.mjs";
import { StrKey } from "@stellar/stellar-sdk";
import { library } from "./library/index.mjs";
import { encode, inspect } from "./abi.mjs";
import { amount, seconds, integer, xlm } from "./definition.mjs";
import {direct} from "./direct.mjs";
export const products = {
  ...Object.fromEntries(Object.entries(direct).map(([k,v])=>[k,v.fields])),
  budget: ["amount"],
  notice: ["duration"],
  joint: ["beneficiary"],
  invoice: ["amount"],
  gift: ["beneficiary", "amount", "duration"],
  store: ["amount", "capacity"],
  roles: [],
  credentials: ["duration"],
  registry: [],
};
const fields = {
  ...products,
  treasury: [],
  ballot: ["options", "duration"],
  passbook: ["capacity"],
  requests: [],
  vesting: ["beneficiary", "duration"],
  escrow: ["seller", "amount", "duration"],
  crowdfund: ["goal", "duration"],
  split: ["recipients", "shares"],
};
export const extra = Object.keys(fields);
const scalable = ["treasury", "ballot", "passbook", "requests"];
function destination(value) {
  if (typeof value !== "string" || !StrKey.isValidEd25519PublicKey(value))
    throw Error("Expected a funded Stellar G address.");
  return value;
}
export function modulePlan(kind, o = {}) {
  const variant = scalable.includes(kind);
  const allowed = fields[kind];
  if (
    !o ||
    typeof o !== "object" ||
    Array.isArray(o) ||
    Object.keys(o).some(
      (k) => !allowed.includes(k) && !(variant && k === "features"),
    )
  )
    throw Error("Invalid options for " + kind);
  const rules = { kind };
  if (variant) rules.digest = library.select(kind, o.features);
  for (const key of allowed) {
    const v = o[key];
    switch (key) {
      case "quote":
        parseAsset(v); rules.quote=v; break;
      case "fee":
      case "interest":
        if(!/^\d+$/.test(String(v)) || Number(v)>(key==="fee"?100:10000))throw Error("Invalid "+key+" basis points.");
        rules[key]=Number(v); break;
      case "seller":
      case "beneficiary":
        rules[key] = destination(v);
        break;
      case "goal":
      case "amount":
        rules[key] = String(amount(v));
        break;
      case "capacity":
        rules[key] = integer(v);
        break;
      case "cliff":
      case "duration":
        rules[key] = seconds(v);
        break;
      case "options":
        if (
          !Array.isArray(v) ||
          v.length < 2 ||
          v.length > 32 ||
          v.some(
            (s) =>
              typeof s !== "string" || !s.trim() || Buffer.byteLength(s) > 128,
          ) ||
          new Set(v).size !== v.length
        )
          throw Error("Provide 2–32 unique choices.");
        rules.options = [...v];
        break;
      case "recipients":
        if (
          !Array.isArray(v) ||
          v.length < 2 ||
          v.length > 16 ||
          new Set(v).size !== v.length
        )
          throw Error("Provide 2–16 unique recipients.");
        rules[key] = v.map(destination);
        break;
      case "shares":
        if (
          !Array.isArray(v) ||
          v.length !== rules.recipients.length ||
          v.map((x) => integer(x, 10000)).reduce((a, b) => a + b, 0) !== 10000
        )
          throw Error(
            "Use one positive share per recipient totaling 10000 basis points.",
          );
        rules[key] = v.map(Number);
        break;
    }
  }
  return rules;
}
export function constructorArgs(wasm, rules, signer, asset, network) {
  const values = { ...rules, owner: signer, buyer: signer, asset, ...(rules.quote?{quote:parseAsset(rules.quote).contractId(network)}:{}) };
  const ctor = inspect(wasm).methods.find((m) => m.name === "__constructor");
  return encode(
    wasm,
    "__constructor",
    Object.fromEntries(ctor.inputs.map(({ name }) => [name, values[name]])),
  );
}
const reads = new Set(
  "administrator balance options results closes pass remaining redeemed reference status expires total collected pledged deadline end claimed available ready pending proposal recipient purchased price has valid holder taken resolve recipients shares".split(
    " ",
  ),
);
const actor = {
  buy: "buyer",
  purchased: "buyer",
  register: "user",
  release: "user",
  deposit: "from",
  draw: "delegate",
  vote: "voter",
  revise: "voter",
  withdraw: "voter",
  submit: "user",
  claim: "holder",
  transfer: "holder",
  surrender: "holder",
  contribute: "backer",
  refund: "backer",
  pledged: "backer",
  pay: "payer",
};
export function bind(base, wasm, signer, run) {
  const arities = {};
  const policy = direct[base.kind];
  const signers = policy?.actors ?? actor;
  for (const { name, inputs, outputs } of inspect(wasm).methods) {
    if (name.startsWith("__")) continue;
    if (name === "send") inputs.reverse();
    const params = inputs.filter((f) => f.name !== signers[name]);
    arities[name] = params.length;
    base[name] = async (...values) => {
      if (values.length !== params.length)
        throw Error(
          "Expected " + name + "(" + params.map((p) => p.name).join(", ") + ")",
        );
      let i = 0;
      const args = {};
      for (const field of inputs) {
        let v = field.name === signers[name] ? signer : values[i++];
        if (field.type === "i128")
          v =
            ["allowance", "reserve"].includes(name) && [0, "0"].includes(v)
              ? "0"
              : String(amount(v));
        if (!policy && field.name === "choice") v = integer(v, 32) - 1;
        if (field.type === "bool") {
          if (![true, false, "true", "false"].includes(v))
            throw Error("Expected true or false.");
          v = String(v) === "true";
        }
        if (field.type === "Address") destination(v);
        args[field.name] = v;
      }
      const result = await run(name, encode(wasm, name, args), policy ? policy.reads.includes(name) : reads.has(name));
      if (outputs[0] === "i128") return xlm(result);
      if (outputs[0] === "Vec<i128>") return result.map(xlm);
      if (outputs[0] === "u64") return new Date(Number(result) * 1000);
      return result;
    };
  }
  return Object.defineProperty(base, "arity", { value: arities });
}
