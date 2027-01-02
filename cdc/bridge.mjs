import { extra } from "./modules.mjs";
import CDC from "./index.mjs";
const allowed = [...extra, "vault", "wallet", "poll", "passes", "workflow"];
export async function request(q) {
  if (!q || typeof q !== "object" || Array.isArray(q))
    throw Error("Expected an operation.");
  const {
    op,
    name,
    kind,
    options,
    invite,
    action,
    params = [],
    network = "testnet",
  } = q;
  if (!["testnet", "mainnet"].includes(network))
    throw Error("Unknown network.");
  if (op === "promote") return CDC.promote(name, q.options);
  if(q.asset!==undefined && op!=="create")throw Error("Asset selection applies to contract creation.");
  const base=network==="testnet"?CDC:CDC.mainnet();
  const target=q.asset===undefined?base:base.usingAsset(q.asset);
  switch (op) {
    case "accounts":
    case "claimables":
    case "assets":
    case "exchange":
    case "payments": {
      const operations = {
        accounts: ["create", "data", "read"],
        claimables: ["send", "claim"],
        assets: ["id", "trust", "balance", "send", "burn", "issue"],
        exchange: ["sell", "swap", "cancel"],
        payments: ["send", "split"],
      };
      if (!operations[op].includes(action) || !Array.isArray(params))
        throw Error("Unknown native action.");
      return target[op][action](...params);
    }
    case "library":
      return CDC.library.sections();
    case "contract":
      if (network !== "testnet" || typeof q.wasm !== "string")
        throw Error("Expected base64 WASM on Testnet.");
      return CDC.contract(name, Buffer.from(q.wasm, "base64"), q.args);
    case "query":
    case "invoke":
      if (network !== "testnet") throw Error("Imports are Testnet-only.");
      return CDC.openContract(name)[op](q.method, q.args);
    case "account":
      return target.account();
    case "list":
      return target.list();
    case "create":
      if (!allowed.includes(kind))
        throw Error("Create a supported CDC definition.");
      return target[kind](name, options);
    case "join":
      return target.join(name, invite);
    case "call":
      if (
        typeof action !== "string" ||
        !Array.isArray(params) ||
        params.some((x) => typeof x !== "string")
      )
        throw Error("Use an array of string arguments.");
      return target.call(name, action, params);
    default:
      throw Error("Unknown operation.");
  }
}
export async function bridge() {
  try {
    let raw = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) {
      raw += chunk;
      if (raw.length > 450000) throw Error("Request too large.");
    }
    let q;
    try {
      q = JSON.parse(raw);
    } catch {
      throw Error("Invalid JSON.");
    }
    const result = await request(q);
    console.log(
      JSON.stringify({ ok: true, result: result ?? null }, (_, v) =>
        typeof v === "bigint" ? String(v) : v,
      ),
    );
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: e.message }));
    process.exitCode = 1;
  }
}
