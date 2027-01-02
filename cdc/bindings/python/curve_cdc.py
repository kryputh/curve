"""Curve CDC. Serialize calls using the same signer. Amounts are decimal selected-asset strings."""

from __future__ import annotations
from dataclasses import dataclass, field, replace
from datetime import datetime
import json
import os
import subprocess
from typing import Any, cast


class CurveError(RuntimeError):
    """Curve rejected a request or the local bridge failed."""


@dataclass(frozen=True)
class Instance:
    name: str
    kind: str
    id: str
    network: str | None = None
    _client: Client | None = field(default=None, repr=False, compare=False)

    def _action(self, action: str, *params: Any) -> Any:
        if self._client is None:
            raise CurveError("Open this instance through a Client before calling it")
        return self._client.call(self.name, action, *params)


@dataclass(frozen=True)
class VoteCount:
    option: str
    votes: int


@dataclass(frozen=True, kw_only=True)
class Client:
    """Use mainnet=True for explicitly configured Mainnet operations. Timeouts never trigger retries."""

    asset: str | None = None
    home: str | None = None
    mainnet: bool = False
    timeout: float | None = None

    def __post_init__(self) -> None:
        if self.home is not None:
            object.__setattr__(self, "home", os.path.abspath(os.path.expanduser(self.home)))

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
                **({"env": {**os.environ, "CURVE_HOME": self.home}} if self.home is not None else {}),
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
        return self._instance(self._request("create", kind=kind, name=name, options=rules))

    def _instance(self, info: dict[str, Any]) -> Instance:
        network = info.get("network")
        profile = self.home or os.path.abspath(os.getenv("CURVE_HOME", os.path.expanduser("~/.curve")))
        selected = replace(self, home=profile, mainnet=self.mainnet if network is None else network == "mainnet")
        kind = _CONTRACT_TYPES.get(info["kind"], Instance)
        return kind(**info, _client=selected)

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
        return [self._instance(app) for app in self._request("list")]

    def join(self, name: str, invite: str) -> Instance:
        return self._instance(self._request("join", name=name, invite=invite))

    def promote(self, name: str, *, asset: str | None = None, quote: str | None = None) -> Instance:
        options = {key: value for key, value in {"asset": asset, "quote": quote}.items() if value is not None}
        data = {"options": options} if options else {}
        return self._instance(self._request("promote", name=name, **data))

