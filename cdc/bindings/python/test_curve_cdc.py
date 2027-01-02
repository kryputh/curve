import json
import os
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from curve_cdc import Client, CurveError, VoteCount, QuotaContract, SecuredloanContract


class TestBridge(unittest.TestCase):
    @patch("subprocess.run")
    def test_protocol(self, run):
        response = run.return_value
        response.returncode = 0
        response.stdout = b'{"ok":true,"result":{"name":"pay","kind":"vault","id":"C123","network":"testnet"}}'
        app = Client().vault("pay", lock="2 days", limit="1.2")
        self.assertEqual(app.network, "testnet")
        self.assertEqual(json.loads(run.call_args.kwargs["input"]), {
            "op": "create", "name": "pay", "kind": "vault",
            "options": {"limit": "1.2", "lock": "2 days"},
        })
        response.stdout = b'{"ok":true,"result":{"name":"pay","kind":"vault","id":"C456","network":"mainnet"}}'
        self.assertEqual(Client().promote("pay").network, "mainnet")
        self.assertEqual(json.loads(run.call_args.kwargs["input"]), {"op": "promote", "name": "pay"})
        Client().promote("loan", asset="DEBT:mainnet", quote="PLEDGE:mainnet")
        self.assertEqual(json.loads(run.call_args.kwargs["input"]), {
            "op": "promote", "name": "loan",
            "options": {"asset": "DEBT:mainnet", "quote": "PLEDGE:mainnet"},
        })
        Client().promote("loan", quote="PLEDGE:mainnet")
        self.assertEqual(json.loads(run.call_args.kwargs["input"]), {
            "op": "promote", "name": "loan", "options": {"quote": "PLEDGE:mainnet"},
        })
        response.returncode = 1
        response.stdout = b'{"ok":false,"error":"locked"}'
        with self.assertRaisesRegex(CurveError, "locked"):
            Client(mainnet=True).send("pay", "1.2", "G123")
        self.assertEqual(json.loads(run.call_args.kwargs["input"]), {
            "op": "call", "name": "pay", "network": "mainnet",
            "action": "send", "params": ["1.2", "G123"],
        })
        response.stdout = b"malformed"
        with self.assertRaises(CurveError):
            Client().account()

    @patch("subprocess.run")
    def test_bound_contract_methods(self, run):
        def reply(result):
            run.return_value.returncode = 0
            run.return_value.stdout = json.dumps({"ok": True, "result": result}).encode()
        def request():
            return json.loads(run.call_args.kwargs["input"])
        c = Client(timeout=120)
        reply({"name": "usage", "kind": "quota", "id": "C123", "network": "testnet"})
        quota = c.quota("usage", 2, "1 hour")
        self.assertIsInstance(quota, QuotaContract)
        self.assertNotIn("_client", repr(quota))
        profile = quota._client.home
        reply(2)
        with patch.dict(os.environ, CURVE_HOME="/tmp/a-different-signer"):
            self.assertEqual(quota.left("G123"), 2)
        self.assertEqual(run.call_args.kwargs["env"]["CURVE_HOME"], profile)
        self.assertEqual(request(), {"op": "call", "name": "usage", "action": "left", "params": ["G123"]})
        reply(None)
        quota.charge("G123", 1)
        self.assertEqual(request()["params"], ["G123", "1"])
        reply({"name": "debt", "kind": "securedloan", "id": "C456", "network": "testnet"})
        loan = c.join("debt", "C456")
        self.assertIsInstance(loan, SecuredloanContract)
        reply("2027-01-02T12:00:00.000Z")
        self.assertIsNotNone(loan.due().tzinfo)
        reply(None)
        loan.repay()
        self.assertEqual(request(), {"op": "call", "name": "debt", "action": "repay", "params": []})
        reply({"name": "debt", "kind": "securedloan", "id": "C789", "network": "mainnet"})
        live = c.promote("debt", asset="DEBT:mainnet", quote="PLEDGE:mainnet")
        reply(None)
        live.collect()
        self.assertEqual(request()["network"], "mainnet")
        self.assertEqual(request()["action"], "collect")

    @unittest.skipUnless(os.getenv("CURVE_LOCAL") == "1", "requires local Stellar")
    def test_local(self):
        c = Client(timeout=90)
        with TemporaryDirectory() as home, patch.dict(os.environ, CURVE_HOME=home):
            self.assertTrue(c.account().startswith("G"))
            self.assertEqual(c.wallet("pay").network, "local")
            c.deposit("pay", "2")
            c.send("pay", "0.1", c.account())
            self.assertEqual(c.balance("pay"), "1.9000000")
            c.vault("save", lock="1 day")
            self.assertIsNotNone(c.unlock("save").tzinfo)
            c.poll("place", question="Where?", options=["London", "Lagos"], duration="1 day")
            c.vote("place", 2)
            self.assertEqual(c.results("place")[1], VoteCount("Lagos", 1))
            self.assertIsNotNone(c.closes("place").tzinfo)
            c.workflow("orders", stages=["new", "done"])
            record = c.open("orders")
            self.assertEqual(c.count("orders"), 1)
            self.assertEqual(c.advance("orders", record), "done")
            p = c.passes("show", title="Show", capacity=2)
            self.assertEqual(len(c.list()), 5)
            with TemporaryDirectory() as guest, patch.dict(os.environ, CURVE_HOME=guest):
                c.join("guest", p.id)
                self.assertEqual(c.claim("guest"), 1)
                self.assertEqual(c.remaining("guest"), 1)

    @unittest.skipUnless(os.getenv("CURVE_LOCAL") == "1", "requires local Stellar")
    def test_variant(self):
        with TemporaryDirectory() as home, patch.dict(os.environ, CURVE_HOME=home):
            c = Client()
            quota = c.quota("usage", 2, "1 hour")
            self.assertEqual(quota.left(c.account()), 2)
            quota.charge(c.account(), 1)
            self.assertEqual(quota.left(c.account()), 1)
            token = c.request("assets", action="id", params=["BIND"])
            Client(asset=token).wallet("issued")
            self.assertEqual(c.call("issued", "balance"), "0.0000000")
            c.budget("daily", "25")
            self.assertEqual(c.call("daily", "remaining"), "25.0000000")
            c.create("passbook", "door", capacity=2, features=["redeem"])
            self.assertEqual(c.call("door", "claim"), 1)
            self.assertEqual(c.call("door", "redeem", c.account()), 1)
            with self.assertRaises(CurveError):
                c.call("door", "expand", 10)
