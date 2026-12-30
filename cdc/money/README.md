# Curve Money

Unaudited Soroban testnet vault for one owner and one trusted Stellar asset contract. Deploy with the owner's address, the token contract address, a delay in seconds and a per-call withdrawal cap. Use integer token base units throughout. A zero cap allows unlimited withdrawals. Repeated calls can exceed any positive cap in total.

- `deposit(amount)` requires the owner to authorize a positive transfer from their own account.
- `unlock()` returns the creation ledger timestamp plus the delay in Unix seconds. Deposits never change this time, including deposits made after unlock.
- `send(to, amount)` requires owner authorization. From unlock onward it sends a positive amount within the cap to a recipient other than the vault. The token enforces available balance and recipient eligibility.
- `balance()` reads the configured token's actual balance. Direct transfers from others can increase it. Other assets sent to this address cannot be withdrawn.

Configuration is immutable. Check the asset address, owner and delay before funding. There is no key recovery or emergency unlock. Archived contract data may require restoration.

Rebuild from this directory with the Rust `wasm32v1-none` target installed.

```sh
cargo build --locked --release --target wasm32v1-none --target-dir ../target
cp ../target/wasm32v1-none/release/curve_money.wasm money.wasm
```