# BEGIN CDC constructors
    def agenda(self, name: str, capacity: int) -> AgendaContract:
        return cast(AgendaContract, self._create("agenda", name, capacity=capacity))

    def airdrop(self, name: str, capacity: int, duration: str) -> AirdropContract:
        return cast(AirdropContract, self._create("airdrop", name, capacity=capacity, duration=duration))

    def allowancewallet(self, name: str, beneficiary: str, amount: str, duration: str) -> AllowancewalletContract:
        return cast(AllowancewalletContract, self._create("allowancewallet", name, beneficiary=beneficiary, amount=amount, duration=duration))

    def atomictrade(self, name: str, beneficiary: str, quote: str, amount: str, goal: str, duration: str) -> AtomictradeContract:
        return cast(AtomictradeContract, self._create("atomictrade", name, beneficiary=beneficiary, quote=quote, amount=amount, goal=goal, duration=duration))

    def attendance(self, name: str, capacity: int) -> AttendanceContract:
        return cast(AttendanceContract, self._create("attendance", name, capacity=capacity))

    def auction(self, name: str, amount: str, duration: str) -> AuctionContract:
        return cast(AuctionContract, self._create("auction", name, amount=amount, duration=duration))

    def authorship(self, name: str) -> AuthorshipContract:
        return cast(AuthorshipContract, self._create("authorship", name))

    def batchcredit(self, name: str, duration: str) -> BatchcreditContract:
        return cast(BatchcreditContract, self._create("batchcredit", name, duration=duration))

    def bond(self, name: str, seller: str, beneficiary: str, amount: str, duration: str) -> BondContract:
        return cast(BondContract, self._create("bond", name, seller=seller, beneficiary=beneficiary, amount=amount, duration=duration))

    def bonding(self, name: str, amount: str, capacity: int) -> BondingContract:
        return cast(BondingContract, self._create("bonding", name, amount=amount, capacity=capacity))

    def bookkeeping(self, name: str, capacity: int) -> BookkeepingContract:
        return cast(BookkeepingContract, self._create("bookkeeping", name, capacity=capacity))

    def bookloan(self, name: str, capacity: int, duration: str) -> BookloanContract:
        return cast(BookloanContract, self._create("bookloan", name, capacity=capacity, duration=duration))

    def bounty(self, name: str, amount: str, duration: str) -> BountyContract:
        return cast(BountyContract, self._create("bounty", name, amount=amount, duration=duration))

    def bundle(self, name: str, capacity: int) -> BundleContract:
        return cast(BundleContract, self._create("bundle", name, capacity=capacity))

    def buyback(self, name: str, amount: str) -> BuybackContract:
        return cast(BuybackContract, self._create("buyback", name, amount=amount))

    def calibration(self, name: str, capacity: int, duration: str) -> CalibrationContract:
        return cast(CalibrationContract, self._create("calibration", name, capacity=capacity, duration=duration))

    def capped(self, name: str, capacity: int) -> CappedContract:
        return cast(CappedContract, self._create("capped", name, capacity=capacity))

    def changeorder(self, name: str, beneficiary: str, capacity: int) -> ChangeorderContract:
        return cast(ChangeorderContract, self._create("changeorder", name, beneficiary=beneficiary, capacity=capacity))

    def checkpoint(self, name: str, capacity: int) -> CheckpointContract:
        return cast(CheckpointContract, self._create("checkpoint", name, capacity=capacity))

    def circle(self, name: str, capacity: int) -> CircleContract:
        return cast(CircleContract, self._create("circle", name, capacity=capacity))

    def circuit(self, name: str, beneficiary: str, duration: str) -> CircuitContract:
        return cast(CircuitContract, self._create("circuit", name, beneficiary=beneficiary, duration=duration))

    def classroom(self, name: str, capacity: int) -> ClassroomContract:
        return cast(ClassroomContract, self._create("classroom", name, capacity=capacity))

    def clawback(self, name: str, beneficiary: str, duration: str) -> ClawbackContract:
        return cast(ClawbackContract, self._create("clawback", name, beneficiary=beneficiary, duration=duration))

    def cliffvesting(self, name: str, beneficiary: str, amount: str, duration: str, cliff: str) -> CliffvestingContract:
        return cast(CliffvestingContract, self._create("cliffvesting", name, beneficiary=beneficiary, amount=amount, duration=duration, cliff=cliff))

    def coldchain(self, name: str, beneficiary: str, capacity: int) -> ColdchainContract:
        return cast(ColdchainContract, self._create("coldchain", name, beneficiary=beneficiary, capacity=capacity))

    def collection(self, name: str, capacity: int) -> CollectionContract:
        return cast(CollectionContract, self._create("collection", name, capacity=capacity))

    def consent(self, name: str, duration: str) -> ConsentContract:
        return cast(ConsentContract, self._create("consent", name, duration=duration))

    def cooldown(self, name: str, duration: str) -> CooldownContract:
        return cast(CooldownContract, self._create("cooldown", name, duration=duration))

    def council(self, name: str, capacity: int) -> CouncilContract:
        return cast(CouncilContract, self._create("council", name, capacity=capacity))

    def debate(self, name: str, beneficiary: str, capacity: int) -> DebateContract:
        return cast(DebateContract, self._create("debate", name, beneficiary=beneficiary, capacity=capacity))

    def delegation(self, name: str) -> DelegationContract:
        return cast(DelegationContract, self._create("delegation", name))

    def directory(self, name: str) -> DirectoryContract:
        return cast(DirectoryContract, self._create("directory", name))

    def donationbox(self, name: str) -> DonationboxContract:
        return cast(DonationboxContract, self._create("donationbox", name))

    def duel(self, name: str, beneficiary: str, capacity: int) -> DuelContract:
        return cast(DuelContract, self._create("duel", name, beneficiary=beneficiary, capacity=capacity))

    def dutchsale(self, name: str, goal: str, amount: str, duration: str) -> DutchsaleContract:
        return cast(DutchsaleContract, self._create("dutchsale", name, goal=goal, amount=amount, duration=duration))

    def earnest(self, name: str, seller: str, amount: str, goal: str, duration: str) -> EarnestContract:
        return cast(EarnestContract, self._create("earnest", name, seller=seller, amount=amount, goal=goal, duration=duration))

    def endorsements(self, name: str, capacity: int) -> EndorsementsContract:
        return cast(EndorsementsContract, self._create("endorsements", name, capacity=capacity))

    def envelope(self, name: str, capacity: int) -> EnvelopeContract:
        return cast(EnvelopeContract, self._create("envelope", name, capacity=capacity))

    def equipment(self, name: str, capacity: int) -> EquipmentContract:
        return cast(EquipmentContract, self._create("equipment", name, capacity=capacity))

    def exam(self, name: str, duration: str) -> ExamContract:
        return cast(ExamContract, self._create("exam", name, duration=duration))

    def feed(self, name: str, duration: str) -> FeedContract:
        return cast(FeedContract, self._create("feed", name, duration=duration))

    def finding(self, name: str, beneficiary: str) -> FindingContract:
        return cast(FindingContract, self._create("finding", name, beneficiary=beneficiary))

    def follows(self, name: str) -> FollowsContract:
        return cast(FollowsContract, self._create("follows", name))

    def forum(self, name: str) -> ForumContract:
        return cast(ForumContract, self._create("forum", name))

    def forwarding(self, name: str, beneficiary: str) -> ForwardingContract:
        return cast(ForwardingContract, self._create("forwarding", name, beneficiary=beneficiary))

    def fusion(self, name: str, capacity: int) -> FusionContract:
        return cast(FusionContract, self._create("fusion", name, capacity=capacity))

    def goalvault(self, name: str, goal: str) -> GoalvaultContract:
        return cast(GoalvaultContract, self._create("goalvault", name, goal=goal))

    def gradebook(self, name: str, capacity: int) -> GradebookContract:
        return cast(GradebookContract, self._create("gradebook", name, capacity=capacity))

    def groupbuy(self, name: str, amount: str, capacity: int, duration: str) -> GroupbuyContract:
        return cast(GroupbuyContract, self._create("groupbuy", name, amount=amount, capacity=capacity, duration=duration))

    def groupentry(self, name: str, beneficiary: str, capacity: int) -> GroupentryContract:
        return cast(GroupentryContract, self._create("groupentry", name, beneficiary=beneficiary, capacity=capacity))

    def guardian(self, name: str, beneficiary: str, duration: str) -> GuardianContract:
        return cast(GuardianContract, self._create("guardian", name, beneficiary=beneficiary, duration=duration))

    def guestbook(self, name: str) -> GuestbookContract:
        return cast(GuestbookContract, self._create("guestbook", name))

    def handover(self, name: str, duration: str) -> HandoverContract:
        return cast(HandoverContract, self._create("handover", name, duration=duration))

    def heartbeat(self, name: str, duration: str) -> HeartbeatContract:
        return cast(HeartbeatContract, self._create("heartbeat", name, duration=duration))

    def helpdesk(self, name: str, beneficiary: str, duration: str) -> HelpdeskContract:
        return cast(HelpdeskContract, self._create("helpdesk", name, beneficiary=beneficiary, duration=duration))

    def inheritance(self, name: str, beneficiary: str, duration: str) -> InheritanceContract:
        return cast(InheritanceContract, self._create("inheritance", name, beneficiary=beneficiary, duration=duration))

    def inspection(self, name: str, beneficiary: str, capacity: int) -> InspectionContract:
        return cast(InspectionContract, self._create("inspection", name, beneficiary=beneficiary, capacity=capacity))

    def inspectionpay(self, name: str, seller: str, amount: str, duration: str) -> InspectionpayContract:
        return cast(InspectionpayContract, self._create("inspectionpay", name, seller=seller, amount=amount, duration=duration))

    def installment(self, name: str, beneficiary: str, amount: str, capacity: int, duration: str) -> InstallmentContract:
        return cast(InstallmentContract, self._create("installment", name, beneficiary=beneficiary, amount=amount, capacity=capacity, duration=duration))

    def journal(self, name: str) -> JournalContract:
        return cast(JournalContract, self._create("journal", name))

    def leaderboard(self, name: str, duration: str) -> LeaderboardContract:
        return cast(LeaderboardContract, self._create("leaderboard", name, duration=duration))

    def lease(self, name: str, duration: str) -> LeaseContract:
        return cast(LeaseContract, self._create("lease", name, duration=duration))

    def leavebank(self, name: str) -> LeavebankContract:
        return cast(LeavebankContract, self._create("leavebank", name))

    def legalhold(self, name: str, beneficiary: str) -> LegalholdContract:
        return cast(LegalholdContract, self._create("legalhold", name, beneficiary=beneficiary))

    def limitbook(self, name: str, capacity: int) -> LimitbookContract:
        return cast(LimitbookContract, self._create("limitbook", name, capacity=capacity))

    def liquiditypool(self, name: str, quote: str, fee: int) -> LiquiditypoolContract:
        return cast(LiquiditypoolContract, self._create("liquiditypool", name, quote=quote, fee=fee))

    def loyalty(self, name: str, capacity: int) -> LoyaltyContract:
        return cast(LoyaltyContract, self._create("loyalty", name, capacity=capacity))

    def maintenance(self, name: str, beneficiary: str, capacity: int) -> MaintenanceContract:
        return cast(MaintenanceContract, self._create("maintenance", name, beneficiary=beneficiary, capacity=capacity))

    def mandate(self, name: str, beneficiary: str, capacity: int) -> MandateContract:
        return cast(MandateContract, self._create("mandate", name, beneficiary=beneficiary, capacity=capacity))

    def manifest(self, name: str, beneficiary: str) -> ManifestContract:
        return cast(ManifestContract, self._create("manifest", name, beneficiary=beneficiary))

    def matched(self, name: str, beneficiary: str, duration: str) -> MatchedContract:
        return cast(MatchedContract, self._create("matched", name, beneficiary=beneficiary, duration=duration))

    def mediation(self, name: str, seller: str, beneficiary: str, amount: str, duration: str) -> MediationContract:
        return cast(MediationContract, self._create("mediation", name, seller=seller, beneficiary=beneficiary, amount=amount, duration=duration))

    def mentorship(self, name: str, capacity: int) -> MentorshipContract:
        return cast(MentorshipContract, self._create("mentorship", name, capacity=capacity))

    def metered(self, name: str, beneficiary: str, amount: str) -> MeteredContract:
        return cast(MeteredContract, self._create("metered", name, beneficiary=beneficiary, amount=amount))

    def mileage(self, name: str, beneficiary: str, capacity: int) -> MileageContract:
        return cast(MileageContract, self._create("mileage", name, beneficiary=beneficiary, capacity=capacity))

    def milestones(self, name: str, seller: str, amount: str, capacity: int, duration: str) -> MilestonesContract:
        return cast(MilestonesContract, self._create("milestones", name, seller=seller, amount=amount, capacity=capacity, duration=duration))

    def moderation(self, name: str, capacity: int) -> ModerationContract:
        return cast(ModerationContract, self._create("moderation", name, capacity=capacity))

    def motion(self, name: str) -> MotionContract:
        return cast(MotionContract, self._create("motion", name))

    def netting(self, name: str, beneficiary: str, duration: str) -> NettingContract:
        return cast(NettingContract, self._create("netting", name, beneficiary=beneficiary, duration=duration))

    def newsroom(self, name: str) -> NewsroomContract:
        return cast(NewsroomContract, self._create("newsroom", name))

    def officehours(self, name: str, capacity: int, duration: str) -> OfficehoursContract:
        return cast(OfficehoursContract, self._create("officehours", name, capacity=capacity, duration=duration))

    def payroll(self, name: str) -> PayrollContract:
        return cast(PayrollContract, self._create("payroll", name))

    def petition(self, name: str, capacity: int) -> PetitionContract:
        return cast(PetitionContract, self._create("petition", name, capacity=capacity))

    def plusone(self, name: str) -> PlusoneContract:
        return cast(PlusoneContract, self._create("plusone", name))

    def preorder(self, name: str, amount: str, capacity: int, duration: str) -> PreorderContract:
        return cast(PreorderContract, self._create("preorder", name, amount=amount, capacity=capacity, duration=duration))

    def prerequisite(self, name: str) -> PrerequisiteContract:
        return cast(PrerequisiteContract, self._create("prerequisite", name))

    def procurement(self, name: str, capacity: int, duration: str) -> ProcurementContract:
        return cast(ProcurementContract, self._create("procurement", name, capacity=capacity, duration=duration))

    def production(self, name: str, beneficiary: str, capacity: int) -> ProductionContract:
        return cast(ProductionContract, self._create("production", name, beneficiary=beneficiary, capacity=capacity))

    def quest(self, name: str, capacity: int) -> QuestContract:
        return cast(QuestContract, self._create("quest", name, capacity=capacity))

    def quorum(self, name: str, capacity: int) -> QuorumContract:
        return cast(QuorumContract, self._create("quorum", name, capacity=capacity))

    def quota(self, name: str, capacity: int, duration: str) -> QuotaContract:
        return cast(QuotaContract, self._create("quota", name, capacity=capacity, duration=duration))

    def railpass(self, name: str, capacity: int) -> RailpassContract:
        return cast(RailpassContract, self._create("railpass", name, capacity=capacity))

    def ratings(self, name: str) -> RatingsContract:
        return cast(RatingsContract, self._create("ratings", name))

    def rebate(self, name: str, amount: str, goal: str) -> RebateContract:
        return cast(RebateContract, self._create("rebate", name, amount=amount, goal=goal))

    def recall(self, name: str, capacity: int) -> RecallContract:
        return cast(RecallContract, self._create("recall", name, capacity=capacity))

    def receipt(self, name: str, capacity: int) -> ReceiptContract:
        return cast(ReceiptContract, self._create("receipt", name, capacity=capacity))

    def recording(self, name: str, beneficiary: str) -> RecordingContract:
        return cast(RecordingContract, self._create("recording", name, beneficiary=beneficiary))

    def recusal(self, name: str) -> RecusalContract:
        return cast(RecusalContract, self._create("recusal", name))

    def redemption(self, name: str) -> RedemptionContract:
        return cast(RedemptionContract, self._create("redemption", name))

    def referendum(self, name: str, capacity: int, duration: str) -> ReferendumContract:
        return cast(ReferendumContract, self._create("referendum", name, capacity=capacity, duration=duration))

    def reimbursement(self, name: str, beneficiary: str, amount: str) -> ReimbursementContract:
        return cast(ReimbursementContract, self._create("reimbursement", name, beneficiary=beneficiary, amount=amount))

    def rental(self, name: str, duration: str) -> RentalContract:
        return cast(RentalContract, self._create("rental", name, duration=duration))

    def reservation(self, name: str, capacity: int, duration: str) -> ReservationContract:
        return cast(ReservationContract, self._create("reservation", name, capacity=capacity, duration=duration))

    def reservevault(self, name: str, amount: str, duration: str) -> ReservevaultContract:
        return cast(ReservevaultContract, self._create("reservevault", name, amount=amount, duration=duration))

    def rewardpool(self, name: str, amount: str, duration: str) -> RewardpoolContract:
        return cast(RewardpoolContract, self._create("rewardpool", name, amount=amount, duration=duration))

    def roomplan(self, name: str, capacity: int) -> RoomplanContract:
        return cast(RoomplanContract, self._create("roomplan", name, capacity=capacity))

    def rota(self, name: str, capacity: int) -> RotaContract:
        return cast(RotaContract, self._create("rota", name, capacity=capacity))

    def roundup(self, name: str, amount: str, beneficiary: str) -> RoundupContract:
        return cast(RoundupContract, self._create("roundup", name, amount=amount, beneficiary=beneficiary))

    def routing(self, name: str, capacity: int) -> RoutingContract:
        return cast(RoutingContract, self._create("routing", name, capacity=capacity))

    def royalty(self, name: str, amount: str) -> RoyaltyContract:
        return cast(RoyaltyContract, self._create("royalty", name, amount=amount))

    def safelist(self, name: str, duration: str) -> SafelistContract:
        return cast(SafelistContract, self._create("safelist", name, duration=duration))

    def salary(self, name: str, beneficiary: str, amount: str, duration: str) -> SalaryContract:
        return cast(SalaryContract, self._create("salary", name, beneficiary=beneficiary, amount=amount, duration=duration))

    def savingsclub(self, name: str, beneficiary: str, amount: str, capacity: int, duration: str) -> SavingsclubContract:
        return cast(SavingsclubContract, self._create("savingsclub", name, beneficiary=beneficiary, amount=amount, capacity=capacity, duration=duration))

    def scholarship(self, name: str, capacity: int, duration: str) -> ScholarshipContract:
        return cast(ScholarshipContract, self._create("scholarship", name, capacity=capacity, duration=duration))

    def seasonpass(self, name: str, beneficiary: str, capacity: int) -> SeasonpassContract:
        return cast(SeasonpassContract, self._create("seasonpass", name, beneficiary=beneficiary, capacity=capacity))

    def seating(self, name: str, capacity: int) -> SeatingContract:
        return cast(SeatingContract, self._create("seating", name, capacity=capacity))

    def securedloan(self, name: str, beneficiary: str, quote: str, amount: str, goal: str, interest: int, duration: str) -> SecuredloanContract:
        return cast(SecuredloanContract, self._create("securedloan", name, beneficiary=beneficiary, quote=quote, amount=amount, goal=goal, interest=interest, duration=duration))

    def shifts(self, name: str, capacity: int) -> ShiftsContract:
        return cast(ShiftsContract, self._create("shifts", name, capacity=capacity))

    def shipment(self, name: str) -> ShipmentContract:
        return cast(ShipmentContract, self._create("shipment", name))

    def showcase(self, name: str, capacity: int) -> ShowcaseContract:
        return cast(ShowcaseContract, self._create("showcase", name, capacity=capacity))

    def sinkingfund(self, name: str, beneficiary: str) -> SinkingfundContract:
        return cast(SinkingfundContract, self._create("sinkingfund", name, beneficiary=beneficiary))

    def speakerqueue(self, name: str, capacity: int) -> SpeakerqueueContract:
        return cast(SpeakerqueueContract, self._create("speakerqueue", name, capacity=capacity))

    def sponsorship(self, name: str, seller: str, beneficiary: str, duration: str) -> SponsorshipContract:
        return cast(SponsorshipContract, self._create("sponsorship", name, seller=seller, beneficiary=beneficiary, duration=duration))

    def stagecue(self, name: str) -> StagecueContract:
        return cast(StagecueContract, self._create("stagecue", name))

    def stamina(self, name: str, capacity: int, duration: str) -> StaminaContract:
        return cast(StaminaContract, self._create("stamina", name, capacity=capacity, duration=duration))

    def stockroom(self, name: str, beneficiary: str) -> StockroomContract:
        return cast(StockroomContract, self._create("stockroom", name, beneficiary=beneficiary))

    def subscription(self, name: str, beneficiary: str, amount: str, duration: str) -> SubscriptionContract:
        return cast(SubscriptionContract, self._create("subscription", name, beneficiary=beneficiary, amount=amount, duration=duration))

    def sweep(self, name: str, beneficiary: str, amount: str) -> SweepContract:
        return cast(SweepContract, self._create("sweep", name, beneficiary=beneficiary, amount=amount))

    def syllabus(self, name: str, capacity: int) -> SyllabusContract:
        return cast(SyllabusContract, self._create("syllabus", name, capacity=capacity))

    def timebank(self, name: str, duration: str) -> TimebankContract:
        return cast(TimebankContract, self._create("timebank", name, duration=duration))

    def timedgate(self, name: str, duration: str) -> TimedgateContract:
        return cast(TimedgateContract, self._create("timedgate", name, duration=duration))

    def timesheet(self, name: str) -> TimesheetContract:
        return cast(TimesheetContract, self._create("timesheet", name))

    def tipping(self, name: str, amount: str) -> TippingContract:
        return cast(TippingContract, self._create("tipping", name, amount=amount))

    def vaultshares(self, name: str) -> VaultsharesContract:
        return cast(VaultsharesContract, self._create("vaultshares", name))

    def veto(self, name: str, beneficiary: str, duration: str) -> VetoContract:
        return cast(VetoContract, self._create("veto", name, beneficiary=beneficiary, duration=duration))

    def voucherbook(self, name: str) -> VoucherbookContract:
        return cast(VoucherbookContract, self._create("voucherbook", name))

    def waitlist(self, name: str) -> WaitlistContract:
        return cast(WaitlistContract, self._create("waitlist", name))

    def warranty(self, name: str, capacity: int, duration: str) -> WarrantyContract:
        return cast(WarrantyContract, self._create("warranty", name, capacity=capacity, duration=duration))

    def witness(self, name: str, beneficiary: str) -> WitnessContract:
        return cast(WitnessContract, self._create("witness", name, beneficiary=beneficiary))

    def workshop(self, name: str, capacity: int, duration: str) -> WorkshopContract:
        return cast(WorkshopContract, self._create("workshop", name, capacity=capacity, duration=duration))

    def wristband(self, name: str, beneficiary: str, capacity: int) -> WristbandContract:
        return cast(WristbandContract, self._create("wristband", name, beneficiary=beneficiary, capacity=capacity))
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

