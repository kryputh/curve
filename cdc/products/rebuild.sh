#!/usr/bin/env bash
# Run from a source checkout with Rust, wasm32v1-none, Node and npm ci.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -r "$tmp"' EXIT
target=${CARGO_TARGET_DIR:-"$tmp/target"}
cargo build --locked --release --target wasm32v1-none --target-dir "$target"
# Support both Cargo's flat deps layout and the per-package build directories.
dirs=()
for dir in "$target"/{wasm32v1-none/,}release/{deps,build/*/*/out}; do
  if [[ -d "$dir" ]]; then dirs+=(-L "dependency=$dir"); fi
done
mapfile -t sdk < <(find "$target/wasm32v1-none/release" -name 'libsoroban_sdk-*.rlib')
[[ ${#sdk[@]} == 1 ]] || { echo "Use a clean target directory." >&2; exit 1; }
for source in products/*.rs; do
  name=$(basename "$source" .rs)
  [[ $name != *_common ]] || continue
  if (( $# > 0 )) && [[ " $* " != *" $name "* ]]; then continue; fi
  rustc --edition=2021 --crate-name "curve_$name" --crate-type cdylib --target wasm32v1-none \
    -C opt-level=z -C overflow-checks=yes -C panic=abort -C lto -C strip=symbols \
    "${dirs[@]}" --extern soroban_sdk="${sdk[0]}" -o "$tmp/$name.wasm" "products/$name.rs"
  install -m 644 "$tmp/$name.wasm" "products/$name.wasm"
done
if (( $# == 0 )); then node products/generate.mjs; fi
