import {
  BASE_FEE,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  rpc,
} from "@stellar/stellar-sdk";

// submit owns signing, confirmation checks and the configured fee ceiling.
export async function invokeWithRestoration({
  account,
  operation,
  network,
  label,
  readOnly = false,
  simulate,
  submit,
}) {
  let restored = false;
  for (;;) {
    const source = await account();
    const tx = new TransactionBuilder(source, {
      fee: BASE_FEE,
      networkPassphrase: network,
    })
      .addOperation(operation)
      .setTimeout(90)
      .build();
    const sim = await simulate(tx);
    if (rpc.Api.isSimulationError(sim))
      throw Error(label + " simulation failed: " + sim.error);
    if (rpc.Api.isSimulationRestore(sim)) {
      if (readOnly)
        throw Error(
          label +
            " requires restoring archived ledger entries before it can be read. A contract write can perform restoration.",
        );
      if (restored)
        throw Error(
          label +
            " still requires restoration after a confirmed restore. No invocation was submitted.",
        );
      const preamble = sim.restorePreamble;
      if (!/^\d{1,12}$/.test(String(preamble.minResourceFee)))
        throw Error("Invalid restoration fee.");
      const fresh = await account();
      const restore = new TransactionBuilder(fresh, {
        fee: BASE_FEE,
        networkPassphrase: network,
        sorobanData: new SorobanDataBuilder(preamble.transactionData.build())
          .setResourceFee(preamble.minResourceFee)
          .build(),
      })
        .addOperation(Operation.restoreFootprint({}))
        .setTimeout(90)
        .build();
      // A thrown or uncertain confirmation stops the original call here.
      await submit(restore, "Restore archived entries for " + label);
      restored = true;
      continue;
    }
    if (readOnly) return sim.result?.retval;
    const ready = rpc.assembleTransaction(tx, sim).build();
    return (await submit(ready, label)).returnValue;
  }
}