# BEGIN CDC instances
class AgendaContract(Instance):
    def title(self, slot: int) -> str:
        return self._action("title", slot)

    def accept(self, slot: int, title: str) -> None:
        return self._action("accept", slot, title)

    def publish(self) -> None:
        return self._action("publish")

    def speaker(self, slot: int) -> str:
        return self._action("speaker", slot)

    def schedule(self, slot: int, speaker: str, title: str) -> None:
        return self._action("schedule", slot, speaker, title)

    def confirmed(self, slot: int) -> bool:
        return self._action("confirmed", slot)

    def published(self) -> bool:
        return self._action("published")

class AirdropContract(Instance):
    def seal(self) -> None:
        return self._action("seal")

    def claim(self) -> int:
        return self._action("claim")

    def assign(self, to: str, units: int) -> None:
        return self._action("assign", to, units)

    def sealed(self) -> bool:
        return self._action("sealed")

    def claimed(self, to: str) -> bool:
        return self._action("claimed", to)

    def allocation(self, to: str) -> int:
        return self._action("allocation", to)

class AllowancewalletContract(Instance):
    def draw(self, amount: str | int) -> None:
        return self._action("draw", amount)

    def revoke(self) -> None:
        return self._action("revoke")

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

    def revoked(self) -> bool:
        return self._action("revoked")

    def withdraw(self, amount: str | int) -> None:
        return self._action("withdraw", amount)

    def remaining(self) -> str:
        return self._action("remaining")

class AtomictradeContract(Instance):
    def fund(self) -> None:
        return self._action("fund")

    def asset(self) -> str:
        return self._action("asset")

    def owner(self) -> str:
        return self._action("owner")

    def price(self) -> str:
        return self._action("price")

    def accept(self) -> None:
        return self._action("accept")

    def amount(self) -> str:
        return self._action("amount")

    def cancel(self) -> None:
        return self._action("cancel")

    def status(self) -> int:
        return self._action("status")

    def balance(self) -> str:
        return self._action("balance")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def quote_asset(self) -> str:
        return self._action("quote_asset")

    def counterparty(self) -> str:
        return self._action("counterparty")

    def quote_balance(self) -> str:
        return self._action("quote_balance")

class AttendanceContract(Instance):
    def mark(self, participant: str, event: int) -> None:
        return self._action("mark", participant, event)

    def credits(self, participant: str) -> int:
        return self._action("credits", participant)

    def attended(self, participant: str, event: int) -> bool:
        return self._action("attended", participant, event)

    def complete(self, participant: str) -> bool:
        return self._action("complete", participant)

class AuctionContract(Instance):
    def bid(self, amount: str | int) -> None:
        return self._action("bid", amount)

    def ends(self) -> datetime:
        return datetime.fromisoformat(self._action("ends").replace("Z", "+00:00"))

    def credit(self, user: str) -> str:
        return self._action("credit", user)

    def leader(self) -> str:
        return self._action("leader")

    def refund(self) -> None:
        return self._action("refund")

    def settle(self) -> None:
        return self._action("settle")

    def balance(self) -> str:
        return self._action("balance")

    def highest(self) -> str:
        return self._action("highest")

    def settled(self) -> bool:
        return self._action("settled")

class AuthorshipContract(Instance):
    def confirm(self, reference: str, proposer: str) -> None:
        return self._action("confirm", reference, proposer)

    def propose(self, colleague: str, reference: str) -> None:
        return self._action("propose", colleague, reference)

    def retract(self, reference: str) -> None:
        return self._action("retract", reference)

    def proposer(self, reference: str) -> str:
        return self._action("proposer", reference)

    def confirmed(self, reference: str) -> bool:
        return self._action("confirmed", reference)

    def collaborator(self, reference: str) -> str:
        return self._action("collaborator", reference)

class BatchcreditContract(Instance):
    def issue(self, to: str, units: int) -> int:
        return self._action("issue", to, units)

    def consume(self, id: int, units: int) -> None:
        return self._action("consume", id, units)

    def expires(self, id: int) -> datetime:
        return datetime.fromisoformat(self._action("expires", id).replace("Z", "+00:00"))

    def remaining(self, id: int) -> int:
        return self._action("remaining", id)

class BondContract(Instance):
    def ends(self) -> datetime:
        return datetime.fromisoformat(self._action("ends").replace("Z", "+00:00"))

    def post(self) -> None:
        return self._action("post")

    def award(self, amount: str | int) -> None:
        return self._action("award", amount)

    def closed(self) -> bool:
        return self._action("closed")

    def balance(self) -> str:
        return self._action("balance")

    def penalty(self) -> str:
        return self._action("penalty")

    def recover(self) -> None:
        return self._action("recover")

class BondingContract(Instance):
    def ask(self) -> str:
        return self._action("ask")

    def bid(self) -> str:
        return self._action("bid")

    def buy(self, maximum: str | int) -> None:
        return self._action("buy", maximum)

    def sell(self, minimum: str | int) -> None:
        return self._action("sell", minimum)

    def units(self, holder: str) -> int:
        return self._action("units", holder)

    def supply(self) -> int:
        return self._action("supply")

    def balance(self) -> str:
        return self._action("balance")

class BookkeepingContract(Instance):
    def post(self, reference: str, debit: int, credit: int, units: int) -> None:
        return self._action("post", reference, debit, credit, units)

    def debits(self, account: int) -> int:
        return self._action("debits", account)

    def posted(self, reference: str) -> bool:
        return self._action("posted", reference)

    def credits(self, account: int) -> int:
        return self._action("credits", account)

    def reverse(self, reference: str) -> None:
        return self._action("reverse", reference)

    def reversed(self, reference: str) -> bool:
        return self._action("reversed", reference)

class BookloanContract(Instance):
    def due(self, copy: int) -> datetime:
        return datetime.fromisoformat(self._action("due", copy).replace("Z", "+00:00"))

    def renew(self, copy: int) -> None:
        return self._action("renew", copy)

    def checkin(self, copy: int) -> None:
        return self._action("checkin", copy)

    def overdue(self, copy: int) -> bool:
        return self._action("overdue", copy)

    def borrowed(self, copy: int) -> bool:
        return self._action("borrowed", copy)

    def borrower(self, copy: int) -> str:
        return self._action("borrower", copy)

    def checkout(self, copy: int, reader: str) -> None:
        return self._action("checkout", copy, reader)

class BountyContract(Instance):
    def fund(self) -> None:
        return self._action("fund")

    def award(self, user: str) -> None:
        return self._action("award", user)

    def entry(self, user: str) -> str:
        return self._action("entry", user)

    def closed(self) -> bool:
        return self._action("closed")

    def submit(self, reference: str) -> None:
        return self._action("submit", reference)

    def winner(self) -> str:
        return self._action("winner")

    def balance(self) -> str:
        return self._action("balance")

    def reclaim(self) -> None:
        return self._action("reclaim")

    def deadline(self) -> datetime:
        return datetime.fromisoformat(self._action("deadline").replace("Z", "+00:00"))

class BundleContract(Instance):
    def define(self, part: int, quantity: int) -> None:
        return self._action("define", part, quantity)

    def packed(self) -> int:
        return self._action("packed")

    def unpack(self, quantity: int) -> None:
        return self._action("unpack", quantity)

    def restock(self, part: int, quantity: int) -> None:
        return self._action("restock", part, quantity)

    def assemble(self, quantity: int) -> None:
        return self._action("assemble", quantity)

    def required(self, part: int) -> int:
        return self._action("required", part)

    def remaining(self, part: int) -> int:
        return self._action("remaining", part)

class BuybackContract(Instance):
    def units(self, holder: str) -> int:
        return self._action("units", holder)

    def assign(self, holder: str, units: int) -> None:
        return self._action("assign", holder, units)

    def excess(self) -> None:
        return self._action("excess")

    def redeem(self, units: int) -> None:
        return self._action("redeem", units)

    def balance(self) -> str:
        return self._action("balance")

    def activate(self) -> None:
        return self._action("activate")

    def reserved(self) -> str:
        return self._action("reserved")

class CalibrationContract(Instance):
    def error(self, serial: str, attempt: int) -> int:
        return self._action("error", serial, attempt)

    def valid(self, serial: str) -> bool:
        return self._action("valid", serial)

    def expires(self, serial: str) -> datetime:
        return datetime.fromisoformat(self._action("expires", serial).replace("Z", "+00:00"))

    def attempts(self, serial: str) -> int:
        return self._action("attempts", serial)

    def calibrate(self, serial: str, expected: int, measured: int) -> bool:
        return self._action("calibrate", serial, expected, measured)

class CappedContract(Instance):
    def burn(self, units: int) -> None:
        return self._action("burn", units)

    def mint(self, to: str, units: int) -> None:
        return self._action("mint", to, units)

    def issued(self) -> int:
        return self._action("issued")

    def supply(self) -> int:
        return self._action("supply")

    def balance(self, holder: str) -> int:
        return self._action("balance", holder)

    def transfer(self, to: str, units: int) -> None:
        return self._action("transfer", to, units)

class ChangeorderContract(Instance):
    def units(self, reference: str) -> int:
        return self._action("units", reference)

    def decide(self, reference: str, approve: bool) -> None:
        return self._action("decide", reference, approve)

    def status(self, reference: str) -> int:
        return self._action("status", reference)

    def propose(self, reference: str, units: int) -> None:
        return self._action("propose", reference, units)

    def remaining(self) -> int:
        return self._action("remaining")

class CheckpointContract(Instance):
    def stamp(self, position: int, reference: str) -> None:
        return self._action("stamp", position, reference)

    def assign(self, position: int, signer: str) -> None:
        return self._action("assign", position, signer)

    def receipt(self, position: int) -> str:
        return self._action("receipt", position)

    def progress(self) -> int:
        return self._action("progress")

    def timestamp(self, position: int) -> datetime:
        return datetime.fromisoformat(self._action("timestamp", position).replace("Z", "+00:00"))

class CircleContract(Instance):
    def join(self, sponsor: str) -> None:
        return self._action("join", sponsor)

    def leave(self) -> None:
        return self._action("leave")

    def cancel(self, guest: str) -> None:
        return self._action("cancel", guest)

    def invite(self, guest: str) -> None:
        return self._action("invite", guest)

    def member(self, user: str) -> bool:
        return self._action("member", user)

    def members(self) -> int:
        return self._action("members")

    def sponsor(self, user: str) -> str:
        return self._action("sponsor", user)

    def dependents(self, user: str) -> int:
        return self._action("dependents", user)

    def generation(self, user: str) -> int:
        return self._action("generation", user)

class CircuitContract(Instance):
    def open(self) -> bool:
        return self._action("open")

    def trip(self) -> None:
        return self._action("trip")

    def reset(self) -> None:
        return self._action("reset")

    def resets(self) -> datetime:
        return datetime.fromisoformat(self._action("resets").replace("Z", "+00:00"))

class ClassroomContract(Instance):
    def drop(self) -> None:
        return self._action("drop")

    def close(self) -> None:
        return self._action("close")

    def enroll(self) -> None:
        return self._action("enroll")

    def invite(self, student: str) -> None:
        return self._action("invite", student)

    def invited(self, student: str) -> bool:
        return self._action("invited", student)

    def enrolled(self, student: str) -> bool:
        return self._action("enrolled", student)

    def remaining(self) -> int:
        return self._action("remaining")

