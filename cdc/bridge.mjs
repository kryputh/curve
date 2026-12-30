import CDK from "./index.mjs";
const allowed = ["vault", "wallet", "poll", "passes", "workflow"];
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
  if (op === "promote") return CDK.promote(name);
  const target = network === "testnet" ? CDK : CDK.mainnet();
  switch (op) {
    case "account":
      return target.account();
    case "list":
      return target.list();
    case "create":
      if (network !== "testnet" || !allowed.includes(kind))
        throw Error("Create a supported definition on Testnet first.");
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
      if (raw.length > 65536) throw Error("Request too large.");
    }
    let q;
    try {
      q = JSON.parse(raw);
    } catch {
      throw Error("Invalid JSON.");
    }
    const result = await request(q);
    console.log(JSON.stringify({ ok: true, result: result ?? null }));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: e.message }));
    process.exitCode = 1;
  }
}
