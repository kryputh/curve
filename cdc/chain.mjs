import { setTimeout as sleep } from "node:timers/promises";
import {
  getClaimableBalanceIdFromResult,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Networks,
  Operation,
  Memo,
  StrKey,
  TransactionBuilder,
  hash,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

export function connect(mode) {
  const live = mode === "mainnet";
  const local = mode === "local";
  if (!["mainnet", "testnet", "local"].includes(mode))
    throw Error("Unknown network");
  const endpoint = live
    ? process.env.CURVE_MAINNET_RPC
    : local
      ? "http://127.0.0.1:8000/rpc"
      : "https://soroban-testnet.stellar.org";
  if (live && (!endpoint || new URL(endpoint).protocol !== "https:"))
    throw Error(
      "Set CURVE_MAINNET_RPC to a trusted HTTPS Stellar mainnet RPC endpoint.",
    );
  const network = live
    ? Networks.PUBLIC
    : local
      ? Networks.STANDALONE
      : Networks.TESTNET;
  const server = new rpc.Server(endpoint, {
    allowHttp: local,
    timeout: 20000,
  });
  const friendbot = local
    ? "http://127.0.0.1:8000/friendbot"
    : "https://friendbot.stellar.org";

  async function lookup(key) {
    const { entries } = await server.getLedgerEntries(key);
    return entries[0]?.val;
  }

  async function fund(keypair) {
    const key = xdr.LedgerKey.account(
      new xdr.LedgerKeyAccount({ accountId: keypair.xdrPublicKey() }),
    );
    if (await lookup(key)) return;
    if (live)
      throw Error("Mainnet requires an existing funded Stellar account.");
    const response = await fetch(
      friendbot + "?addr=" + encodeURIComponent(keypair.publicKey()),
      {
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!response.ok && !(await lookup(key))) {
      throw new Error(
        `Friendbot HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`,
      );
    }
    // RPC can lag Friendbot by a ledger.
    for (let attempt = 0; attempt < 20; attempt++) {
      if (await lookup(key)) return;
      await sleep(1000);
    }
    throw new Error(
      "Friendbot funding has not yet appeared on the ledger. Retry funding.",
    );
  }

  async function verify() {
    if ((await server.getNetwork()).passphrase !== network)
      throw Error("RPC network mismatch.");
  }
  async function execute(keypair, operation, label, readOnly = false) {
    if (live) await verify();
    const account = await server.getAccount(keypair.publicKey());
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: network,
    })
      .addOperation(operation)
      .setTimeout(90)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim))
      throw new Error(`${label} simulation failed: ${sim.error}`);
    if (rpc.Api.isSimulationRestore(sim))
      throw new Error(
        `${label} requires restoring archived ledger entries first`,
      );
    if (readOnly) return sim.result?.retval;
    const ready = rpc.assembleTransaction(tx, sim).build();
    return (await submit(keypair, ready, label)).returnValue;
  }
  async function submit(keypair, ready, label) {
    if (live) {
      if (process.env.CURVE_ENABLE_MAINNET !== "YES")
        throw Error("Mainnet writes are disabled.");
      const max = process.env.CURVE_MAX_FEE_STROOPS;
      if (!max || !/^\d{1,12}$/.test(max) || BigInt(ready.fee) > BigInt(max))
        throw Error(
          "Set CURVE_MAX_FEE_STROOPS to an approved per-transaction ceiling. Fee requested: " +
            ready.fee,
        );
    }
    ready.sign(keypair);
    const uncertain = () => {
      throw Error(
        label +
          " confirmation unavailable. Check transaction " +
          Buffer.from(ready.hash()).toString("hex") +
          " before retrying.",
      );
    };
    const signedId = Buffer.from(ready.hash()).toString("hex");
    const sent = await server.sendTransaction(ready).catch(uncertain);
    if (sent.hash !== signedId) uncertain();
    if (!["PENDING", "DUPLICATE"].includes(sent.status)) {
      throw new Error(
        `${label} submission ${sent.status} (${sent.hash}): ${sent.errorResult?.result.type ?? "retry later"}`,
      );
    }
    const result = await server
      .pollTransaction(signedId, {
        attempts: 45,
        sleepStrategy: () => 1000,
      })
      .catch(uncertain);
    if (result.status !== "SUCCESS") {
      const detail =
        result.status === "NOT_FOUND"
          ? "confirmation timed out, check transaction before retrying"
          : (result.resultXdr?.result.type ?? result.status);
      throw new Error(`${label} (${sent.hash}): ${detail}`);
    }
    return { ...result, hash: sent.hash };
  }

  async function invoke(
    keypair,
    id,
    method,
    args,
    readOnly = false,
    raw = false,
  ) {
    const result = await execute(
      keypair,
      new Contract(id).call(method, ...args),
      method,
      readOnly,
    );
    if (raw) return result;
    return result == null || result.type === "scvVoid"
      ? undefined
      : scValToNative(result);
  }

  async function deploy(keypair, wasmBytes, args, salt) {
    if (!(salt instanceof Uint8Array) || salt.length !== 32)
      throw new Error("Expected a 32-byte deployment salt");
    const wasmHash = hash(wasmBytes);
    const create = Operation.createCustomContract({
      address: new Address(keypair.publicKey()),
      wasmHash,
      salt,
      constructorArgs: args,
    });
    // The address depends on network, deployer and salt. Check the executable
    // separately because neither the code nor constructor inputs affect the ID.
    const { contractIdPreimage } =
      create.body.invokeHostFunctionOp.hostFunction.createContractV2;
    const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
      new xdr.HashIdPreimageContractId({
        networkId: hash(network),
        contractIdPreimage,
      }),
    );
    const id = StrKey.encodeContract(hash(preimage.toXdr()));
    async function deployed() {
      const data = await lookup(new Contract(id).getFootprint());
      if (!data) return false;
      const executable = data.value.val.value.executable;
      if (
        executable.type !== "contractExecutableWasm" ||
        !Buffer.from(wasmHash).equals(executable.value.value)
      ) {
        throw new Error(
          `Deployment salt already used by different code at ${id}`,
        );
      }
      return true;
    }
    if (await deployed()) return id;
    const codeKey = xdr.LedgerKey.contractCode(
      new xdr.LedgerKeyContractCode({ hash: wasmHash }),
    );
    if (!(await lookup(codeKey))) {
      await execute(
        keypair,
        Operation.uploadContractWasm({ wasm: wasmBytes }),
        "Upload WASM",
      );
    }
    try {
      await execute(keypair, create, "Create contract");
    } catch (error) {
      // Recover when another request won the race or the confirmation was lost.
      if (await deployed()) return id;
      throw error;
    }
    if (!(await deployed()))
      throw new Error(
        `Could not verify deployment at ${id}. Retry with the same salt.`,
      );
    return id;
  }

  async function codeHash(id) {
    return Buffer.from(
      hash(await server.getContractWasmByContractId(id)),
    ).toString("hex");
  }

  // A fresh standalone ledger may not have the native asset contract yet.
  async function ensureNative(signer) {
    const asset = Asset.native();
    const key = new Contract(asset.contractId(network)).getFootprint();
    if (await lookup(key)) return;
    try {
      await execute(
        signer,
        Operation.createStellarAssetContract({ asset }),
        "Enable native XLM",
      );
    } catch (error) {
      if (!(await lookup(key))) throw error;
    }
  }

  async function pay(keypair, lines, memo) {
    await verify();
    await fund(keypair);
    const source = await server.getAccount(keypair.publicKey());
    const tx = new TransactionBuilder(source, {
      fee: BASE_FEE,
      networkPassphrase: network,
    });
    if (memo) tx.addMemo(Memo.text(memo));
    for (const { to, amount } of lines)
      tx.addOperation(
        Operation.payment({ asset: Asset.native(), destination: to, amount }),
      );
    const result = await submit(
      keypair,
      tx.setTimeout(90).build(),
      "XLM payment",
    );
    return { hash: result.hash, ledger: result.ledger };
  }
  async function classic(keypair, op, label) {
    await verify();
    await fund(keypair);
    const source = await server.getAccount(keypair.publicKey());
    const tx = new TransactionBuilder(source, {
      fee: BASE_FEE,
      networkPassphrase: network,
    })
      .addOperation(op)
      .setTimeout(90)
      .build();
    const result = await submit(keypair, tx, label);
    const effect =
      result.resultXdr?.result?.value?.[0]?.value?.value?.value?.offer;
    const balanceId=op.body.type === "createClaimableBalance" ? getClaimableBalanceIdFromResult(result.resultXdr,0) : undefined;
    return {
      ...(balanceId ? {balanceId} : {}),
      hash: result.hash,
      ledger: result.ledger,
      ...(effect?.value?.offerId != null
        ? { offerId: String(effect.value.offerId) }
        : {}),
    };
  }
  async function balance(signer, asset) {
    await verify();
    const accountId = signer.xdrPublicKey();
    const key = asset.isNative()
      ? xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }))
      : xdr.LedgerKey.trustline(
          new xdr.LedgerKeyTrustLine({
            accountId,
            asset: asset.toTrustLineXdrObject(),
          }),
        );
    const entry = await lookup(key);
    if (!entry) throw Error("Missing account or trustline.");
    const n = BigInt(entry.value.balance);
    return n / 10000000n + "." + String(n % 10000000n).padStart(7, "0");
  }
  async function data(signer,name) {
    if(typeof name!=="string" || !name || Buffer.byteLength(name)>64) throw Error("Use a data name of 1 to 64 bytes.");
    await verify();
    const entry=await lookup(xdr.LedgerKey.data(new xdr.LedgerKeyData({accountId:signer.xdrPublicKey(),dataName:name})));
    return entry ? Buffer.from(entry.value.dataValue.value).toString("utf8") : null;
  }
  return {
    data,
    classic,
    balance,
    network,
    verify,
    fund,
    deploy,
    invoke,
    ensureNative,
    codeHash,
    pay,
  };
}