class ClawbackContract(Instance):
    def claim(self) -> None:
        return self._action("claim")

    def grant(self, amount: str | int) -> None:
        return self._action("grant", amount)

    def waive(self) -> None:
        return self._action("waive")

    def revoke(self) -> None:
        return self._action("revoke")

    def balance(self) -> str:
        return self._action("balance")

    def release_at(self) -> datetime:
        return datetime.fromisoformat(self._action("release_at").replace("Z", "+00:00"))

class CliffvestingContract(Instance):
    def end(self) -> datetime:
        return datetime.fromisoformat(self._action("end").replace("Z", "+00:00"))

    def fund(self) -> None:
        return self._action("fund")

    def asset(self) -> str:
        return self._action("asset")

    def claim(self) -> str:
        return self._action("claim")

    def cliff(self) -> datetime:
        return datetime.fromisoformat(self._action("cliff").replace("Z", "+00:00"))

    def owner(self) -> str:
        return self._action("owner")

    def start(self) -> datetime:
        return datetime.fromisoformat(self._action("start").replace("Z", "+00:00"))

    def total(self) -> str:
        return self._action("total")

    def status(self) -> int:
        return self._action("status")

    def balance(self) -> str:
        return self._action("balance")

    def claimed(self) -> str:
        return self._action("claimed")

    def available(self) -> str:
        return self._action("available")

    def recipient(self) -> str:
        return self._action("recipient")

    def remaining(self) -> str:
        return self._action("remaining")

    def cliff_seconds(self) -> int:
        return self._action("cliff_seconds")

class ColdchainContract(Instance):
    def peak(self) -> int:
        return self._action("peak")

    def finish(self) -> None:
        return self._action("finish")

    def report(self, reading: int) -> None:
        return self._action("report", reading)

    def sealed(self) -> bool:
        return self._action("sealed")

    def samples(self) -> int:
        return self._action("samples")

    def breached(self) -> bool:
        return self._action("breached")

    def firstbreach(self) -> datetime:
        return datetime.fromisoformat(self._action("firstbreach").replace("Z", "+00:00"))

class CollectionContract(Instance):
    def burn(self, id: int) -> None:
        return self._action("burn", id)

    def mint(self, to: str, reference: str) -> int:
        return self._action("mint", to, reference)

    def burned(self, id: int) -> bool:
        return self._action("burned", id)

    def holder(self, id: int) -> str:
        return self._action("holder", id)

    def minted(self) -> int:
        return self._action("minted")

    def metadata(self, id: int) -> str:
        return self._action("metadata", id)

    def transfer(self, id: int, to: str) -> None:
        return self._action("transfer", id, to)

class ConsentContract(Instance):
    def permit(self, to: str, purpose: str) -> None:
        return self._action("permit", to, purpose)

    def revoke(self, to: str, purpose: str) -> None:
        return self._action("revoke", to, purpose)

    def allowed(self, subject: str, to: str, purpose: str) -> bool:
        return self._action("allowed", subject, to, purpose)

    def decline(self, subject: str, purpose: str) -> None:
        return self._action("decline", subject, purpose)

class CooldownContract(Instance):
    def send(self, amount: str | int, to: str) -> None:
        return self._action("send", amount, to)

    def ready(self) -> datetime:
        return datetime.fromisoformat(self._action("ready").replace("Z", "+00:00"))

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

class CouncilContract(Instance):
    def seats(self) -> int:
        return self._action("seats")

    def accept(self, seat: int) -> None:
        return self._action("accept", seat)

    def member(self, seat: int) -> str:
        return self._action("member", seat)

    def resign(self) -> None:
        return self._action("resign")

    def nominee(self, seat: int) -> str:
        return self._action("nominee", seat)

    def nominate(self, seat: int, user: str) -> None:
        return self._action("nominate", seat, user)

class DebateContract(Instance):
    def next(self) -> str:
        return self._action("next")

    def argue(self, reference: str) -> int:
        return self._action("argue", reference)

    def speaker(self, id: int) -> str:
        return self._action("speaker", id)

    def argument(self, id: int) -> str:
        return self._action("argument", id)

    def finished(self) -> bool:
        return self._action("finished")

class DelegationContract(Instance):
    def recall(self) -> None:
        return self._action("recall")

    def backing(self, user: str) -> int:
        return self._action("backing", user)

    def delegate(self, to: str) -> None:
        return self._action("delegate", to)

    def representative(self, user: str) -> str:
        return self._action("representative", user)

class DirectoryContract(Instance):
    def update(self, reference: str) -> int:
        return self._action("update", reference)

    def verify(self, user: str, revision: int) -> None:
        return self._action("verify", user, revision)

    def revision(self, user: str) -> int:
        return self._action("revision", user)

    def verified(self, user: str) -> bool:
        return self._action("verified", user)

    def reference(self, user: str) -> str:
        return self._action("reference", user)

class DonationboxContract(Instance):
    def total(self) -> str:
        return self._action("total")

    def donate(self, amount: str | int) -> None:
        return self._action("donate", amount)

    def donors(self) -> int:
        return self._action("donors")

    def balance(self) -> str:
        return self._action("balance")

    def donated(self, donor: str) -> str:
        return self._action("donated", donor)

class DuelContract(Instance):
    def take(self, count: int) -> None:
        return self._action("take", count)

    def turn(self) -> str:
        return self._action("turn")

    def winner(self) -> str:
        return self._action("winner")

    def remaining(self) -> int:
        return self._action("remaining")

class DutchsaleContract(Instance):
    def buy(self, maximum: str | int) -> str:
        return self._action("buy", maximum)

    def sold(self) -> bool:
        return self._action("sold")

    def buyer(self) -> str:
        return self._action("buyer")

    def price(self) -> str:
        return self._action("price")

    def balance(self) -> str:
        return self._action("balance")

class EarnestContract(Instance):
    def cancel(self) -> None:
        return self._action("cancel")

    def status(self) -> int:
        return self._action("status")

    def balance(self) -> str:
        return self._action("balance")

    def forfeit(self) -> None:
        return self._action("forfeit")

    def reserve(self) -> None:
        return self._action("reserve")

    def complete(self) -> None:
        return self._action("complete")

    def deadline(self) -> datetime:
        return datetime.fromisoformat(self._action("deadline").replace("Z", "+00:00"))

class EndorsementsContract(Instance):
    def endorse(self, target: str, skill: str) -> None:
        return self._action("endorse", target, skill)

    def retract(self, target: str, skill: str) -> None:
        return self._action("retract", target, skill)

    def support(self, target: str, skill: str) -> int:
        return self._action("support", target, skill)

    def endorsed(self, user: str, target: str, skill: str) -> bool:
        return self._action("endorsed", user, target, skill)

    def available(self, user: str) -> int:
        return self._action("available", user)

class EnvelopeContract(Instance):
    def spend(self, bucket: int, to: str, amount: str | int) -> None:
        return self._action("spend", bucket, to, amount)

    def balance(self) -> str:
        return self._action("balance")

    def allocate(self, bucket: int, amount: str | int) -> None:
        return self._action("allocate", bucket, amount)

    def allocated(self, bucket: int) -> str:
        return self._action("allocated", bucket)

    def move_funds(self, source: int, target: int, amount: str | int) -> None:
        return self._action("move_funds", source, target, amount)

class EquipmentContract(Instance):
    def offer(self, id: int, borrower: str) -> None:
        return self._action("offer", id, borrower)

    def accept(self, id: int) -> None:
        return self._action("accept", id)

    def cancel(self, id: int) -> None:
        return self._action("cancel", id)

    def status(self, id: int) -> int:
        return self._action("status", id)

    def inspect(self, id: int, retire: bool) -> None:
        return self._action("inspect", id, retire)

    def borrower(self, id: int) -> str:
        return self._action("borrower", id)

    def handback(self, id: int) -> None:
        return self._action("handback", id)

class ExamContract(Instance):
    def start(self) -> None:
        return self._action("start")

    def answer(self, student: str) -> str:
        return self._action("answer", student)

    def invite(self, student: str) -> None:
        return self._action("invite", student)

    def submit(self, reference: str) -> None:
        return self._action("submit", reference)

    def expires(self, student: str) -> datetime:
        return datetime.fromisoformat(self._action("expires", student).replace("Z", "+00:00"))

    def submitted(self, student: str) -> bool:
        return self._action("submitted", student)

class FeedContract(Instance):
    def fresh(self) -> bool:
        return self._action("fresh")

    def latest(self) -> int:
        return self._action("latest")

    def publish(self, sequence: int, value: int) -> None:
        return self._action("publish", sequence, value)

    def sequence(self) -> int:
        return self._action("sequence")

class FindingContract(Instance):
    def remedy(self, issue: str, evidence: str) -> int:
        return self._action("remedy", issue, evidence)

    def report(self, issue: str) -> None:
        return self._action("report", issue)

    def review(self, issue: str, revision: int, close: bool) -> None:
        return self._action("review", issue, revision, close)

    def status(self, issue: str) -> int:
        return self._action("status", issue)

    def evidence(self, issue: str, revision: int) -> str:
        return self._action("evidence", issue, revision)

    def revisions(self, issue: str) -> int:
        return self._action("revisions", issue)

    def outstanding(self) -> int:
        return self._action("outstanding")

class FollowsContract(Instance):
    def block(self, follower: str) -> None:
        return self._action("block", follower)

    def follow(self, target: str) -> None:
        return self._action("follow", target)

    def blocked(self, user: str, follower: str) -> bool:
        return self._action("blocked", user, follower)

    def unblock(self, follower: str) -> None:
        return self._action("unblock", follower)

    def unfollow(self, target: str) -> None:
        return self._action("unfollow", target)

    def followers(self, target: str) -> int:
        return self._action("followers", target)

    def following(self, user: str, target: str) -> bool:
        return self._action("following", user, target)

class ForumContract(Instance):
    def ask(self, reference: str) -> int:
        return self._action("ask", reference)

    def reply(self, id: int, reference: str) -> int:
        return self._action("reply", id, reference)

    def accept(self, id: int, index: int) -> None:
        return self._action("accept", id, index)

    def answer(self, id: int, index: int) -> str:
        return self._action("answer", id, index)

    def replies(self, id: int) -> int:
        return self._action("replies", id)

    def accepted(self, id: int) -> int:
        return self._action("accepted", id)

    def question(self, id: int) -> str:
        return self._action("question", id)

class ForwardingContract(Instance):
    def pay(self, order: int, expected: str, amount: str | int) -> None:
        return self._action("pay", order, expected, amount)

    def paid(self, payer: str, order: int) -> str:
        return self._action("paid", payer, order)

    def accept(self) -> None:
        return self._action("accept")

    def balance(self) -> str:
        return self._action("balance")

    def nominate(self, next: str) -> None:
        return self._action("nominate", next)

    def recipient(self) -> str:
        return self._action("recipient")

class FusionContract(Instance):
    def craft(self, tier: int) -> None:
        return self._action("craft", tier)

    def grant(self, player: str, quantity: int) -> None:
        return self._action("grant", player, quantity)

    def balance(self, player: str, tier: int) -> int:
        return self._action("balance", player, tier)

    def salvage(self, tier: int) -> None:
        return self._action("salvage", tier)

class GoalvaultContract(Instance):
    def balance(self) -> str:
        return self._action("balance")

    def collect(self) -> None:
        return self._action("collect")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

    def missing(self) -> str:
        return self._action("missing")

class GradebookContract(Instance):
    def grade(self, student: str, task: int, points: int) -> None:
        return self._action("grade", student, task, points)

    def score(self, student: str, task: int) -> int:
        return self._action("score", student, task)

    def graded(self, student: str) -> int:
        return self._action("graded", student)

    def average(self, student: str) -> int:
        return self._action("average", student)

class GroupbuyContract(Instance):
    def refund(self) -> None:
        return self._action("refund")

    def balance(self) -> str:
        return self._action("balance")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def reserve(self) -> None:
        return self._action("reserve")

    def complete(self) -> bool:
        return self._action("complete")

    def quantity(self) -> int:
        return self._action("quantity")

    def reserved(self, user: str) -> bool:
        return self._action("reserved", user)

