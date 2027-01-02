package cdc

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"testing"
)

func TestMain(m *testing.M) {
	if len(os.Args) == 2 && os.Args[1] == "bridge" && os.Getenv("CDC_TEST_BRIDGE") == "1" {
		var data request
		if err := json.NewDecoder(os.Stdin).Decode(&data); err != nil {
			os.Exit(2)
		}
		actual, _ := json.Marshal(data)
		if string(actual) != os.Getenv("EXPECTED_REQUEST") {
			fmt.Print(`{"ok":false,"error":"unexpected arguments"}`)
			os.Exit(1)
		}
		fmt.Print(os.Getenv("BRIDGE_RESPONSE"))
		os.Exit(0)
	}
	os.Exit(m.Run())
}

func TestBridge(t *testing.T) {
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("CURVE_CDC_BIN", exe)
	t.Setenv("CDC_TEST_BRIDGE", "1")
	ctx := context.Background()
	c := Client{}
	t.Setenv("EXPECTED_REQUEST", `{"kind":"vault","name":"fund","op":"create","options":{"limit":"1.2","lock":"2 days"}}`)
	t.Setenv("BRIDGE_RESPONSE", `{"ok":true,"result":{"id":"C123","kind":"vault","name":"fund"}}`)
	v, err := c.Vault(ctx, "fund", VaultOptions{Limit: "1.2", Lock: "2 days"})
	if err != nil || v.ID != "C123" {
		t.Fatal(v, err)
	}
	t.Setenv("EXPECTED_REQUEST", `{"action":"send","name":"fund","network":"mainnet","op":"call","params":["1.2","G123"]}`)
	t.Setenv("BRIDGE_RESPONSE", `{"ok":false,"error":"locked"}`)
	err = Client{Mainnet: true}.Send(ctx, "fund", "1.2", "G123")
	if err == nil || err.Error() != "locked" {
		t.Fatal(err)
	}
	t.Setenv("EXPECTED_REQUEST", `{"action":"results","name":"poll","op":"call","params":[]}`)
	t.Setenv("BRIDGE_RESPONSE", `{"ok":true,"result":[{"option":"yes","votes":1}]}`)
	r, err := c.Results(ctx, "poll")
	if err != nil || len(r) != 1 || r[0].Votes != 1 {
		t.Fatal(r, err)
	}
	t.Setenv("EXPECTED_REQUEST", `{"name":"fund","op":"promote"}`)
	t.Setenv("BRIDGE_RESPONSE", `{"ok":true,"result":{"name":"fund","id":"C456","network":"mainnet","kind":"vault"}}`)
	promoted, err := c.Promote(ctx, "fund")
	if err != nil || promoted.Network != "mainnet" {
		t.Fatal(promoted, err)
	}
	t.Setenv("EXPECTED_REQUEST", `{"name":"loan","op":"promote","options":{"asset":"DEBT:mainnet","quote":"PLEDGE:mainnet"}}`)
	if _, err = c.PromoteWithOptions(ctx, "loan", PromotionOptions{Asset: "DEBT:mainnet", Quote: "PLEDGE:mainnet"}); err != nil {
		t.Fatal(err)
	}
	t.Setenv("EXPECTED_REQUEST", `{"name":"loan","op":"promote","options":{"quote":"PLEDGE:mainnet"}}`)
	if _, err = c.PromoteWithOptions(ctx, "loan", PromotionOptions{Quote: "PLEDGE:mainnet"}); err != nil {
		t.Fatal(err)
	}
	t.Setenv("EXPECTED_REQUEST", `{"name":"fund","op":"promote"}`)
	t.Setenv("BRIDGE_RESPONSE", "not JSON")
	if _, err = c.Promote(ctx, "fund"); err == nil {
		t.Fatal("accepted malformed output")
	}
}

