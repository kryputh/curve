export const families = {
  treasury: [
    "Wallets",
    "cap",
    "reserve",
    "lock",
    "payee",
    ["allowance", "draw"],
  ],
  ballot: ["Governance", "revise", "withdraw", "close", "extend", "add_option"],
  passbook: [
    "Access",
    "transfer",
    "revoke",
    "surrender",
    ["redeem", "redeemed"],
    "expand",
  ],
  requests: ["DApps", "cancel", "appeal", "amend", "complete", "rescind"],
};
export function features(family) {
  if (!Object.hasOwn(families, family)) throw Error("Unknown contract family");
  return [
    "pause",
    "block",
    "invite",
    "schedule",
    ["nominate", "accept"],
    ...families[family].slice(1),
  ].map((x) => (Array.isArray(x) ? x : [x]));
}