class GroupentryContract(Instance):
    def free(self) -> int:
        return self._action("free")

    def admit(self, leader: str, places: int) -> None:
        return self._action("admit", leader, places)

    def issue(self, leader: str, places: int) -> None:
        return self._action("issue", leader, places)

    def release(self, leader: str, places: int) -> None:
        return self._action("release", leader, places)

    def admitted(self) -> int:
        return self._action("admitted")

    def remaining(self, leader: str) -> int:
        return self._action("remaining", leader)

class GuardianContract(Instance):
    def send(self, amount: str | int, to: str) -> None:
        return self._action("send", amount, to)

    def armed(self) -> bool:
        return self._action("armed")

    def rearm(self) -> None:
        return self._action("rearm")

    def freeze(self) -> None:
        return self._action("freeze")

    def frozen(self) -> bool:
        return self._action("frozen")

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

class GuestbookContract(Instance):
    def write(self, reference: str) -> None:
        return self._action("write", reference)

    def author(self, id: int) -> str:
        return self._action("author", id)

    def review(self, user: str, reference: str, accept: bool) -> None:
        return self._action("review", user, reference, accept)

    def entries(self) -> int:
        return self._action("entries")

    def pending(self, user: str) -> bool:
        return self._action("pending", user)

    def withdraw(self) -> None:
        return self._action("withdraw")

    def published(self, id: int) -> str:
        return self._action("published", id)

class HandoverContract(Instance):
    def accept(self) -> None:
        return self._action("accept")

    def cancel(self) -> None:
        return self._action("cancel")

    def nominate(self, to: str) -> None:
        return self._action("nominate", to)

    def nominated(self) -> str:
        return self._action("nominated")

    def controller(self) -> str:
        return self._action("controller")

class HeartbeatContract(Instance):
    def ping(self) -> None:
        return self._action("ping")

    def alive(self) -> bool:
        return self._action("alive")

    def report(self) -> None:
        return self._action("report")

    def outages(self) -> int:
        return self._action("outages")

class HelpdeskContract(Instance):
    def file(self, reference: str) -> int:
        return self._action("file", reference)

    def late(self, id: int) -> bool:
        return self._action("late", id)

    def answer(self, id: int, response: str) -> None:
        return self._action("answer", id, response)

    def ticket(self, id: int) -> str:
        return self._action("ticket", id)

    def response(self, id: int) -> str:
        return self._action("response", id)

    def deadline_at(self, id: int) -> datetime:
        return datetime.fromisoformat(self._action("deadline_at", id).replace("Z", "+00:00"))

class InheritanceContract(Instance):
    def send(self, amount: str | int, to: str) -> None:
        return self._action("send", amount, to)

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

    def inherit(self) -> None:
        return self._action("inherit")

    def deadline(self) -> datetime:
        return datetime.fromisoformat(self._action("deadline").replace("Z", "+00:00"))

    def heartbeat(self) -> None:
        return self._action("heartbeat")

class InspectionContract(Instance):
    def faults(self) -> int:
        return self._action("faults")

    def passed(self) -> bool:
        return self._action("passed")

    def tested(self, serial: str) -> bool:
        return self._action("tested", serial)

    def inspect(self, serial: str, good: bool) -> None:
        return self._action("inspect", serial, good)

    def outcome(self, serial: str) -> bool:
        return self._action("outcome", serial)

    def configure(self, tolerated: int) -> None:
        return self._action("configure", tolerated)

    def inspected(self) -> int:
        return self._action("inspected")

class InspectionpayContract(Instance):
    def fund(self) -> None:
        return self._action("fund")

    def closed(self) -> bool:
        return self._action("closed")

    def balance(self) -> str:
        return self._action("balance")

    def decline(self) -> None:
        return self._action("decline")

    def release(self) -> None:
        return self._action("release")

    def deadline(self) -> datetime:
        return datetime.fromisoformat(self._action("deadline").replace("Z", "+00:00"))

class InstallmentContract(Instance):
    def fund(self) -> None:
        return self._action("fund")

    def paid(self) -> str:
        return self._action("paid")

    def claim(self) -> str:
        return self._action("claim")

    def balance(self) -> str:
        return self._action("balance")

    def available(self) -> str:
        return self._action("available")

class JournalContract(Instance):
    def seal(self) -> None:
        return self._action("seal")

    def size(self) -> int:
        return self._action("size")

    def entry(self, id: int) -> str:
        return self._action("entry", id)

    def append(self, value: str) -> int:
        return self._action("append", value)

    def sealed(self) -> bool:
        return self._action("sealed")

class LeaderboardContract(Instance):
    def best(self, player: str) -> int:
        return self._action("best", player)

    def closes(self) -> datetime:
        return datetime.fromisoformat(self._action("closes").replace("Z", "+00:00"))

    def leader(self) -> str:
        return self._action("leader")

    def submit(self, player: str, points: int) -> None:
        return self._action("submit", player, points)

    def highscore(self) -> int:
        return self._action("highscore")

class LeaseContract(Instance):
    def active(self) -> bool:
        return self._action("active")

    def ticket(self) -> int:
        return self._action("ticket")

    def acquire(self) -> int:
        return self._action("acquire")

    def release(self, ticket: int) -> None:
        return self._action("release", ticket)

class LeavebankContract(Instance):
    def cancel(self) -> None:
        return self._action("cancel")

    def credit(self, worker: str, days: int) -> None:
        return self._action("credit", worker, days)

    def decide(self, worker: str, approve: bool) -> None:
        return self._action("decide", worker, approve)

    def pending(self, worker: str) -> int:
        return self._action("pending", worker)

    def request(self, days: int) -> None:
        return self._action("request", days)

    def available(self, worker: str) -> int:
        return self._action("available", worker)

class LegalholdContract(Instance):
    def held(self, document: str, case_id: str) -> bool:
        return self._action("held", document, case_id)

    def hold(self, document: str, case_id: str) -> None:
        return self._action("hold", document, case_id)

    def holds(self, document: str) -> int:
        return self._action("holds", document)

    def retire(self, document: str) -> None:
        return self._action("retire", document)

    def release(self, document: str, case_id: str) -> None:
        return self._action("release", document, case_id)

    def retired(self, document: str) -> bool:
        return self._action("retired", document)

    def register(self, document: str) -> None:
        return self._action("register", document)

class LimitbookContract(Instance):
    def fill(self, seller: str, quantity: int, price: str | int) -> None:
        return self._action("fill", seller, quantity, price)

    def issue(self, to: str, units: int) -> None:
        return self._action("issue", to, units)

    def price(self, seller: str) -> str:
        return self._action("price", seller)

    def units(self, holder: str) -> int:
        return self._action("units", holder)

    def cancel(self) -> None:
        return self._action("cancel")

    def listed(self, seller: str) -> int:
        return self._action("listed", seller)

    def list_units(self, units: int, price: str | int) -> None:
        return self._action("list_units", units, price)

class LiquiditypoolContract(Instance):
    def fee(self) -> int:
        return self._action("fee")

    def swap(self, base_in: bool, amount: str | int, min_output: str | int) -> str:
        return self._action("swap", base_in, amount, min_output)

    def asset(self) -> str:
        return self._action("asset")

    def supply(self) -> str:
        return self._action("supply")

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, max_base: str | int, max_quote: str | int, min_shares: str | int) -> str:
        return self._action("deposit", max_base, max_quote, min_shares)

    def reserve(self) -> str:
        return self._action("reserve")

    def withdraw(self, shares: str | int, min_base: str | int, min_quote: str | int) -> str:
        return self._action("withdraw", shares, min_base, min_quote)

    def quote_asset(self) -> str:
        return self._action("quote_asset")

    def quote_reserve(self) -> str:
        return self._action("quote_reserve")

class LoyaltyContract(Instance):
    def stamp(self, to: str, order: str) -> None:
        return self._action("stamp", to, order)

    def redeem(self) -> int:
        return self._action("redeem")

    def stamps(self, customer: str) -> int:
        return self._action("stamps", customer)

    def rewards(self, customer: str) -> int:
        return self._action("rewards", customer)

class MaintenanceContract(Instance):
    def hours(self) -> int:
        return self._action("hours")

    def record(self, id: int) -> str:
        return self._action("record", id)

    def operate(self, hours: int) -> None:
        return self._action("operate", hours)

    def service(self, meter: int, reference: str) -> int:
        return self._action("service", meter, reference)

    def services(self) -> int:
        return self._action("services")

    def intervalleft(self) -> int:
        return self._action("intervalleft")

class MandateContract(Instance):
    def scope(self) -> str:
        return self._action("scope")

    def record(self, scope: str, reference: str) -> None:
        return self._action("record", scope, reference)

    def revoke(self) -> None:
        return self._action("revoke")

    def revoked(self) -> bool:
        return self._action("revoked")

    def recorded(self, reference: str) -> bool:
        return self._action("recorded", reference)

    def authorize(self, scope: str) -> None:
        return self._action("authorize", scope)

    def remaining(self) -> int:
        return self._action("remaining")

class ManifestContract(Instance):
    def load(self, reference: str) -> None:
        return self._action("load", reference)

    def seal(self) -> None:
        return self._action("seal")

    def loaded(self) -> int:
        return self._action("loaded")

    def sealed(self) -> bool:
        return self._action("sealed")

    def status(self, reference: str) -> int:
        return self._action("status", reference)

    def unload(self, reference: str) -> None:
        return self._action("unload", reference)

    def complete(self) -> bool:
        return self._action("complete")

    def unloaded(self) -> int:
        return self._action("unloaded")

class MatchedContract(Instance):
    def donate(self, amount: str | int) -> None:
        return self._action("donate", amount)

    def balance(self) -> str:
        return self._action("balance")

    def matched(self) -> str:
        return self._action("matched")

    def reclaim(self) -> None:
        return self._action("reclaim")

    def sponsor(self, amount: str | int) -> None:
        return self._action("sponsor", amount)

    def deadline(self) -> datetime:
        return datetime.fromisoformat(self._action("deadline").replace("Z", "+00:00"))

class MediationContract(Instance):
    def fund(self) -> None:
        return self._action("fund")

    def closed(self) -> bool:
        return self._action("closed")

    def settle(self, release: bool) -> None:
        return self._action("settle", release)

    def balance(self) -> str:
        return self._action("balance")

    def deadline(self) -> datetime:
        return datetime.fromisoformat(self._action("deadline").replace("Z", "+00:00"))

    def disputed(self) -> bool:
        return self._action("disputed")

    def escalate(self) -> None:
        return self._action("escalate")

class MentorshipContract(Instance):
    def accept(self, student: str) -> None:
        return self._action("accept", student)

    def mentor(self, student: str) -> str:
        return self._action("mentor", student)

    def dismiss(self, student: str) -> None:
        return self._action("dismiss", student)

    def request(self, mentor: str) -> None:
        return self._action("request", mentor)

    def withdraw(self) -> None:
        return self._action("withdraw")

    def available(self, user: str) -> int:
        return self._action("available", user)

    def active_match(self, student: str) -> bool:
        return self._action("active_match", student)

class MeteredContract(Instance):
    def buy(self, quantity: int) -> None:
        return self._action("buy", quantity)

    def charge(self, reading: int) -> None:
        return self._action("charge", reading)

    def refund(self) -> None:
        return self._action("refund")

    def balance(self) -> str:
        return self._action("balance")

    def consumed(self) -> int:
        return self._action("consumed")

    def authorized(self) -> int:
        return self._action("authorized")

class MileageContract(Instance):
    def offer(self, meter: int) -> None:
        return self._action("offer", meter)

    def accept(self, meter: int) -> None:
        return self._action("accept", meter)

    def excess(self) -> int:
        return self._action("excess")

    def report(self, meter: int) -> None:
        return self._action("report", meter)

    def closing(self) -> int:
        return self._action("closing")

    def confirm(self, meter: int) -> None:
        return self._action("confirm", meter)

    def opening(self) -> int:
        return self._action("opening")

    def distance(self) -> int:
        return self._action("distance")

    def finalized(self) -> bool:
        return self._action("finalized")

class MilestonesContract(Instance):
    def fund(self) -> None:
        return self._action("fund")

    def closed(self) -> bool:
        return self._action("closed")

    def refund(self) -> None:
        return self._action("refund")

    def review(self, step: int, accept: bool) -> None:
        return self._action("review", step, accept)

    def submit(self, step: int) -> None:
        return self._action("submit", step)

    def balance(self) -> str:
        return self._action("balance")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def pending(self) -> bool:
        return self._action("pending")

    def approved(self) -> int:
        return self._action("approved")

