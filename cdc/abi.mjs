import { contract } from "@stellar/stellar-sdk";

function typeName({ type, value }) {
  const kind = type.slice("scSpecType".length);
  switch (kind) {
    case "Vec":
      return `Vec<${typeName(value.elementType)}>`;
    case "Map":
      return `Map<${typeName(value.keyType)}, ${typeName(value.valueType)}>`;
    case "Tuple":
      return `(${value.valueTypes.map(typeName).join(", ")})`;
    case "Option":
      return `Option<${typeName(value.valueType)}>`;
    case "Result":
      return `Result<${typeName(value.okType)}, ${typeName(value.errorType)}>`;
    case "Udt":
      return value.name.toString();
    case "BytesN":
      return `BytesN<${value.n}>`;
    default:
      return /^(?:[UI]\d+|Bool|Void)$/.test(kind) ? kind.toLowerCase() : kind;
  }
}

// Spec recursively calls nativeToScVal for collection and user-defined fields.
class JsonSpec extends contract.Spec {
  nativeToScVal(value, type) {
    if (typeof value === "number" && !Number.isSafeInteger(value)) {
      throw new TypeError(
        "Use a decimal string for integers outside the safe JSON range.",
      );
    }
    if (
      /^scSpecType(?:[UI](?:32|64|128|256)|Timepoint|Duration)$/.test(type.type)
    ) {
      if (typeof value === "string") {
        if (!/^-?\d+$/.test(value))
          throw new TypeError("Expected a decimal integer.");
        value = BigInt(value);
      }
      if (typeof value !== "bigint" && typeof value !== "number") {
        throw new TypeError("Expected an integer.");
      }
    }
    if (
      typeof value === "string" &&
      ["scSpecTypeBytes", "scSpecTypeBytesN"].includes(type.type)
    ) {
      const bytes = Buffer.from(value, "base64");
      if (bytes.toString("base64") !== value)
        throw new TypeError("Expected base64 bytes.");
      value = bytes;
    }
    return super.nativeToScVal(value, type);
  }
}

function load(wasm) {
  // Read the custom spec section without instantiating the module.
  return new JsonSpec(contract.Spec.fromWasm(wasm).entries);
}

export function inspect(wasm) {
  const methods = load(wasm)
    .funcs()
    .map((fn) => ({
      name: fn.name.toString(),
      inputs: fn.inputs.map(({ name, type }) => ({
        name: name.toString(),
        type: typeName(type),
      })),
      outputs: fn.outputs.map(typeName),
    }));
  return { methods };
}

export function encode(wasm, method, namedArgs = {}) {
  if (!namedArgs || typeof namedArgs !== "object" || Array.isArray(namedArgs)) {
    throw new TypeError("Supply arguments as an object keyed by input name.");
  }
  const spec = load(wasm);
  if (
    method === "__constructor" &&
    !spec.funcs().some((fn) => fn.name.toString() === method)
  ) {
    if (Object.keys(namedArgs).length)
      throw new Error("This contract has no constructor.");
    return [];
  }
  const { inputs } = spec.getFunc(method);
  const args = { ...namedArgs };
  for (const key of Object.keys(args)) {
    if (!inputs.some((input) => input.name.toString() === key))
      throw new Error("Unknown argument: " + key);
  }
  for (const { name, type } of inputs) {
    if (
      type.type === "scSpecTypeOption" &&
      !Object.hasOwn(args, name.toString())
    ) {
      args[name.toString()] = null;
    }
  }
  return spec.funcArgsToScVals(method, args);
}

export function decode(wasm, method, scVal) {
  return load(wasm).funcResToNative(method, scVal);
}
