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
    """Use mainnet=True for explicitly configured Mainnet operations. Timeouts never trigger retries."""

    asset: str | None = None
    mainnet: bool = False
    timeout: float | None = None

    def _request(self, op: str, **data: Any) -> Any:
        if op == "create" and self.asset is not None:
            data["asset"] = self.asset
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

    def claimable(self, asset: str, amount: str, to: str, until: str | None = None) -> Any:
        params = [asset, amount, to]
        if until is not None:
            params.append(until)
        return self._request("claimables", action="send", params=params)

    def claim_balance(self, balance_id: str) -> Any:
        return self._request("claimables", action="claim", params=[balance_id])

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

    def promote(self, name: str, *, asset: str | None = None, quote: str | None = None) -> Instance:
        options = {key: value for key, value in {"asset": asset, "quote": quote}.items() if value is not None}
        data = {"options": options} if options else {}
        return Instance(**self._request("promote", name=name, **data))

# BEGIN CDC constructors
    def agenda(self, name: str, capacity: int) -> Instance:
        return self._create("agenda", name, capacity=capacity)

    def airdrop(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("airdrop", name, capacity=capacity, duration=duration)

    def allowancewallet(self, name: str, beneficiary: str, amount: str, duration: str) -> Instance:
        return self._create("allowancewallet", name, beneficiary=beneficiary, amount=amount, duration=duration)

    def atomictrade(self, name: str, beneficiary: str, quote: str, amount: str, goal: str, duration: str) -> Instance:
        return self._create("atomictrade", name, beneficiary=beneficiary, quote=quote, amount=amount, goal=goal, duration=duration)

    def attendance(self, name: str, capacity: int) -> Instance:
        return self._create("attendance", name, capacity=capacity)

    def auction(self, name: str, amount: str, duration: str) -> Instance:
        return self._create("auction", name, amount=amount, duration=duration)

    def authorship(self, name: str) -> Instance:
        return self._create("authorship", name)

    def batchcredit(self, name: str, duration: str) -> Instance:
        return self._create("batchcredit", name, duration=duration)

    def bond(self, name: str, seller: str, beneficiary: str, amount: str, duration: str) -> Instance:
        return self._create("bond", name, seller=seller, beneficiary=beneficiary, amount=amount, duration=duration)

    def bonding(self, name: str, amount: str, capacity: int) -> Instance:
        return self._create("bonding", name, amount=amount, capacity=capacity)

    def bookkeeping(self, name: str, capacity: int) -> Instance:
        return self._create("bookkeeping", name, capacity=capacity)

    def bookloan(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("bookloan", name, capacity=capacity, duration=duration)

    def bounty(self, name: str, amount: str, duration: str) -> Instance:
        return self._create("bounty", name, amount=amount, duration=duration)

    def bundle(self, name: str, capacity: int) -> Instance:
        return self._create("bundle", name, capacity=capacity)

    def buyback(self, name: str, amount: str) -> Instance:
        return self._create("buyback", name, amount=amount)

    def calibration(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("calibration", name, capacity=capacity, duration=duration)

    def capped(self, name: str, capacity: int) -> Instance:
        return self._create("capped", name, capacity=capacity)

    def changeorder(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("changeorder", name, beneficiary=beneficiary, capacity=capacity)

    def checkpoint(self, name: str, capacity: int) -> Instance:
        return self._create("checkpoint", name, capacity=capacity)

    def circle(self, name: str, capacity: int) -> Instance:
        return self._create("circle", name, capacity=capacity)

    def circuit(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("circuit", name, beneficiary=beneficiary, duration=duration)

    def classroom(self, name: str, capacity: int) -> Instance:
        return self._create("classroom", name, capacity=capacity)

    def clawback(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("clawback", name, beneficiary=beneficiary, duration=duration)

    def cliffvesting(self, name: str, beneficiary: str, amount: str, duration: str, cliff: str) -> Instance:
        return self._create("cliffvesting", name, beneficiary=beneficiary, amount=amount, duration=duration, cliff=cliff)

    def coldchain(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("coldchain", name, beneficiary=beneficiary, capacity=capacity)

    def collection(self, name: str, capacity: int) -> Instance:
        return self._create("collection", name, capacity=capacity)

    def consent(self, name: str, duration: str) -> Instance:
        return self._create("consent", name, duration=duration)

    def cooldown(self, name: str, duration: str) -> Instance:
        return self._create("cooldown", name, duration=duration)

    def council(self, name: str, capacity: int) -> Instance:
        return self._create("council", name, capacity=capacity)

    def debate(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("debate", name, beneficiary=beneficiary, capacity=capacity)

    def delegation(self, name: str) -> Instance:
        return self._create("delegation", name)

    def directory(self, name: str) -> Instance:
        return self._create("directory", name)

    def donationbox(self, name: str) -> Instance:
        return self._create("donationbox", name)

    def duel(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("duel", name, beneficiary=beneficiary, capacity=capacity)

    def dutchsale(self, name: str, goal: str, amount: str, duration: str) -> Instance:
        return self._create("dutchsale", name, goal=goal, amount=amount, duration=duration)

    def earnest(self, name: str, seller: str, amount: str, goal: str, duration: str) -> Instance:
        return self._create("earnest", name, seller=seller, amount=amount, goal=goal, duration=duration)

    def endorsements(self, name: str, capacity: int) -> Instance:
        return self._create("endorsements", name, capacity=capacity)

    def envelope(self, name: str, capacity: int) -> Instance:
        return self._create("envelope", name, capacity=capacity)

    def equipment(self, name: str, capacity: int) -> Instance:
        return self._create("equipment", name, capacity=capacity)

    def exam(self, name: str, duration: str) -> Instance:
        return self._create("exam", name, duration=duration)

    def feed(self, name: str, duration: str) -> Instance:
        return self._create("feed", name, duration=duration)

    def finding(self, name: str, beneficiary: str) -> Instance:
        return self._create("finding", name, beneficiary=beneficiary)

    def follows(self, name: str) -> Instance:
        return self._create("follows", name)

    def forum(self, name: str) -> Instance:
        return self._create("forum", name)

    def forwarding(self, name: str, beneficiary: str) -> Instance:
        return self._create("forwarding", name, beneficiary=beneficiary)

    def fusion(self, name: str, capacity: int) -> Instance:
        return self._create("fusion", name, capacity=capacity)

    def goalvault(self, name: str, goal: str) -> Instance:
        return self._create("goalvault", name, goal=goal)

    def gradebook(self, name: str, capacity: int) -> Instance:
        return self._create("gradebook", name, capacity=capacity)

    def groupbuy(self, name: str, amount: str, capacity: int, duration: str) -> Instance:
        return self._create("groupbuy", name, amount=amount, capacity=capacity, duration=duration)

    def groupentry(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("groupentry", name, beneficiary=beneficiary, capacity=capacity)

    def guardian(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("guardian", name, beneficiary=beneficiary, duration=duration)

    def guestbook(self, name: str) -> Instance:
        return self._create("guestbook", name)

    def handover(self, name: str, duration: str) -> Instance:
        return self._create("handover", name, duration=duration)

    def heartbeat(self, name: str, duration: str) -> Instance:
        return self._create("heartbeat", name, duration=duration)

    def helpdesk(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("helpdesk", name, beneficiary=beneficiary, duration=duration)

    def inheritance(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("inheritance", name, beneficiary=beneficiary, duration=duration)

    def inspection(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("inspection", name, beneficiary=beneficiary, capacity=capacity)

    def inspectionpay(self, name: str, seller: str, amount: str, duration: str) -> Instance:
        return self._create("inspectionpay", name, seller=seller, amount=amount, duration=duration)

    def installment(self, name: str, beneficiary: str, amount: str, capacity: int, duration: str) -> Instance:
        return self._create("installment", name, beneficiary=beneficiary, amount=amount, capacity=capacity, duration=duration)

    def journal(self, name: str) -> Instance:
        return self._create("journal", name)

    def leaderboard(self, name: str, duration: str) -> Instance:
        return self._create("leaderboard", name, duration=duration)

    def lease(self, name: str, duration: str) -> Instance:
        return self._create("lease", name, duration=duration)

    def leavebank(self, name: str) -> Instance:
        return self._create("leavebank", name)

    def legalhold(self, name: str, beneficiary: str) -> Instance:
        return self._create("legalhold", name, beneficiary=beneficiary)

    def limitbook(self, name: str, capacity: int) -> Instance:
        return self._create("limitbook", name, capacity=capacity)

    def liquiditypool(self, name: str, quote: str, fee: int) -> Instance:
        return self._create("liquiditypool", name, quote=quote, fee=fee)

    def loyalty(self, name: str, capacity: int) -> Instance:
        return self._create("loyalty", name, capacity=capacity)

    def maintenance(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("maintenance", name, beneficiary=beneficiary, capacity=capacity)

    def mandate(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("mandate", name, beneficiary=beneficiary, capacity=capacity)

    def manifest(self, name: str, beneficiary: str) -> Instance:
        return self._create("manifest", name, beneficiary=beneficiary)

    def matched(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("matched", name, beneficiary=beneficiary, duration=duration)

    def mediation(self, name: str, seller: str, beneficiary: str, amount: str, duration: str) -> Instance:
        return self._create("mediation", name, seller=seller, beneficiary=beneficiary, amount=amount, duration=duration)

    def mentorship(self, name: str, capacity: int) -> Instance:
        return self._create("mentorship", name, capacity=capacity)

    def metered(self, name: str, beneficiary: str, amount: str) -> Instance:
        return self._create("metered", name, beneficiary=beneficiary, amount=amount)

    def mileage(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("mileage", name, beneficiary=beneficiary, capacity=capacity)

    def milestones(self, name: str, seller: str, amount: str, capacity: int, duration: str) -> Instance:
        return self._create("milestones", name, seller=seller, amount=amount, capacity=capacity, duration=duration)

    def moderation(self, name: str, capacity: int) -> Instance:
        return self._create("moderation", name, capacity=capacity)

    def motion(self, name: str) -> Instance:
        return self._create("motion", name)

    def netting(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("netting", name, beneficiary=beneficiary, duration=duration)

    def newsroom(self, name: str) -> Instance:
        return self._create("newsroom", name)

    def officehours(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("officehours", name, capacity=capacity, duration=duration)

    def payroll(self, name: str) -> Instance:
        return self._create("payroll", name)

    def petition(self, name: str, capacity: int) -> Instance:
        return self._create("petition", name, capacity=capacity)

    def plusone(self, name: str) -> Instance:
        return self._create("plusone", name)

    def preorder(self, name: str, amount: str, capacity: int, duration: str) -> Instance:
        return self._create("preorder", name, amount=amount, capacity=capacity, duration=duration)

    def prerequisite(self, name: str) -> Instance:
        return self._create("prerequisite", name)

    def procurement(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("procurement", name, capacity=capacity, duration=duration)

    def production(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("production", name, beneficiary=beneficiary, capacity=capacity)

    def quest(self, name: str, capacity: int) -> Instance:
        return self._create("quest", name, capacity=capacity)

    def quorum(self, name: str, capacity: int) -> Instance:
        return self._create("quorum", name, capacity=capacity)

    def quota(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("quota", name, capacity=capacity, duration=duration)

    def railpass(self, name: str, capacity: int) -> Instance:
        return self._create("railpass", name, capacity=capacity)

    def ratings(self, name: str) -> Instance:
        return self._create("ratings", name)

    def rebate(self, name: str, amount: str, goal: str) -> Instance:
        return self._create("rebate", name, amount=amount, goal=goal)

    def recall(self, name: str, capacity: int) -> Instance:
        return self._create("recall", name, capacity=capacity)

    def receipt(self, name: str, capacity: int) -> Instance:
        return self._create("receipt", name, capacity=capacity)

    def recording(self, name: str, beneficiary: str) -> Instance:
        return self._create("recording", name, beneficiary=beneficiary)

    def recusal(self, name: str) -> Instance:
        return self._create("recusal", name)

    def redemption(self, name: str) -> Instance:
        return self._create("redemption", name)

    def referendum(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("referendum", name, capacity=capacity, duration=duration)

    def reimbursement(self, name: str, beneficiary: str, amount: str) -> Instance:
        return self._create("reimbursement", name, beneficiary=beneficiary, amount=amount)

    def rental(self, name: str, duration: str) -> Instance:
        return self._create("rental", name, duration=duration)

    def reservation(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("reservation", name, capacity=capacity, duration=duration)

    def reservevault(self, name: str, amount: str, duration: str) -> Instance:
        return self._create("reservevault", name, amount=amount, duration=duration)

    def rewardpool(self, name: str, amount: str, duration: str) -> Instance:
        return self._create("rewardpool", name, amount=amount, duration=duration)

    def roomplan(self, name: str, capacity: int) -> Instance:
        return self._create("roomplan", name, capacity=capacity)

    def rota(self, name: str, capacity: int) -> Instance:
        return self._create("rota", name, capacity=capacity)

    def roundup(self, name: str, amount: str, beneficiary: str) -> Instance:
        return self._create("roundup", name, amount=amount, beneficiary=beneficiary)

    def routing(self, name: str, capacity: int) -> Instance:
        return self._create("routing", name, capacity=capacity)

    def royalty(self, name: str, amount: str) -> Instance:
        return self._create("royalty", name, amount=amount)

    def safelist(self, name: str, duration: str) -> Instance:
        return self._create("safelist", name, duration=duration)

    def salary(self, name: str, beneficiary: str, amount: str, duration: str) -> Instance:
        return self._create("salary", name, beneficiary=beneficiary, amount=amount, duration=duration)

    def savingsclub(self, name: str, beneficiary: str, amount: str, capacity: int, duration: str) -> Instance:
        return self._create("savingsclub", name, beneficiary=beneficiary, amount=amount, capacity=capacity, duration=duration)

    def scholarship(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("scholarship", name, capacity=capacity, duration=duration)

    def seasonpass(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("seasonpass", name, beneficiary=beneficiary, capacity=capacity)

    def seating(self, name: str, capacity: int) -> Instance:
        return self._create("seating", name, capacity=capacity)

    def securedloan(self, name: str, beneficiary: str, quote: str, amount: str, goal: str, interest: int, duration: str) -> Instance:
        return self._create("securedloan", name, beneficiary=beneficiary, quote=quote, amount=amount, goal=goal, interest=interest, duration=duration)

    def shifts(self, name: str, capacity: int) -> Instance:
        return self._create("shifts", name, capacity=capacity)

    def shipment(self, name: str) -> Instance:
        return self._create("shipment", name)

    def showcase(self, name: str, capacity: int) -> Instance:
        return self._create("showcase", name, capacity=capacity)

    def sinkingfund(self, name: str, beneficiary: str) -> Instance:
        return self._create("sinkingfund", name, beneficiary=beneficiary)

    def speakerqueue(self, name: str, capacity: int) -> Instance:
        return self._create("speakerqueue", name, capacity=capacity)

    def sponsorship(self, name: str, seller: str, beneficiary: str, duration: str) -> Instance:
        return self._create("sponsorship", name, seller=seller, beneficiary=beneficiary, duration=duration)

    def stagecue(self, name: str) -> Instance:
        return self._create("stagecue", name)

    def stamina(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("stamina", name, capacity=capacity, duration=duration)

    def stockroom(self, name: str, beneficiary: str) -> Instance:
        return self._create("stockroom", name, beneficiary=beneficiary)

    def subscription(self, name: str, beneficiary: str, amount: str, duration: str) -> Instance:
        return self._create("subscription", name, beneficiary=beneficiary, amount=amount, duration=duration)

    def sweep(self, name: str, beneficiary: str, amount: str) -> Instance:
        return self._create("sweep", name, beneficiary=beneficiary, amount=amount)

    def syllabus(self, name: str, capacity: int) -> Instance:
        return self._create("syllabus", name, capacity=capacity)

    def timebank(self, name: str, duration: str) -> Instance:
        return self._create("timebank", name, duration=duration)

    def timedgate(self, name: str, duration: str) -> Instance:
        return self._create("timedgate", name, duration=duration)

    def timesheet(self, name: str) -> Instance:
        return self._create("timesheet", name)

    def tipping(self, name: str, amount: str) -> Instance:
        return self._create("tipping", name, amount=amount)

    def vaultshares(self, name: str) -> Instance:
        return self._create("vaultshares", name)

    def veto(self, name: str, beneficiary: str, duration: str) -> Instance:
        return self._create("veto", name, beneficiary=beneficiary, duration=duration)

    def voucherbook(self, name: str) -> Instance:
        return self._create("voucherbook", name)

    def waitlist(self, name: str) -> Instance:
        return self._create("waitlist", name)

    def warranty(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("warranty", name, capacity=capacity, duration=duration)

    def witness(self, name: str, beneficiary: str) -> Instance:
        return self._create("witness", name, beneficiary=beneficiary)

    def workshop(self, name: str, capacity: int, duration: str) -> Instance:
        return self._create("workshop", name, capacity=capacity, duration=duration)

    def wristband(self, name: str, beneficiary: str, capacity: int) -> Instance:
        return self._create("wristband", name, beneficiary=beneficiary, capacity=capacity)
# END CDC constructors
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
