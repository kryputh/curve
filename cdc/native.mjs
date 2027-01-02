// Native Stellar operations use the same signing queue and fee checks as CDC.
import { Asset, StrKey, Operation, Claimant } from "@stellar/stellar-sdk";
import { integer, amount, xlm } from "./definition.mjs";

function asset(id) {
  if (id === "XLM") return Asset.native();
  if (typeof id !== "string" || !/^[a-zA-Z0-9]{1,12}:G[A-Z2-7]{55}$/.test(id))
    throw Error("Use XLM or CODE:ISSUER.");
  const [code, issuer] = id.split(":");
  if (!StrKey.isValidEd25519PublicKey(issuer)) throw Error("Invalid issuer.");
  return new Asset(code, issuer);
}
function units(v) {
  const n = amount(v);
  if (n > 9223372036854775807n) throw Error("Amount exceeds Stellar limit.");
  return xlm(n);
}
function destination(key) {
  if (!StrKey.isValidEd25519PublicKey(key))
    throw Error("Expected a Stellar G address.");
  return key;
}
export { asset as parseAsset };
export function native(chain, key, queue) {
  const sign = (op, label) => queue(() => chain.classic(key(), op, label));
  const assets = {
    id(code) {
      const id = code + ":" + key().publicKey();
      asset(id);
      return id;
    },
    trust(id, limit) {
      const token = asset(id);
      if (token.isNative() || token.issuer === key().publicKey())
        throw Error("This account needs no trustline.");
      return sign(
        Operation.changeTrust({
          asset: token,
          ...(limit === undefined ? {} : { limit: units(limit) }),
        }),
        "Enable asset",
      );
    },
    send(id, value, to) {
      return sign(
        Operation.payment({
          asset: asset(id),
          amount: units(value),
          destination: destination(to),
        }),
        "Asset transfer",
      );
    },
    issue(code, value, to) {
      return assets.send(assets.id(code), value, to);
    },
    burn(id, value) {
      const token = asset(id);
      if (token.isNative() || token.issuer === key().publicKey())
        throw Error("Return an issued asset to its issuer.");
      return assets.send(id, value, token.issuer);
    },
    balance(id) {
      return queue(() => chain.balance(key(), asset(id)));
    },
  };
  function pair(sell, buy) {
    const selling = asset(sell),
      buying = asset(buy);
    if (selling.equals(buying)) throw Error("Choose two different assets.");
    return { selling, buying };
  }
  const exchange = {
    sell(sell, buy, value, n, d) {
      const price = { n: integer(n, 2147483647), d: integer(d, 2147483647) };
      return sign(
        Operation.manageSellOffer({
          ...pair(sell, buy),
          amount: units(value),
          price,
        }),
        "Place sell offer",
      );
    },
    cancel(sell, buy, offerId) {
      if (!/^[1-9][0-9]{0,18}$/.test(String(offerId)))
        throw Error("Expected an offer ID.");
      return sign(
        Operation.manageSellOffer({
          ...pair(sell, buy),
          amount: "0",
          price: { n: 1, d: 1 },
          offerId: String(offerId),
        }),
        "Cancel offer",
      );
    },
    swap(sell, buy, value, minimum, path = []) {
      if (!Array.isArray(path) || path.length > 5)
        throw Error("Expected up to five intermediate assets.");
      const { selling, buying } = pair(sell, buy);
      return sign(
        Operation.pathPaymentStrictSend({
          destination: key().publicKey(),
          sendAsset: selling,
          destAsset: buying,
          sendAmount: units(value),
          destMin: units(minimum),
          path: path.map(asset),
        }),
        "Swap",
      );
    },
  };
  const accounts = {
    create(to, startingBalance) {
      return sign(
        Operation.createAccount({
          destination: destination(to),
          startingBalance: units(startingBalance),
        }),
        "Create account",
      );
    },
    data(name, value) {
      if (typeof name !== "string" || !name || Buffer.byteLength(name) > 64)
        throw Error("Use a data name of 1 to 64 bytes.");
      if (
        value !== null &&
        (typeof value !== "string" || Buffer.byteLength(value) > 64)
      )
        throw Error("Use a string of up to 64 bytes or null to delete.");
      return sign(Operation.manageData({ name, value }), "Set account data");
    },
    read(name) {
      return queue(() => chain.data(key(), name));
    },
  };
  const claimables = {
    send(id, value, to, until) {
      const receiver = destination(to),
        sender = key().publicKey();
      if (receiver === sender) throw Error("Choose a different recipient.");
      let claimants;
      if (until === undefined)
        claimants = [new Claimant(receiver, Claimant.predicateUnconditional())];
      else {
        if (
          typeof until !== "string" ||
          !/^\d{1,12}$/.test(until) ||
          Number(until) <= Math.floor(Date.now() / 1000)
        )
          throw Error("Use a future Unix timestamp as a decimal string.");
        const before = Claimant.predicateBeforeAbsoluteTime(until);
        claimants = [
          new Claimant(receiver, before),
          new Claimant(sender, Claimant.predicateNot(before)),
        ];
      }
      return sign(
        Operation.createClaimableBalance({
          asset: asset(id),
          amount: units(value),
          claimants,
        }),
        "Create claimable balance",
      );
    },
    claim(balanceId) {
      if (
        typeof balanceId !== "string" ||
        !/^00000000[0-9a-f]{64}$/.test(balanceId)
      )
        throw Error("Use a claimable balance ID.");
      return sign(
        Operation.claimClaimableBalance({ balanceId }),
        "Claim balance",
      );
    },
  };
  return { assets, exchange, accounts, claimables };
}
