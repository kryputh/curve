"""Curve CDC. Serialize calls using the same signer. Amounts are decimal XLM strings."""

from __future__ import annotations
from dataclasses import dataclass
from datetime import datetime
import json
import os
import subprocess
from typing import Any


class CurveError(RuntimeError):
    """Curve rejected a request or the local bridge failed."""


@dataclass(frozen=True)
class Instance:
    name: str
    kind: str
    id: str
    network: str | None = None


@dataclass(frozen=True)
class VoteCount:
    option: str
    votes: int


@dataclass(frozen=True, kw_only=True)
class Client:
    """Use mainnet=True only for promoted apps. Timeouts never trigger retries."""

    mainnet: bool = False
    timeout: float | None = None

    def _request(self, op: str, **data: Any) -> Any:
        if self.mainnet is True:
            data["network"] = "mainnet"
        elif self.mainnet is not False:
            raise ValueError("mainnet must be a boolean")
        binary = os.getenv("CURVE_CDC_BIN") or "curve-cdc"
        try:
            proc = subprocess.run(
                [binary, "bridge"],
                input=json.dumps({"op": op, **data}).encode(),
                capture_output=True,
                timeout=self.timeout,
                check=False,
            )
            reply = json.loads(proc.stdout)
        except (OSError, subprocess.TimeoutExpired, ValueError) as exc:
            raise CurveError("Curve CDC bridge failed. Check state before retrying.") from exc
        if not isinstance(reply, dict):
            raise CurveError("Invalid Curve CDC reply")
        if proc.returncode or reply.get("ok") is not True:
            raise CurveError(reply.get("error") or "Curve CDC bridge failed")
        return reply.get("result")

    def _call(self, name: str, action: str, *args: str | int) -> Any:
        return self._request("call", name=name, action=action, params=list(map(str, args)))

    def _create(self, kind: str, name: str, **options: Any) -> Instance:
        rules = {k: v for k, v in options.items() if v is not None}
        return Instance(**self._request("create", kind=kind, name=name, options=rules))

    def request(self, op: str, **data: Any) -> Any:
        return self._request(op, **data)

    def create(self, kind: str, name: str, **options: Any) -> Instance:
        return self._create(kind, name, **options)

    def call(self, name: str, action: str, *params: Any) -> Any:
        values = [str(v).lower() if isinstance(v, bool) else str(v) for v in params]
        return self._call(name, action, *values)

    def account(self) -> str:
        return self._request("account")

    def list(self) -> list[Instance]:
        return [Instance(**app) for app in self._request("list")]

    def join(self, name: str, invite: str) -> Instance:
        return Instance(**self._request("join", name=name, invite=invite))

    def promote(self, name: str) -> Instance:
        return Instance(**self._request("promote", name=name))

    def budget(self, name: str, amount: str) -> Instance:
        return self._create("budget", name, amount=amount)

    def notice(self, name: str, duration: str) -> Instance:
        return self._create("notice", name, duration=duration)

    def joint(self, name: str, beneficiary: str) -> Instance:
        return self._create("joint", name, beneficiary=beneficiary)

    def invoice(self, name: str, amount: str) -> Instance:
        return self._create("invoice", name, amount=amount)

    def gift(self, name: str, beneficiary: str, amount: str, duration: str) -> Instance:
        return self._create("gift", name, beneficiary=beneficiary, amount=amount, duration=duration)

    def store(self, name: str, amount: str, capacity: int) -> Instance:
        return self._create("store", name, amount=amount, capacity=capacity)

    def roles(self, name: str) -> Instance:
        return self._create("roles", name)

    def credentials(self, name: str, duration: str) -> Instance:
        return self._create("credentials", name, duration=duration)

    def registry(self, name: str) -> Instance:
        return self._create("registry", name)

    def wallet(self, name: str, *, limit: str | None = None) -> Instance:
        return self._create("wallet", name, limit=limit)

    def vault(self, name: str, *, lock: str | None = None, limit: str | None = None) -> Instance:
        return self._create("vault", name, lock=lock, limit=limit)

    def poll(self, name: str, *, question: str, options: list[str], duration: str) -> Instance:
        return self._create("poll", name, question=question, options=options, duration=duration)

    def passes(self, name: str, *, title: str, capacity: int) -> Instance:
        return self._create("passes", name, title=title, capacity=capacity)

    def workflow(self, name: str, *, stages: list[str], self_service: bool = False) -> Instance:
        return self._create("workflow", name, stages=stages, selfService=self_service)

    def balance(self, name: str) -> str:
        return self._call(name, "balance")

    def unlock(self, name: str) -> datetime:
        return datetime.fromisoformat(self._call(name, "unlock").replace("Z", "+00:00"))

    def deposit(self, name: str, amount: str) -> None:
        self._call(name, "deposit", amount)

    def withdraw(self, name: str, amount: str) -> None:
        self._call(name, "withdraw", amount)

    def send(self, name: str, amount: str, address: str) -> None:
        self._call(name, "send", amount, address)

    def vote(self, name: str, one_based: int) -> None:
        self._call(name, "vote", one_based)

    def results(self, name: str) -> list[VoteCount]:
        return [VoteCount(**item) for item in self._call(name, "results")]

    def closes(self, name: str) -> datetime:
        return datetime.fromisoformat(self._call(name, "closes").replace("Z", "+00:00"))

    def claim(self, name: str) -> int:
        return self._call(name, "claim")

    def remaining(self, name: str) -> int:
        return self._call(name, "remaining")

    def open(self, name: str) -> int:
        return self._call(name, "open")

    def count(self, name: str) -> int:
        return self._call(name, "count")

    def status(self, name: str, record_id: int) -> str:
        return self._call(name, "status", record_id)

    def advance(self, name: str, record_id: int) -> str:
        return self._call(name, "advance", record_id)
