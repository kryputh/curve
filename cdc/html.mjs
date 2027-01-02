import { extra } from "./modules.mjs";
const tags = new Set([...extra,"wallet","vault","passes","poll","workflow"]);
import { plan } from "./definition.mjs";

// This deliberately accepts only a tiny HTML fragment grammar. No DOM,
// custom-element upgrades, script evaluation, or network access.
const entities = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
function decode(value) {
  if (/&(?!(?:amp|quot|apos|lt|gt);)/.test(value))
    throw Error("Unsupported HTML entity.");
  const decoded = value.replace(
    /&(amp|quot|apos|lt|gt);/g,
    (_, k) => entities[k],
  );
  if (/S[A-Z2-7]{55}/.test(decoded)) throw Error("Possible Stellar secret.");
  return decoded;
}

export function parseHTML(html) {
  if (
    typeof html !== "string" ||
    Buffer.byteLength(html) > 65536 ||
    /[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/.test(html)
  )
    throw Error("Expected an HTML fragment of at most 64 KiB.");
  let cursor = 0;
  function take(pattern) {
    pattern.lastIndex = cursor;
    const match = pattern.exec(html);
    if (!match) throw Error("Invalid Curve markup at offset " + cursor);
    cursor = pattern.lastIndex;
    return match;
  }

  const definitions = [];
  const names = new Set();
  take(/[ \t\r\n]*/y);
  while (cursor < html.length) {
    const [, kind] = take(/<curve-([a-z][a-z0-9]*)/y);
    if (!tags.has(kind)) throw Error("Unknown Curve tag.");
    const attributes = new Map();
    while (true) {
      const [space] = take(/[ \t\r\n]*/y);
      if (html[cursor] === ">") break;
      if (!space) throw Error("Separate attributes with spaces.");
      const [, key, double, single] = take(
        /([a-z]+(?:-[a-z]+)*)[ \t\r\n]*=[ \t\r\n]*(?:"([^"<]*)"|'([^'<]*)')/y,
      );
      if (attributes.has(key)) throw Error("Duplicate attribute.");
      attributes.set(key, decode(double ?? single).trim());
    }
    const [, end] = take(/>[ \t\r\n]*<\/curve-([a-z][a-z0-9]*)>[ \t\r\n]*/y);
    if (end !== kind) throw Error("Mismatched closing tag.");
    const name = attributes.get("name");
    if (
      !name ||
      !/^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,95}$/.test(name) ||
      Object.hasOwn(Object.prototype, name) ||
      ["prototype", "then"].includes(name)
    )
      throw Error("Invalid or reserved name.");
    if (names.has(name)) throw Error("Duplicate contract name.");
    names.add(name);
    attributes.delete("name");
    const options = {};
    for (const [key, value] of attributes) {
      switch (key) {
        case "self-service":
          if (!["true", "false"].includes(value))
            throw Error("Invalid self-service flag.");
          options.selfService = value === "true";
          break;
        case "shares":
        case "recipients":
        case "features":
        case "stages":
        case "options":
          options[key] = value.split("|").map((s) => s.trim());
          break;
        case "seller":
        case "amount":
        case "beneficiary":
        case "goal":
        case "question":
        case "cliff":
        case "duration":
        case "lock":
        case "limit":
        case "capacity":
        case "title":
        case "quote":
        case "fee":
        case "interest":
          options[key] = value;
          break;
        default:
          throw Error("Unsupported Curve attribute.");
      }
    }
    plan(kind, options);
    if (kind === "passes") options.capacity = Number(options.capacity);
    definitions.push({ name, kind, options });
  }
  if (!definitions.length) throw Error("No Curve definitions.");
  return definitions;
}

export async function deployHTML(html, cdc) {
  const definitions = parseHTML(html);
  for (const { kind } of definitions) {
    if (typeof cdc?.[kind] !== "function")
      throw Error("Missing CDC method for " + kind);
  }
  const clients = {};
  for (const { name, kind, options } of definitions)
    clients[name] = await cdc[kind](name, options);
  return clients;
}