func TestLocal(t *testing.T) {
	if os.Getenv("CURVE_LOCAL") != "1" {
		t.Skip("requires local Stellar")
	}
	t.Setenv("CURVE_HOME", t.TempDir())
	ctx := context.Background()
	c := Client{}
	if _, err := c.Account(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Wallet(ctx, "pay", WalletOptions{}); err != nil {
		t.Fatal(err)
	}
	if err := c.Deposit(ctx, "pay", "1.0000001"); err != nil {
		t.Fatal(err)
	}
	if b, err := c.Balance(ctx, "pay"); err != nil || b != "1.0000001" {
		t.Fatal(b, err)
	}
	if err := c.Withdraw(ctx, "pay", "1"); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Vault(ctx, "save", VaultOptions{Lock: "1 day"}); err != nil {
		t.Fatal(err)
	}
	if date, err := c.Unlock(ctx, "save"); err != nil || date.IsZero() {
		t.Fatal(date, err)
	}
	if _, err := c.Workflow(ctx, "orders", WorkflowOptions{Stages: []string{"new", "done"}}); err != nil {
		t.Fatal(err)
	}
	id, err := c.Open(ctx, "orders")
	if err != nil {
		t.Fatal(err)
	}
	if s, err := c.Status(ctx, "orders", id); err != nil || s != "new" {
		t.Fatal(s, err)
	}
	if s, err := c.Advance(ctx, "orders", id); err != nil || s != "done" {
		t.Fatal(s, err)
	}
	if _, err := c.Poll(ctx, "place", PollOptions{Question: "Where?", Options: []string{"London", "Lagos"}, Duration: "1 day"}); err != nil {
		t.Fatal(err)
	}
	if err := c.Vote(ctx, "place", 2); err != nil {
		t.Fatal(err)
	}
	if r, err := c.Results(ctx, "place"); err != nil || len(r) != 2 || r[1].Votes != 1 {
		t.Fatal(r, err)
	}
	p, err := c.Passes(ctx, "show", PassesOptions{Title: "Show", Capacity: 2})
	if err != nil {
		t.Fatal(err)
	}
	if apps, err := c.List(ctx); err != nil || len(apps) != 5 {
		t.Fatal(apps, err)
	}
	t.Setenv("CURVE_HOME", t.TempDir())
	if _, err := c.Join(ctx, "guest", p.ID); err != nil {
		t.Fatal(err)
	}
	if n, err := c.Claim(ctx, "guest"); err != nil || n != 1 {
		t.Fatal(n, err)
	}
}

func TestVariant(t *testing.T) {
	if os.Getenv("CURVE_LOCAL") != "1" {
		t.Skip("requires local Stellar")
	}
	t.Setenv("CURVE_HOME", t.TempDir())
	c := Client{}
	ctx := context.Background()
	if _, err := c.Quota(ctx, "usage", 2, "1 hour"); err != nil {
		t.Fatal(err)
	}
	owner, err := c.Account(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if n, err := c.Call(ctx, "usage", "left", owner); err != nil || string(n) != "2" {
		t.Fatal(err, string(n))
	}
	rawToken, tokenErr := c.Request(ctx, map[string]any{"op": "assets", "action": "id", "params": []string{"BIND"}})
	if tokenErr != nil {
		t.Fatal(tokenErr)
	}
	var token string
	if err := json.Unmarshal(rawToken, &token); err != nil {
		t.Fatal(err)
	}
	if _, err := (Client{Asset: token}).Wallet(ctx, "issued", WalletOptions{}); err != nil {
		t.Fatal(err)
	}
	if value, err := c.Call(ctx, "issued", "balance"); err != nil || string(value) != `"0.0000000"` {
		t.Fatal(err, string(value))
	}
	if _, err := c.Budget(ctx, "daily", "25"); err != nil {
		t.Fatal(err)
	}
	if n, err := c.Call(ctx, "daily", "remaining"); err != nil || string(n) != `"25.0000000"` {
		t.Fatal(err, string(n))
	}
	_, err = c.Create(ctx, "passbook", "door", map[string]any{"capacity": 2, "features": []string{"expand"}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = c.Call(ctx, "door", "expand", "5"); err != nil {
		t.Fatal(err)
	}
	v, err := c.Call(ctx, "door", "remaining")
	if err != nil || string(v) != "7" {
		t.Fatal(err, string(v))
	}
}