class ModerationContract(Instance):
    def flag(self, reference: str) -> None:
        return self._action("flag", reference)

    def rule(self, reference: str, hide: bool) -> None:
        return self._action("rule", reference, hide)

    def hidden(self, reference: str) -> bool:
        return self._action("hidden", reference)

    def decided(self, reference: str) -> bool:
        return self._action("decided", reference)

    def reports(self, reference: str) -> int:
        return self._action("reports", reference)

class MotionContract(Instance):
    def decide(self, id: int, adopt: bool) -> None:
        return self._action("decide", id, adopt)

    def status(self, id: int) -> int:
        return self._action("status", id)

    def propose(self, reference: str) -> int:
        return self._action("propose", reference)

    def sponsor(self, id: int) -> str:
        return self._action("sponsor", id)

    def support(self, id: int) -> None:
        return self._action("support", id)

    def reference(self, id: int) -> str:
        return self._action("reference", id)

class NettingContract(Instance):
    def due(self, user: str) -> str:
        return self._action("due", user)

    def post(self, amount: str | int) -> None:
        return self._action("post", amount)

    def commit(self, amount: str | int) -> None:
        return self._action("commit", amount)

    def settle(self) -> str:
        return self._action("settle")

    def balance(self) -> str:
        return self._action("balance")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def committed(self, user: str) -> str:
        return self._action("committed", user)

    def withdrawn(self, user: str) -> bool:
        return self._action("withdrawn", user)

    def collateral(self, user: str) -> str:
        return self._action("collateral", user)

class NewsroomContract(Instance):
    def correct(self, id: int, previous: int, reference: str) -> int:
        return self._action("correct", id, previous, reference)

    def edition(self, id: int, revision: int) -> str:
        return self._action("edition", id, revision)

    def publish(self, reference: str) -> int:
        return self._action("publish", reference)

    def retract(self, id: int) -> None:
        return self._action("retract", id)

    def revision(self, id: int) -> int:
        return self._action("revision", id)

    def retracted(self, id: int) -> bool:
        return self._action("retracted", id)

class OfficehoursContract(Instance):
    def book(self, slot: int) -> None:
        return self._action("book", slot)

    def cancel(self) -> None:
        return self._action("cancel")

    def closes(self) -> datetime:
        return datetime.fromisoformat(self._action("closes").replace("Z", "+00:00"))

    def attended(self, student: str) -> bool:
        return self._action("attended", student)

    def complete(self, slot: int) -> None:
        return self._action("complete", slot)

    def reserved(self, slot: int) -> bool:
        return self._action("reserved", slot)

    def appointment(self, student: str) -> int:
        return self._action("appointment", student)

class PayrollContract(Instance):
    def owed(self, employee: str) -> str:
        return self._action("owed", employee)

    def slip(self, employee: str, cycle: int) -> str:
        return self._action("slip", employee, cycle)

    def credit(self, employee: str, cycle: int, amount: str | int) -> None:
        return self._action("credit", employee, cycle, amount)

    def balance(self) -> str:
        return self._action("balance")

    def collect(self) -> str:
        return self._action("collect")

class PetitionContract(Instance):
    def sign(self) -> None:
        return self._action("sign")

    def signed(self, user: str) -> bool:
        return self._action("signed", user)

    def unsign(self) -> None:
        return self._action("unsign")

    def publish(self, reference: str) -> None:
        return self._action("publish", reference)

    def reached(self) -> bool:
        return self._action("reached")

    def reference(self) -> str:
        return self._action("reference")

    def signatures(self) -> int:
        return self._action("signatures")

class PlusoneContract(Instance):
    def solo(self, user: str) -> None:
        return self._action("solo", user)

    def admit(self, user: str, guest: str) -> None:
        return self._action("admit", user, guest)

    def clear(self) -> None:
        return self._action("clear")

    def invite(self, user: str) -> None:
        return self._action("invite", user)

    def invited(self, user: str) -> bool:
        return self._action("invited", user)

    def admitted(self, user: str) -> bool:
        return self._action("admitted", user)

    def nominate(self, guest: str) -> None:
        return self._action("nominate", guest)

    def companion(self, user: str) -> str:
        return self._action("companion", user)

class PreorderContract(Instance):
    def open(self) -> None:
        return self._action("open")

    def cancel(self) -> None:
        return self._action("cancel")

    def orders(self) -> int:
        return self._action("orders")

    def balance(self) -> str:
        return self._action("balance")

    def confirm(self) -> None:
        return self._action("confirm")

    def reserve(self) -> None:
        return self._action("reserve")

    def confirmed(self) -> bool:
        return self._action("confirmed")

class PrerequisiteContract(Instance):
    def course(self, prerequisite: int) -> int:
        return self._action("course", prerequisite)

    def complete(self, student: str, id: int) -> None:
        return self._action("complete", student, id)

    def eligible(self, student: str, id: int) -> bool:
        return self._action("eligible", student, id)

    def required(self, id: int) -> int:
        return self._action("required", id)

    def completed(self, student: str, id: int) -> bool:
        return self._action("completed", student, id)

class ProcurementContract(Instance):
    def price(self) -> int:
        return self._action("price")

    def quote(self, price: int) -> None:
        return self._action("quote", price)

    def closes(self) -> datetime:
        return datetime.fromisoformat(self._action("closes").replace("Z", "+00:00"))

    def awarded(self) -> bool:
        return self._action("awarded")

    def supplier(self) -> str:
        return self._action("supplier")

class ProductionContract(Instance):
    def waste(self) -> int:
        return self._action("waste")

    def report(self, units: int, usable: int) -> None:
        return self._action("report", units, usable)

    def review(self, units: int, usable: int, accept: bool) -> None:
        return self._action("review", units, usable, accept)

    def pending(self) -> int:
        return self._action("pending")

    def approved(self) -> int:
        return self._action("approved")

    def proposed(self) -> int:
        return self._action("proposed")

    def unprocessed(self) -> int:
        return self._action("unprocessed")

class QuestContract(Instance):
    def claim(self) -> None:
        return self._action("claim")

    def attest(self, player: str, objective: int) -> None:
        return self._action("attest", player, objective)

    def claimed(self, player: str) -> bool:
        return self._action("claimed", player)

    def progress(self, player: str) -> int:
        return self._action("progress", player)

    def completed(self, player: str, objective: int) -> bool:
        return self._action("completed", player, objective)

class QuorumContract(Instance):
    def met(self) -> bool:
        return self._action("met")

    def close(self) -> None:
        return self._action("close")

    def enter(self) -> None:
        return self._action("enter")

    def leave(self) -> None:
        return self._action("leave")

    def start(self) -> int:
        return self._action("start")

    def present(self, user: str) -> bool:
        return self._action("present", user)

    def session(self) -> int:
        return self._action("session")

    def count_here(self) -> int:
        return self._action("count_here")

class QuotaContract(Instance):
    def left(self, user: str) -> int:
        return self._action("left", user)

    def charge(self, user: str, units: int) -> None:
        return self._action("charge", user, units)

class RailpassContract(Instance):
    def book(self, start: int, end: int) -> None:
        return self._action("book", start, end)

    def close(self) -> None:
        return self._action("close")

    def seats(self, segment: int) -> int:
        return self._action("seats", segment)

    def booked(self, rider: str) -> bool:
        return self._action("booked", rider)

    def cancel(self) -> None:
        return self._action("cancel")

    def closed(self) -> bool:
        return self._action("closed")

class RatingsContract(Instance):
    def rate(self, item: str, stars: int) -> None:
        return self._action("rate", item, stars)

    def score(self, user: str, item: str) -> int:
        return self._action("score", user, item)

    def permit(self, user: str, item: str) -> None:
        return self._action("permit", user, item)

    def average(self, item: str) -> int:
        return self._action("average", item)

    def reviews(self, item: str) -> int:
        return self._action("reviews", item)

class RebateContract(Instance):
    def pay(self, amount: str | int) -> str:
        return self._action("pay", amount)

    def spent(self, user: str) -> str:
        return self._action("spent", user)

    def balance(self) -> str:
        return self._action("balance")

    def rewarded(self, user: str) -> bool:
        return self._action("rewarded", user)

class RecallContract(Instance):
    def reason(self) -> str:
        return self._action("reason")

    def dismiss(self, user: str) -> None:
        return self._action("dismiss", user)

    def inspect(self, user: str, quantity: int) -> None:
        return self._action("inspect", user, quantity)

    def announce(self, reason: str) -> None:
        return self._action("announce", reason)

    def recalled(self) -> bool:
        return self._action("recalled")

    def reserved(self) -> int:
        return self._action("reserved")

    def returned(self, user: str) -> int:
        return self._action("returned", user)

    def remaining(self) -> int:
        return self._action("remaining")

    def acknowledge(self, quantity: int) -> None:
        return self._action("acknowledge", quantity)

class ReceiptContract(Instance):
    def issue(self, holder: str, units: int) -> None:
        return self._action("issue", holder, units)

    def cancel(self, ticket: int) -> None:
        return self._action("cancel", ticket)

    def ticket(self, holder: str) -> int:
        return self._action("ticket", holder)

    def balance(self, holder: str) -> int:
        return self._action("balance", holder)

    def confirm(self, holder: str, ticket: int, units: int) -> None:
        return self._action("confirm", holder, ticket, units)

    def pending(self, holder: str) -> int:
        return self._action("pending", holder)

    def request(self, units: int) -> int:
        return self._action("request", units)

    def released(self) -> int:
        return self._action("released")

    def transfer(self, to: str, units: int) -> None:
        return self._action("transfer", to, units)

    def unissued(self) -> int:
        return self._action("unissued")

class RecordingContract(Instance):
    def approve(self, version: int, reference: str) -> None:
        return self._action("approve", version, reference)

    def propose(self, reference: str) -> int:
        return self._action("propose", reference)

    def publish(self, version: int) -> None:
        return self._action("publish", version)

    def version(self) -> int:
        return self._action("version")

    def approved(self) -> bool:
        return self._action("approved")

    def released(self) -> bool:
        return self._action("released")

    def withdraw(self, version: int, speaker: bool) -> None:
        return self._action("withdraw", version, speaker)

    def reference(self) -> str:
        return self._action("reference")

class RecusalContract(Instance):
    def assign(self, matter: str, reviewer: str) -> None:
        return self._action("assign", matter, reviewer)

    def recuse(self, matter: str) -> None:
        return self._action("recuse", matter)

    def status(self, matter: str, reviewer: str) -> int:
        return self._action("status", matter, reviewer)

    def submit(self, matter: str, opinion: str) -> None:
        return self._action("submit", matter, opinion)

    def opinion(self, matter: str, reviewer: str) -> str:
        return self._action("opinion", matter, reviewer)

    def received(self, matter: str) -> int:
        return self._action("received", matter)

class RedemptionContract(Instance):
    def void(self, serial: str) -> None:
        return self._action("void", serial)

    def issue(self, serial: str, to: str) -> None:
        return self._action("issue", serial, to)

    def redeem(self, serial: str) -> None:
        return self._action("redeem", serial)

    def status(self, serial: str) -> int:
        return self._action("status", serial)

class ReferendumContract(Instance):
    def no(self) -> int:
        return self._action("no")

    def yes(self) -> int:
        return self._action("yes")

    def vote(self, support: bool) -> None:
        return self._action("vote", support)

    def closes(self) -> datetime:
        return datetime.fromisoformat(self._action("closes").replace("Z", "+00:00"))

    def enroll(self, user: str) -> None:
        return self._action("enroll", user)

    def passed(self) -> bool:
        return self._action("passed")

    def eligible(self, user: str) -> bool:
        return self._action("eligible", user)

class ReimbursementContract(Instance):
    def cost(self, receipt: int) -> str:
        return self._action("cost", receipt)

    def file(self, receipt: int, amount: str | int) -> None:
        return self._action("file", receipt, amount)

    def reject(self, receipt: int) -> None:
        return self._action("reject", receipt)

    def status(self, receipt: int) -> int:
        return self._action("status", receipt)

    def approve(self, receipt: int) -> None:
        return self._action("approve", receipt)

    def balance(self) -> str:
        return self._action("balance")

