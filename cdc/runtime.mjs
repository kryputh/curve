import { direct } from "./direct.mjs";
import { native, parseAsset } from "./native.mjs";
import { products, extra, bind, constructorArgs } from "./modules.mjs";
import { library } from "./library/index.mjs";
import { inspect, encode, decode } from "./abi.mjs";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join as path } from "node:path";
import { createHash } from "node:crypto";
import {
  Keypair,
  Address,
  Asset,
  nativeToScVal,
  StrKey,
} from "@stellar/stellar-sdk";
import { connect } from "./chain.mjs";
import { plan, define, integer, amount, xlm } from "./definition.mjs";

export function runtime(mode, chain = connect(mode), assetId) {
  const { network, fund, deploy, invoke, ensureNative, codeHash } = chain;
  const live = mode === "mainnet";
  if (assetId !== undefined) parseAsset(assetId);
  const assetFor = (p) => parseAsset(p.assetId ?? "XLM");
  const dir = path(process.env.CURVE_HOME || path(homedir(), ".curve"), mode);
  const artifacts = {
    ...Object.fromEntries(
      extra.map((k) => [
        k,
        (Object.hasOwn(products, k) ? "products" : k) + "/" + k,
      ]),
    ),
    vault: "money/money",
    wallet: "money/money",
    workflow: "flow/flow",
    poll: "vote/vote",
    passes: "pass",
  };
  const bytes = (kind, rules) =>
    rules?.digest
      ? library.code(rules.digest)
      : readFileSync(new URL(artifacts[kind] + ".wasm", import.meta.url));
  const hash = (value) => createHash("sha256").update(value).digest();
  const address = (s) => Address.fromString(s).toScVal();
  const val = (n, type) => nativeToScVal(n, { type });
  const number = (n) => val(n, "u32");
  const string = (s) => val(s, "string");
  const labels = (values) => nativeToScVal(values.map(string));
  function checkName(name) {
    if (
      typeof name !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,95}$/.test(name)
    )
      throw Error("Use a short name starting with a letter or number.");
    return name;
  }
  const file = (name) =>
    path(dir, hash(checkName(name)).toString("hex") + ".json");
  function load(name) {
    try {
      return JSON.parse(readFileSync(file(name), "utf8"));
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }
  function save(info) {
    writeFileSync(file(info.name), JSON.stringify(info), {
      flag: "wx",
      mode: 0o600,
    });
  }
  let identity;
  function key() {
    if (identity) return identity;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (live) {
      const secret = process.env.CURVE_MAINNET_SECRET;
      const publicKey = process.env.CURVE_MAINNET_ADDRESS;
      if (!secret || !publicKey)
        throw Error(
          "Provide an isolated mainnet signer and CURVE_MAINNET_ADDRESS.",
        );
      const signer = Keypair.fromSecret(secret);
      if (signer.publicKey() !== publicKey)
        throw Error("Mainnet signer does not match CURVE_MAINNET_ADDRESS.");
      return (identity = signer);
    }
    const dest = path(dir, "signer");
    try {
      writeFileSync(dest, Keypair.random().secret(), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    return (identity = Keypair.fromSecret(readFileSync(dest, "utf8")));
  }
  async function account() {
    return key().publicKey();
  }
  async function list() {
    try {
      return readdirSync(dir)
        .filter((x) => /^[0-9a-f]{64}\.json$/.test(x))
        .map((x) => {
          const { name, id, kind } = JSON.parse(
            readFileSync(path(dir, x), "utf8"),
          );
          return { name, id, kind };
        });
    } catch (e) {
      if (e.code === "ENOENT") return [];
      throw e;
    }
  }
  // A Stellar source account has one ordered sequence of transactions.
  let tail = Promise.resolve();
  function queue(work) {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  }
  function init(p, me) {
    switch (p.kind) {
      case "wallet":
      case "vault":
        return [
          me,
          address(assetFor(p).contractId(network)),
          val(BigInt(p.delay), "u64"),
          val(BigInt(p.cap), "i128"),
        ];
      case "workflow":
        return [me, labels(p.stages), nativeToScVal(p.selfService)];
      case "passes":
        return [number(p.capacity), string(JSON.stringify({ title: p.title }))];
      case "poll":
        return [
          string(p.question),
          labels(p.options),
          val(BigInt(p.duration), "u64"),
        ];
    }
  }
  const arity = {
    deposit: 1,
    withdraw: 1,
    send: 2,
    unlock: 0,
    balance: 0,
    claim: 0,
    remaining: 0,
    open: 0,
    count: 0,
    status: 1,
    advance: 1,
    vote: 1,
    results: 0,
    closes: 0,
  };
  function client({ name, id, kind, rules }) {
    const base = { name, id, kind, network: mode };
    const me = address(key().publicKey());
    const read = (method, ...args) =>
      queue(() => invoke(key(), id, method, args, true));
    const write = (method, ...args) =>
      queue(() => invoke(key(), id, method, args));
    const date = async (method) => new Date(Number(await read(method)) * 1000);
    const record = (n) => number(integer(n));
    const tokens = (n) => val(amount(n), "i128");
    if (extra.includes(kind))
      return bind(
        base,
        bytes(kind, rules),
        key().publicKey(),
        (method, args, readOnly) =>
          queue(() => invoke(key(), id, method, args, readOnly)),
      );
    switch (kind) {
      case "vault":
      case "wallet":
        return {
          ...base,
          deposit: (n) => write("deposit", tokens(n)),
          withdraw: (n) => write("send", me, tokens(n)),
          send: (n, to) => {
            if (!StrKey.isValidEd25519PublicKey(to))
              throw Error("Use the recipient’s funded Stellar G address.");
            return write("send", address(to), tokens(n));
          },
          balance: async () => xlm(await read("balance")),
          unlock: () => date("unlock"),
        };
      case "workflow":
        return {
          ...base,
          open: () => write("open", me),
          count: () => read("count"),
          status: (n) => read("status", record(n)),
          advance: (n) => write("advance", me, record(n)),
        };
      case "passes":
        return {
          ...base,
          claim: () => write("claim", me),
          remaining: () => read("remaining"),
        };
      case "poll":
        return {
          ...base,
          vote: (n) => write("vote", me, number(integer(n, 32) - 1)),
          closes: () => date("closes"),
          results: async () => {
            const options = await read("options"),
              counts = await read("results");
            return options.map((option, i) => ({ option, votes: counts[i] }));
          },
        };
      default:
        throw Error("Unknown app kind.");
    }
  }
  function ensure(name, p) {
    return queue(async () => {
      const usesAsset =
        direct[p.kind]?.asset ||
        [
          "wallet",
          "vault",
          "treasury",
          "escrow",
          "vesting",
          "split",
          "crowdfund",
          "budget",
          "notice",
          "joint",
          "invoice",
          "gift",
          "store",
        ].includes(p.kind);
      if (usesAsset && assetId && assetId !== "XLM") p = { ...p, assetId };
      if (!usesAsset && p.assetId)
        throw Error("This contract does not use a payment asset.");
      if(p.quote && assetFor(p).equals(parseAsset(p.quote)))throw Error("Choose two different assets.");
      const previous = load(name);
      const signer = key();
      if (["atomictrade", "securedloan", "cliffvesting"].includes(p.kind)) {
        for (const asset of [assetFor(p), ...(p.quote ? [parseAsset(p.quote)] : [])]) {
          if (!asset.isNative() && [signer.publicKey(), p.beneficiary].includes(asset.getIssuer()))
            throw Error("Contract parties must be distinct from either asset issuer.");
        }
      }
      if (live) await chain.verify();
      const wasm = bytes(p.kind, p);
      const salt = hash(
        JSON.stringify([
          name,
          p,
          signer.publicKey(),
          hash(wasm).toString("hex"),
        ]),
      );
      const fingerprint = salt.toString("hex");
      if (previous && previous.fingerprint !== fingerprint)
        throw Error(
          name +
            " already exists with different rules or ownership. Choose a new name.",
        );
      const args = extra.includes(p.kind)
        ? constructorArgs(
            wasm,
            p,
            signer.publicKey(),
            assetFor(p).contractId(network),
            network,
          )
        : init(p, address(signer.publicKey()));
      await fund(signer);
      if (
        direct[p.kind]?.asset ||
        [
          "budget",
          "notice",
          "joint",
          "invoice",
          "gift",
          "store",
          "wallet",
          "vault",
          "treasury",
          "escrow",
          "vesting",
          "split",
          "crowdfund",
        ].includes(p.kind)
      ) {
        const selected = assetFor(p);
        if (selected.isNative()) await ensureNative(signer);
        else await chain.ensureAsset(signer, selected);
      }
      if(p.quote)await chain.ensureAsset(signer,parseAsset(p.quote));
      const id = await deploy(signer, wasm, args, salt);
      if (previous && previous.id !== id)
        throw Error("Deployment identity mismatch.");
      const info = { name, kind: p.kind, id, fingerprint, rules: p };
      if (!previous) save(info);
      return client(info);
    });
  }
  // Imported code is restricted to a local chain or Testnet. The caller must trust
  // the artifact and review its entry points before authorizing any invocation.
  function contract(name, input, args = {}) {
    if (live) throw Error("Imported code cannot use the mainnet signer.");
    if (
      !(input instanceof Uint8Array) ||
      !input.length ||
      input.length > 262144
    )
      throw Error("Expected a Soroban WASM binary up to 256 KiB.");
    const wasm = Buffer.from(input);
    if (!WebAssembly.validate(wasm)) throw Error("Invalid WASM.");
    const values = encode(wasm, "__constructor", args);
    const digest = hash(wasm).toString("hex");
    const salt = hash(
      JSON.stringify([
        checkName(name),
        digest,
        ...values.map((x) => Buffer.from(x.toXdr()).toString("base64")),
      ]),
    );
    return queue(async () => {
      const old = load(name);
      if (old && old.fingerprint !== salt.toString("hex"))
        throw Error("A different deployment already uses this name.");
      const signer = key();
      await fund(signer);
      const id = await deploy(signer, wasm, values, salt);
      if (old && old.id !== id) throw Error("Signer changed.");
      if (!old)
        save({
          name,
          kind: "imported",
          id,
          fingerprint: salt.toString("hex"),
          digest,
          code: wasm.toString("base64"),
        });
      return openContract(name);
    });
  }
  function openContract(name) {
    const info = load(name);
    if (live || info?.kind !== "imported")
      throw Error("Expected an imported Testnet contract.");
    const wasm = Buffer.from(info.code, "base64");
    if (hash(wasm).toString("hex") !== info.digest)
      throw Error("Artifact mismatch.");
    const { methods } = inspect(wasm);
    const run = (method, args, readOnly) =>
      queue(async () => {
        if (typeof method !== "string" || method.startsWith("__"))
          throw Error("Expected a public method.");
        const values = encode(wasm, method, args);
        if ((await codeHash(info.id)) !== info.digest)
          throw Error("Remote contract code changed.");
        const result = await invoke(
          key(),
          info.id,
          method,
          values,
          readOnly,
          true,
        );
        return result == null ? null : decode(wasm, method, result);
      });
    return {
      name,
      id: info.id,
      kind: info.kind,
      methods,
      query: (m, a) => run(m, a, true),
      invoke: (m, a) => run(m, a, false),
    };
  }
  const vault = (name, opts) => ensure(name, plan("vault", opts));
  const wallet = (name, opts) => ensure(name, plan("wallet", opts));
  const poll = (name, opts) => ensure(name, plan("poll", opts));
  const passes = (name, opts) => ensure(name, plan("passes", opts));
  const workflow = (name, opts) => ensure(name, plan("workflow", opts));
  const create = (name, description) => ensure(name, define(description));
  async function app(name, factory) {
    checkName(name);
    const plans = new WeakMap();
    const builder = Object.fromEntries(
      Object.keys(artifacts).map((kind) => [
        kind,
        (opts) => {
          const token = {};
          plans.set(token, plan(kind, opts));
          return token;
        },
      ]),
    );
    const definitions = await factory(builder);
    const entries = Object.entries(definitions).map(([k, token]) => {
      const p = plans.get(token);
      if (!p) throw Error("Use a CDC definition for " + k);
      return [k, checkName(name + "." + checkName(k)), p];
    });
    if (!entries.length) throw Error("Define at least one module.");
    const out = [];
    for (const [k, n, p] of entries) out.push([k, await ensure(n, p)]);
    return Object.fromEntries(out);
  }
  async function join(name, invite) {
    return queue(async () => {
      const previous = load(name);
      if (previous && previous.id !== invite)
        throw Error("That name is in use.");
      if (!StrKey.isValidContract(invite))
        throw Error("Use the shared app’s contract ID.");
      const digest = await codeHash(invite);
      const variant = library.has(digest) ? library.describe(digest) : null;
      const kind =
        variant?.family ??
        Object.keys(direct).find((k) => direct[k].hash === digest) ??
        [
          ...Object.keys(products).filter((k) => !Object.hasOwn(direct, k)),
          "wallet",
          "passes",
          "poll",
          "workflow",
          "escrow",
          "vesting",
          "split",
          "crowdfund",
        ].find((k) => hash(bytes(k)).toString("hex") === digest);
      if (!kind) throw Error("This contract is not in the CDC library.");
      await fund(key());
      const info = {
        name,
        id: invite,
        kind,
        ...(variant ? { rules: { digest } } : {}),
      };
      if (!previous) save(info);
      return client(info);
    });
  }
  async function call(name, action, params = []) {
    const info = load(name);
    if (!info) throw Error("Unknown app. Create or join it first.");
    if (live) {
      await chain.verify();
      if (
        !Object.hasOwn(artifacts, info.kind) ||
        (await codeHash(info.id)) !==
          hash(bytes(info.kind, info.rules)).toString("hex")
      )
        throw Error("Refusing to call unrecognized mainnet code.");
    }
    const api = client(info);
    if (
      typeof action !== "string" ||
      !Array.isArray(params) ||
      !Object.hasOwn(api.arity ?? arity, action) ||
      !Object.hasOwn(api, action) ||
      (api.arity ?? arity)[action] !== params.length
    )
      throw Error(
        "Available actions: " +
          Object.keys(api)
            .filter((k) => typeof api[k] === "function")
            .join(", "),
      );
    return api[action](...params);
  }
  async function source(instance) {
    if (mode !== "testnet")
      throw Error("Promotion requires a public Testnet deployment.");
    const name = typeof instance === "string" ? instance : instance?.name;
    const info = load(name);
    if (
      !info?.rules ||
      !info.fingerprint ||
      !Object.hasOwn(artifacts, info.kind) ||
      info.rules.kind !== info.kind
    )
      throw Error(
        "Only owned Testnet deployments with saved rules can be promoted.",
      );
    if (
      typeof instance !== "string" &&
      (instance.id !== info.id || instance.network !== mode)
    )
      throw Error("Testnet instance mismatch.");
    const wasm = hash(bytes(info.kind, info.rules)).toString("hex");
    const expected = hash(
      JSON.stringify([name, info.rules, key().publicKey(), wasm]),
    ).toString("hex");
    if (expected !== info.fingerprint)
      throw Error("Source definition or compiled contract changed.");
    await chain.verify();
    if ((await codeHash(info.id)) !== wasm)
      throw Error("Testnet contract does not match the bundled code.");
    return { name, rules: info.rules };
  }
  function split(recipients, memo = "") {
    if (
      !Array.isArray(recipients) ||
      !recipients.length ||
      recipients.length > 100
    )
      throw Error("Provide 1 to 100 recipients.");
    if (typeof memo !== "string" || Buffer.byteLength(memo) > 28)
      throw Error("Memo must contain at most 28 bytes.");
    const lines = recipients.map(({ to, amount: value }) => {
      if (!StrKey.isValidEd25519PublicKey(to))
        throw Error("Use a funded Stellar G address.");
      const units = amount(value);
      if (units > 9223372036854775807n)
        throw Error("Payment exceeds Stellar limits.");
      return { to, amount: xlm(units) };
    });
    return queue(() => chain.pay(key(), lines, memo));
  }
  const payments = {
    split,
    send: (value, to, memo) => split([{ amount: value, to }], memo),
  };
  return {
    ...Object.fromEntries(
      extra.map((k) => [k, (name, options) => ensure(name, plan(k, options))]),
    ),
    ...native(chain, key, queue),
    contract,
    openContract,
    payments,
    source,
    ensure,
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
  };
}
