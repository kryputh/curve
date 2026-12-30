// Native Stellar operations use the same signing queue and fee checks as CDC.
import { Asset, StrKey, Operation } from "@stellar/stellar-sdk";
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
  return { assets, exchange };
}