class RentalContract(Instance):
    def lend(self, to: str) -> None:
        return self._action("lend", to)

    def user(self) -> str:
        return self._action("user")

    def title(self) -> str:
        return self._action("title")

    def active(self) -> bool:
        return self._action("active")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def transfer(self, to: str) -> None:
        return self._action("transfer", to)

    def surrender(self) -> None:
        return self._action("surrender")

class ReservationContract(Instance):
    def hold(self, slot: int) -> None:
        return self._action("hold", slot)

    def cancel(self, slot: int) -> None:
        return self._action("cancel", slot)

    def holder(self, slot: int) -> str:
        return self._action("holder", slot)

    def confirm(self, slot: int, user: str) -> None:
        return self._action("confirm", slot, user)

    def expires(self, slot: int) -> datetime:
        return datetime.fromisoformat(self._action("expires", slot).replace("Z", "+00:00"))

    def available(self, slot: int) -> bool:
        return self._action("available", slot)

    def confirmed(self, slot: int) -> bool:
        return self._action("confirmed", slot)

class ReservevaultContract(Instance):
    def send(self, amount: str | int, to: str) -> None:
        return self._action("send", amount, to)

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

    def maturity(self) -> datetime:
        return datetime.fromisoformat(self._action("maturity").replace("Z", "+00:00"))

    def available(self) -> str:
        return self._action("available")

class RewardpoolContract(Instance):
    def claim(self) -> None:
        return self._action("claim")

    def enroll(self, user: str) -> None:
        return self._action("enroll", user)

    def balance(self) -> str:
        return self._action("balance")

    def claimed(self, user: str) -> bool:
        return self._action("claimed", user)

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def reclaim(self) -> None:
        return self._action("reclaim")

    def eligible(self, user: str) -> bool:
        return self._action("eligible", user)

class RoomplanContract(Instance):
    def book(self, room: int, slot: int, user: str) -> None:
        return self._action("book", room, slot, user)

    def room(self, user: str, slot: int) -> int:
        return self._action("room", user, slot)

    def cancel(self, room: int, slot: int) -> None:
        return self._action("cancel", room, slot)

    def occupied(self, room: int, slot: int) -> bool:
        return self._action("occupied", room, slot)

    def relocate(self, room: int, slot: int, destination: int) -> None:
        return self._action("relocate", room, slot, destination)

    def presenter(self, room: int, slot: int) -> str:
        return self._action("presenter", room, slot)

class RotaContract(Instance):
    def turn(self) -> int:
        return self._action("turn")

    def assign(self, user: str) -> None:
        return self._action("assign", user)

    def finish(self) -> None:
        return self._action("finish")

    def current(self) -> str:
        return self._action("current")

    def completed(self, user: str) -> int:
        return self._action("completed", user)

class RoundupContract(Instance):
    def pay(self, amount: str | int, maximum: str | int) -> None:
        return self._action("pay", amount, maximum)

    def saved(self, buyer: str) -> str:
        return self._action("saved", buyer)

    def spent(self, buyer: str) -> str:
        return self._action("spent", buyer)

class RoutingContract(Instance):
    def add(self, to: str) -> None:
        return self._action("add", to)

    def assign(self, job: str) -> str:
        return self._action("assign", job)

    def cursor(self) -> int:
        return self._action("cursor")

    def destination(self, job: str) -> str:
        return self._action("destination", job)

class RoyaltyContract(Instance):
    def buy(self, seller: str, amount: str | int) -> None:
        return self._action("buy", seller, amount)

    def list(self, amount: str | int) -> None:
        return self._action("list", amount)

    def price(self) -> str:
        return self._action("price")

    def sales(self) -> int:
        return self._action("sales")

    def cancel(self) -> None:
        return self._action("cancel")

    def holder(self) -> str:
        return self._action("holder")

    def balance(self) -> str:
        return self._action("balance")

class SafelistContract(Instance):
    def send(self, amount: str | int, to: str) -> None:
        return self._action("send", amount, to)

    def allow(self, to: str) -> None:
        return self._action("allow", to)

    def remove(self, to: str) -> None:
        return self._action("remove", to)

    def allowed(self, to: str) -> bool:
        return self._action("allowed", to)

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

class SalaryContract(Instance):
    def paid(self) -> str:
        return self._action("paid")

    def stop(self) -> None:
        return self._action("stop")

    def claim(self) -> str:
        return self._action("claim")

    def start(self) -> None:
        return self._action("start")

    def earned(self) -> str:
        return self._action("earned")

    def balance(self) -> str:
        return self._action("balance")

    def stopped(self) -> bool:
        return self._action("stopped")

    def available(self) -> str:
        return self._action("available")

class SavingsclubContract(Instance):
    def join(self) -> None:
        return self._action("join")

    def invite(self, user: str) -> None:
        return self._action("invite", user)

    def refund(self) -> None:
        return self._action("refund")

    def approve(self) -> None:
        return self._action("approve")

    def balance(self) -> str:
        return self._action("balance")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def members(self) -> int:
        return self._action("members")

    def released(self) -> bool:
        return self._action("released")

    def approvals(self) -> int:
        return self._action("approvals")

class ScholarshipContract(Instance):
    def apply(self, reference: str) -> None:
        return self._action("apply", reference)

    def offer(self, student: str) -> None:
        return self._action("offer", student)

    def closes(self) -> datetime:
        return datetime.fromisoformat(self._action("closes").replace("Z", "+00:00"))

    def status(self, student: str) -> int:
        return self._action("status", student)

    def respond(self, accept: bool) -> None:
        return self._action("respond", accept)

    def reference(self, student: str) -> str:
        return self._action("reference", student)

    def remaining(self) -> int:
        return self._action("remaining")

class SeasonpassContract(Instance):
    def scan(self, id: int, user: str, fixture: int) -> None:
        return self._action("scan", id, user, fixture)

    def used(self, id: int, fixture: int) -> bool:
        return self._action("used", id, fixture)

    def issue(self, user: str) -> int:
        return self._action("issue", user)

    def holder(self, id: int) -> str:
        return self._action("holder", id)

    def entered(self, id: int, fixture: int) -> str:
        return self._action("entered", id, fixture)

    def transfer(self, id: int, to: str) -> None:
        return self._action("transfer", id, to)

class SeatingContract(Instance):
    def seat(self, user: str) -> int:
        return self._action("seat", user)

    def offer(self, to: str) -> None:
        return self._action("offer", to)

    def accept(self, from_: str, wanted: int) -> None:
        return self._action("accept", from_, wanted)

    def assign(self, user: str, seat: int) -> None:
        return self._action("assign", user, seat)

    def cancel(self) -> None:
        return self._action("cancel")

    def freeze(self) -> None:
        return self._action("freeze")

    def frozen(self) -> bool:
        return self._action("frozen")

    def holder(self, seat: int) -> str:
        return self._action("holder", seat)

class SecuredloanContract(Instance):
    def due(self) -> datetime:
        return datetime.fromisoformat(self._action("due").replace("Z", "+00:00"))

    def fund(self) -> None:
        return self._action("fund")

    def asset(self) -> str:
        return self._action("asset")

    def owner(self) -> str:
        return self._action("owner")

    def repay(self) -> None:
        return self._action("repay")

    def seize(self) -> None:
        return self._action("seize")

    def borrow(self) -> None:
        return self._action("borrow")

    def cancel(self) -> None:
        return self._action("cancel")

    def status(self) -> int:
        return self._action("status")

    def balance(self) -> str:
        return self._action("balance")

    def collect(self) -> None:
        return self._action("collect")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def borrower(self) -> str:
        return self._action("borrower")

    def collected(self) -> bool:
        return self._action("collected")

    def principal(self) -> str:
        return self._action("principal")

    def repayment(self) -> str:
        return self._action("repayment")

    def collateral(self) -> str:
        return self._action("collateral")

    def collectable(self) -> str:
        return self._action("collectable")

    def interest_bps(self) -> int:
        return self._action("interest_bps")

    def collateral_asset(self) -> str:
        return self._action("collateral_asset")

    def collateral_balance(self) -> str:
        return self._action("collateral_balance")

class ShiftsContract(Instance):
    def lock(self, shift: str) -> None:
        return self._action("lock", shift)

    def post(self, shift: str) -> None:
        return self._action("post", shift)

    def leave(self, shift: str) -> None:
        return self._action("leave", shift)

    def booked(self, shift: str, worker: str) -> bool:
        return self._action("booked", shift, worker)

    def filled(self, shift: str) -> int:
        return self._action("filled", shift)

    def join_shift(self, shift: str) -> None:
        return self._action("join_shift", shift)

class ShipmentContract(Instance):
    def cancel(self, id: int) -> None:
        return self._action("cancel", id)

    def pickup(self, id: int) -> None:
        return self._action("pickup", id)

    def status(self, id: int) -> int:
        return self._action("status", id)

    def carrier(self, id: int) -> str:
        return self._action("carrier", id)

    def receive(self, id: int) -> None:
        return self._action("receive", id)

    def dispatch(self, carrier: str, recipient: str) -> int:
        return self._action("dispatch", carrier, recipient)

    def recipient(self, id: int) -> str:
        return self._action("recipient", id)

class ShowcaseContract(Instance):
    def hide(self, artist: str) -> None:
        return self._action("hide", artist)

    def submit(self, reference: str) -> None:
        return self._action("submit", reference)

    def publish(self, artist: str, reference: str) -> None:
        return self._action("publish", artist, reference)

    def exhibits(self) -> int:
        return self._action("exhibits")

    def featured(self, artist: str) -> bool:
        return self._action("featured", artist)

    def withdraw(self) -> None:
        return self._action("withdraw")

    def reference(self, artist: str) -> str:
        return self._action("reference", artist)

class SinkingfundContract(Instance):
    def cancel(self, project: str) -> None:
        return self._action("cancel", project)

    def approve(self, project: str) -> None:
        return self._action("approve", project)

    def balance(self) -> str:
        return self._action("balance")

    def collect(self, project: str) -> None:
        return self._action("collect", project)

    def earmark(self, project: str, amount: str | int) -> None:
        return self._action("earmark", project, amount)

    def approved(self, project: str) -> bool:
        return self._action("approved", project)

    def allocated(self, project: str) -> str:
        return self._action("allocated", project)

class SpeakerqueueContract(Instance):
    def ask(self, question: str) -> int:
        return self._action("ask", question)

    def votes(self, id: int) -> int:
        return self._action("votes", id)

    def finish(self, id: int) -> None:
        return self._action("finish", id)

    def select(self, id: int) -> None:
        return self._action("select", id)

    def current(self) -> int:
        return self._action("current")

    def endorse(self, id: int) -> None:
        return self._action("endorse", id)

    def speaker(self, id: int) -> str:
        return self._action("speaker", id)

    def answered(self, id: int) -> bool:
        return self._action("answered", id)

    def question(self, id: int) -> str:
        return self._action("question", id)

class SponsorshipContract(Instance):
    def fund(self, amount: str | int) -> None:
        return self._action("fund", amount)

    def balance(self) -> str:
        return self._action("balance")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def payment(self, order: int) -> str:
        return self._action("payment", order)

    def recover(self) -> None:
        return self._action("recover")

    def authorize(self, order: int, amount: str | int) -> None:
        return self._action("authorize", order, amount)

class StagecueContract(Instance):
    def cue(self, performer: str) -> int:
        return self._action("cue", performer)

    def ended(self, id: int) -> datetime:
        return datetime.fromisoformat(self._action("ended", id).replace("Z", "+00:00"))

    def start(self, id: int) -> None:
        return self._action("start", id)

    def finish(self, id: int, forced: bool) -> None:
        return self._action("finish", id, forced)

    def status(self, id: int) -> int:
        return self._action("status", id)

    def current(self) -> int:
        return self._action("current")

    def started(self, id: int) -> datetime:
        return datetime.fromisoformat(self._action("started", id).replace("Z", "+00:00"))

    def performer(self, id: int) -> str:
        return self._action("performer", id)

class StaminaContract(Instance):
    def spend(self, units: int) -> None:
        return self._action("spend", units)

    def energy(self, player: str) -> int:
        return self._action("energy", player)

    def enroll(self, player: str) -> None:
        return self._action("enroll", player)

