// Package cdc provides typed Curve CDC calls through the local curve-cdc bridge.
package cdc

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strconv"
	"time"
)

// Client defaults to testnet. Serialize writes using the same signer.
// Mainnet requires an explicitly configured signer, endpoint and fee ceiling.
type Client struct {
	Mainnet bool
	Asset   string
}
type Instance struct {
	Name    string `json:"name"`
	Kind    string `json:"kind"`
	ID      string `json:"id"`
	Network string `json:"network"`
}
type VoteCount struct {
	Option string `json:"option"`
	Votes  uint32 `json:"votes"`
}
type WalletOptions struct {
	Limit string `json:"limit,omitempty"`
}
type VaultOptions struct {
	Lock  string `json:"lock,omitempty"`
	Limit string `json:"limit,omitempty"`
}
type PassesOptions struct {
	Title    string `json:"title"`
	Capacity uint32 `json:"capacity"`
}
type PollOptions struct {
	Question string   `json:"question"`
	Options  []string `json:"options"`
	Duration string   `json:"duration"`
}
type WorkflowOptions struct {
	Stages      []string `json:"stages"`
	SelfService bool     `json:"selfService"`
}

type request map[string]any

func execute[T any](ctx context.Context, c Client, r request) (T, error) {
	var zero T
	if r["op"] == "create" && c.Asset != "" {
		r["asset"] = c.Asset
	}
	if c.Mainnet {
		r["network"] = "mainnet"
	}
	input, err := json.Marshal(r)
	if err != nil {
		return zero, err
	}
	bin := os.Getenv("CURVE_CDC_BIN")
	if bin == "" {
		bin = "curve-cdc"
	}
	cmd := exec.CommandContext(ctx, bin, "bridge")
	cmd.Stdin = bytes.NewReader(input)
	data, err := cmd.Output()
	if ctx.Err() != nil {
		return zero, ctx.Err()
	}
	var reply struct {
		OK     *bool           `json:"ok"`
		Error  string          `json:"error"`
		Result json.RawMessage `json:"result"`
	}
	decode := json.Unmarshal(data, &reply)
	if decode == nil && reply.OK != nil && !*reply.OK && reply.Error != "" {
		return zero, errors.New(reply.Error)
	}
	if err != nil {
		return zero, fmt.Errorf("curve-cdc bridge: %w", err)
	}
	if decode != nil || reply.OK == nil || !*reply.OK {
		return zero, errors.New("invalid Curve CDC reply")
	}
	if _, void := any(zero).(struct{}); void {
		return zero, nil
	}
	if _, raw := any(zero).(json.RawMessage); !raw && (len(reply.Result) == 0 || string(reply.Result) == "null") {
		return zero, errors.New("missing Curve CDC result")
	}
	var result T
	if err := json.Unmarshal(reply.Result, &result); err != nil {
		return zero, fmt.Errorf("invalid Curve CDC result: %w", err)
	}
	return result, nil
}

func (c Client) Account(ctx context.Context) (string, error) {
	return execute[string](ctx, c, request{"op": "account"})
}

func (c Client) List(ctx context.Context) ([]Instance, error) {
	return execute[[]Instance](ctx, c, request{"op": "list"})
}

func (c Client) Join(ctx context.Context, name, invite string) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "join", "name": name, "invite": invite})
}

// PromotionOptions explicitly maps the primary and optional second asset to Mainnet.
type PromotionOptions struct {
	Asset string `json:"asset,omitempty"`
	Quote string `json:"quote,omitempty"`
}

// Promote deploys a separate mainnet app and spends real funds.
func (c Client) Promote(ctx context.Context, name string, asset ...string) (Instance, error) {
	if len(asset) > 1 {
		return Instance{}, errors.New("provide at most one Mainnet asset")
	}
	r := request{"op": "promote", "name": name}
	if len(asset) == 1 {
		r["options"] = map[string]string{"asset": asset[0]}
	}
	return execute[Instance](ctx, c, r)
}

// PromoteWithOptions also maps collateral for contracts with a second asset.
func (c Client) PromoteWithOptions(ctx context.Context, name string, options PromotionOptions) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "promote", "name": name, "options": options})
}

func call[T any](ctx context.Context, c Client, name, action string, params ...string) (T, error) {
	if params == nil {
		params = []string{}
	}
	return execute[T](ctx, c, request{"op": "call", "name": name, "action": action, "params": params})
}

func (c Client) Vault(ctx context.Context, name string, options VaultOptions) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "create", "kind": "vault", "name": name, "options": options})
}

func (c Client) Wallet(ctx context.Context, name string, options WalletOptions) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "create", "kind": "wallet", "name": name, "options": options})
}

func (c Client) Poll(ctx context.Context, name string, options PollOptions) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "create", "kind": "poll", "name": name, "options": options})
}

func (c Client) Workflow(ctx context.Context, name string, options WorkflowOptions) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "create", "kind": "workflow", "name": name, "options": options})
}