class StockroomContract(Instance):
    def total(self, sku: str) -> int:
        return self._action("total", sku)

    def quantity(self, sku: str, bin: int) -> int:
        return self._action("quantity", sku, bin)

    def relocate(self, sku: str, source: int, destination: int, units: int) -> None:
        return self._action("relocate", sku, source, destination, units)

    def reconcile(self, sku: str, bin: int, arrival: bool, units: int) -> None:
        return self._action("reconcile", sku, bin, arrival, units)

class SubscriptionContract(Instance):
    def renew(self) -> None:
        return self._action("renew")

    def topup(self, amount: str | int) -> None:
        return self._action("topup", amount)

    def active(self) -> bool:
        return self._action("active")

    def cancel(self) -> None:
        return self._action("cancel")

    def balance(self) -> str:
        return self._action("balance")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def canceled(self) -> bool:
        return self._action("canceled")

class SweepContract(Instance):
    def excess(self) -> str:
        return self._action("excess")

    def balance(self) -> str:
        return self._action("balance")

    def deposit(self, amount: str | int) -> None:
        return self._action("deposit", amount)

    def forward(self) -> str:
        return self._action("forward")

    def withdraw(self, amount: str | int) -> None:
        return self._action("withdraw", amount)

class SyllabusContract(Instance):
    def lesson(self, id: int) -> str:
        return self._action("lesson", id)

    def review(self, student: str, id: int, passed: bool) -> None:
        return self._action("review", student, id, passed)

    def submit(self, id: int, reference: str) -> None:
        return self._action("submit", id, reference)

    def publish(self, reference: str) -> int:
        return self._action("publish", reference)

    def progress(self, student: str) -> int:
        return self._action("progress", student)

    def submission(self, student: str) -> str:
        return self._action("submission", student)

class TimebankContract(Instance):
    def open(self, amount: str | int) -> int:
        return self._action("open", amount)

    def value(self, ticket: int) -> str:
        return self._action("value", ticket)

    def assign(self, ticket: int, to: str) -> None:
        return self._action("assign", ticket, to)

    def holder(self, ticket: int) -> str:
        return self._action("holder", ticket)

    def redeem(self, ticket: int) -> None:
        return self._action("redeem", ticket)

    def balance(self) -> str:
        return self._action("balance")

    def maturity(self, ticket: int) -> datetime:
        return datetime.fromisoformat(self._action("maturity", ticket).replace("Z", "+00:00"))

class TimedgateContract(Instance):
    def open(self) -> None:
        return self._action("open")

    def close(self) -> None:
        return self._action("close")

    def enter(self, guest: str) -> None:
        return self._action("enter", guest)

    def active(self) -> bool:
        return self._action("active")

    def closes(self) -> datetime:
        return datetime.fromisoformat(self._action("closes").replace("Z", "+00:00"))

    def invite(self, guest: str) -> None:
        return self._action("invite", guest)

    def arrived(self) -> int:
        return self._action("arrived")

    def checkin(self, guest: str) -> datetime:
        return datetime.fromisoformat(self._action("checkin", guest).replace("Z", "+00:00"))

class TimesheetContract(Instance):
    def review(self, worker: str, day: str, accept: bool) -> None:
        return self._action("review", worker, day, accept)

    def status(self, worker: str, day: str) -> int:
        return self._action("status", worker, day)

    def submit(self, day: str, minutes: int) -> None:
        return self._action("submit", day, minutes)

    def minutes(self, worker: str, day: str) -> int:
        return self._action("minutes", worker, day)

    def approved(self, worker: str) -> int:
        return self._action("approved", worker)

class TippingContract(Instance):
    def tip(self, creator: str, amount: str | int) -> None:
        return self._action("tip", creator, amount)

    def best(self, creator: str) -> str:
        return self._action("best", creator)

    def leader(self, creator: str) -> str:
        return self._action("leader", creator)

    def tipped(self, creator: str) -> str:
        return self._action("tipped", creator)

    def balance(self) -> str:
        return self._action("balance")

class VaultsharesContract(Instance):
    def mint(self, amount: str | int) -> None:
        return self._action("mint", amount)

    def redeem(self, amount: str | int) -> None:
        return self._action("redeem", amount)

    def shares(self, user: str) -> str:
        return self._action("shares", user)

    def supply(self) -> str:
        return self._action("supply")

    def balance(self) -> str:
        return self._action("balance")

    def transfer(self, to: str, amount: str | int) -> None:
        return self._action("transfer", to, amount)

class VetoContract(Instance):
    def block(self) -> None:
        return self._action("block")

    def blocked(self) -> bool:
        return self._action("blocked")

    def expires(self) -> datetime:
        return datetime.fromisoformat(self._action("expires").replace("Z", "+00:00"))

    def publish(self, reference: str) -> None:
        return self._action("publish", reference)

    def effective(self) -> bool:
        return self._action("effective")

    def reference(self) -> str:
        return self._action("reference")

class VoucherbookContract(Instance):
    def issue(self, to: str, units: int) -> None:
        return self._action("issue", to, units)

    def spend(self, receipt: str, units: int) -> None:
        return self._action("spend", receipt, units)

    def balance(self, holder: str) -> int:
        return self._action("balance", holder)

    def redeemed(self, holder: str, receipt: str) -> int:
        return self._action("redeemed", holder, receipt)

class WaitlistContract(Instance):
    def front(self) -> str:
        return self._action("front")

    def serve(self) -> str:
        return self._action("serve")

    def queued(self, user: str) -> bool:
        return self._action("queued", user)

    def enqueue(self) -> int:
        return self._action("enqueue")

    def waiting(self) -> int:
        return self._action("waiting")

class WarrantyContract(Instance):
    def file(self, serial: str, reference: str) -> None:
        return self._action("file", serial, reference)

    def covered(self, serial: str) -> bool:
        return self._action("covered", serial)

    def expires(self, serial: str) -> datetime:
        return datetime.fromisoformat(self._action("expires", serial).replace("Z", "+00:00"))

    def pending(self, serial: str) -> bool:
        return self._action("pending", serial)

    def resolve(self, serial: str, reference: str, repaired: bool) -> None:
        return self._action("resolve", serial, reference, repaired)

    def register(self, serial: str, holder: str) -> None:
        return self._action("register", serial, holder)

    def reference(self, serial: str) -> str:
        return self._action("reference", serial)

    def remaining(self, serial: str) -> int:
        return self._action("remaining", serial)

class WitnessContract(Instance):
    def attest(self, id: int, reference: str) -> None:
        return self._action("attest", id, reference)

    def confirm(self, id: int) -> None:
        return self._action("confirm", id)

    def declare(self, reference: str) -> int:
        return self._action("declare", reference)

    def confirmed(self, id: int) -> bool:
        return self._action("confirmed", id)

    def statement(self, id: int) -> str:
        return self._action("statement", id)

    def witnessed(self, id: int) -> bool:
        return self._action("witnessed", id)

class WorkshopContract(Instance):
    def join(self) -> None:
        return self._action("join")

    def open(self) -> None:
        return self._action("open")

    def leave(self) -> None:
        return self._action("leave")

    def invite(self, user: str) -> None:
        return self._action("invite", user)

    def enrolled(self) -> int:
        return self._action("enrolled")

    def confirmed(self) -> bool:
        return self._action("confirmed")

    def countdown(self) -> datetime:
        return datetime.fromisoformat(self._action("countdown").replace("Z", "+00:00"))

    def registered(self, user: str) -> bool:
        return self._action("registered", user)

class WristbandContract(Instance):
    def scan(self, user: str, entering: bool) -> None:
        return self._action("scan", user, entering)

    def issue(self, user: str) -> None:
        return self._action("issue", user)

    def inside(self, user: str) -> bool:
        return self._action("inside", user)

    def retire(self, user: str) -> None:
        return self._action("retire", user)

    def visits(self, user: str) -> int:
        return self._action("visits", user)

    def retired(self, user: str) -> bool:
        return self._action("retired", user)

    def occupancy(self) -> int:
        return self._action("occupancy")

_CONTRACT_TYPES = {"agenda": AgendaContract, "airdrop": AirdropContract, "allowancewallet": AllowancewalletContract, "atomictrade": AtomictradeContract, "attendance": AttendanceContract, "auction": AuctionContract, "authorship": AuthorshipContract, "batchcredit": BatchcreditContract, "bond": BondContract, "bonding": BondingContract, "bookkeeping": BookkeepingContract, "bookloan": BookloanContract, "bounty": BountyContract, "bundle": BundleContract, "buyback": BuybackContract, "calibration": CalibrationContract, "capped": CappedContract, "changeorder": ChangeorderContract, "checkpoint": CheckpointContract, "circle": CircleContract, "circuit": CircuitContract, "classroom": ClassroomContract, "clawback": ClawbackContract, "cliffvesting": CliffvestingContract, "coldchain": ColdchainContract, "collection": CollectionContract, "consent": ConsentContract, "cooldown": CooldownContract, "council": CouncilContract, "debate": DebateContract, "delegation": DelegationContract, "directory": DirectoryContract, "donationbox": DonationboxContract, "duel": DuelContract, "dutchsale": DutchsaleContract, "earnest": EarnestContract, "endorsements": EndorsementsContract, "envelope": EnvelopeContract, "equipment": EquipmentContract, "exam": ExamContract, "feed": FeedContract, "finding": FindingContract, "follows": FollowsContract, "forum": ForumContract, "forwarding": ForwardingContract, "fusion": FusionContract, "goalvault": GoalvaultContract, "gradebook": GradebookContract, "groupbuy": GroupbuyContract, "groupentry": GroupentryContract, "guardian": GuardianContract, "guestbook": GuestbookContract, "handover": HandoverContract, "heartbeat": HeartbeatContract, "helpdesk": HelpdeskContract, "inheritance": InheritanceContract, "inspection": InspectionContract, "inspectionpay": InspectionpayContract, "installment": InstallmentContract, "journal": JournalContract, "leaderboard": LeaderboardContract, "lease": LeaseContract, "leavebank": LeavebankContract, "legalhold": LegalholdContract, "limitbook": LimitbookContract, "liquiditypool": LiquiditypoolContract, "loyalty": LoyaltyContract, "maintenance": MaintenanceContract, "mandate": MandateContract, "manifest": ManifestContract, "matched": MatchedContract, "mediation": MediationContract, "mentorship": MentorshipContract, "metered": MeteredContract, "mileage": MileageContract, "milestones": MilestonesContract, "moderation": ModerationContract, "motion": MotionContract, "netting": NettingContract, "newsroom": NewsroomContract, "officehours": OfficehoursContract, "payroll": PayrollContract, "petition": PetitionContract, "plusone": PlusoneContract, "preorder": PreorderContract, "prerequisite": PrerequisiteContract, "procurement": ProcurementContract, "production": ProductionContract, "quest": QuestContract, "quorum": QuorumContract, "quota": QuotaContract, "railpass": RailpassContract, "ratings": RatingsContract, "rebate": RebateContract, "recall": RecallContract, "receipt": ReceiptContract, "recording": RecordingContract, "recusal": RecusalContract, "redemption": RedemptionContract, "referendum": ReferendumContract, "reimbursement": ReimbursementContract, "rental": RentalContract, "reservation": ReservationContract, "reservevault": ReservevaultContract, "rewardpool": RewardpoolContract, "roomplan": RoomplanContract, "rota": RotaContract, "roundup": RoundupContract, "routing": RoutingContract, "royalty": RoyaltyContract, "safelist": SafelistContract, "salary": SalaryContract, "savingsclub": SavingsclubContract, "scholarship": ScholarshipContract, "seasonpass": SeasonpassContract, "seating": SeatingContract, "securedloan": SecuredloanContract, "shifts": ShiftsContract, "shipment": ShipmentContract, "showcase": ShowcaseContract, "sinkingfund": SinkingfundContract, "speakerqueue": SpeakerqueueContract, "sponsorship": SponsorshipContract, "stagecue": StagecueContract, "stamina": StaminaContract, "stockroom": StockroomContract, "subscription": SubscriptionContract, "sweep": SweepContract, "syllabus": SyllabusContract, "timebank": TimebankContract, "timedgate": TimedgateContract, "timesheet": TimesheetContract, "tipping": TippingContract, "vaultshares": VaultsharesContract, "veto": VetoContract, "voucherbook": VoucherbookContract, "waitlist": WaitlistContract, "warranty": WarrantyContract, "witness": WitnessContract, "workshop": WorkshopContract, "wristband": WristbandContract}

# END CDC instances