func (c Client) Passes(ctx context.Context, name string, options PassesOptions) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "create", "kind": "passes", "name": name, "options": options})
}

func (c Client) Balance(ctx context.Context, name string) (string, error) {
	return call[string](ctx, c, name, "balance")
}

func (c Client) Unlock(ctx context.Context, name string) (time.Time, error) {
	return call[time.Time](ctx, c, name, "unlock")
}

func (c Client) Deposit(ctx context.Context, name string, amount string) error {
	_, err := call[struct{}](ctx, c, name, "deposit", amount)
	return err
}

func (c Client) Withdraw(ctx context.Context, name string, amount string) error {
	_, err := call[struct{}](ctx, c, name, "withdraw", amount)
	return err
}

func (c Client) Send(ctx context.Context, name string, amount, address string) error {
	_, err := call[struct{}](ctx, c, name, "send", amount, address)
	return err
}

func (c Client) Vote(ctx context.Context, name string, oneBased uint32) error {
	_, err := call[struct{}](ctx, c, name, "vote", strconv.FormatUint(uint64(oneBased), 10))
	return err
}

func (c Client) Results(ctx context.Context, name string) ([]VoteCount, error) {
	return call[[]VoteCount](ctx, c, name, "results")
}

func (c Client) Closes(ctx context.Context, name string) (time.Time, error) {
	return call[time.Time](ctx, c, name, "closes")
}

func (c Client) Claim(ctx context.Context, name string) (uint32, error) {
	return call[uint32](ctx, c, name, "claim")
}

func (c Client) Remaining(ctx context.Context, name string) (uint32, error) {
	return call[uint32](ctx, c, name, "remaining")
}

func (c Client) Open(ctx context.Context, name string) (uint32, error) {
	return call[uint32](ctx, c, name, "open")
}

func (c Client) Count(ctx context.Context, name string) (uint32, error) {
	return call[uint32](ctx, c, name, "count")
}

func (c Client) Status(ctx context.Context, name string, id uint32) (string, error) {
	return call[string](ctx, c, name, "status", strconv.FormatUint(uint64(id), 10))
}

func (c Client) Advance(ctx context.Context, name string, id uint32) (string, error) {
	return call[string](ctx, c, name, "advance", strconv.FormatUint(uint64(id), 10))
}

// Request submits one CDC operation and preserves integer precision in the reply.
func (c Client) Request(ctx context.Context, fields map[string]any) (json.RawMessage, error) {
	input := request{}
	for key, value := range fields {
		input[key] = value
	}
	return execute[json.RawMessage](ctx, c, input)
}
func (c Client) Create(ctx context.Context, kind, name string, options map[string]any) (Instance, error) {
	return execute[Instance](ctx, c, request{"op": "create", "kind": kind, "name": name, "options": options})
}
func (c Client) Call(ctx context.Context, name, action string, params ...string) (json.RawMessage, error) {
	return call[json.RawMessage](ctx, c, name, action, params...)
}

func (c Client) Budget(ctx context.Context, name string, amount string) (Instance, error) {
	return c.Create(ctx, "budget", name, map[string]any{"amount": amount})
}

func (c Client) Notice(ctx context.Context, name string, duration string) (Instance, error) {
	return c.Create(ctx, "notice", name, map[string]any{"duration": duration})
}

func (c Client) Joint(ctx context.Context, name string, beneficiary string) (Instance, error) {
	return c.Create(ctx, "joint", name, map[string]any{"beneficiary": beneficiary})
}

func (c Client) Invoice(ctx context.Context, name string, amount string) (Instance, error) {
	return c.Create(ctx, "invoice", name, map[string]any{"amount": amount})
}

func (c Client) Gift(ctx context.Context, name string, beneficiary string, amount string, duration string) (Instance, error) {
	return c.Create(ctx, "gift", name, map[string]any{"beneficiary": beneficiary, "amount": amount, "duration": duration})
}

func (c Client) Store(ctx context.Context, name string, amount string, capacity uint32) (Instance, error) {
	return c.Create(ctx, "store", name, map[string]any{"amount": amount, "capacity": capacity})
}

func (c Client) Roles(ctx context.Context, name string) (Instance, error) {
	return c.Create(ctx, "roles", name, map[string]any{})
}

func (c Client) Credentials(ctx context.Context, name string, duration string) (Instance, error) {
	return c.Create(ctx, "credentials", name, map[string]any{"duration": duration})
}

func (c Client) Registry(ctx context.Context, name string) (Instance, error) {
	return c.Create(ctx, "registry", name, map[string]any{})
}

func (c Client) Claimable(ctx context.Context, asset, amount, to string) (json.RawMessage, error) {
	return c.Request(ctx, map[string]any{"op": "claimables", "action": "send", "params": []string{asset, amount, to}})
}
func (c Client) ClaimBalance(ctx context.Context, id string) (json.RawMessage, error) {
	return c.Request(ctx, map[string]any{"op": "claimables", "action": "claim", "params": []string{id}})
}
