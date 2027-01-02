package curve.cdc;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Blocking, typed calls through the locally installed Curve CDC CLI. */
public final class CDC {
    private static final Gson JSON = new Gson();
    private final boolean mainnet;
    private final String asset;

    public CDC() { this(false); }
    private CDC(boolean mainnet) { this.mainnet = mainnet; this.asset = null; }
    public CDC(String asset) { this.mainnet = false; this.asset = asset; }
    private CDC(boolean mainnet, String asset) { this.mainnet = mainnet; this.asset = asset; }
    public CDC usingAsset(String asset) { return new CDC(this.mainnet, asset); }
    public static CDC mainnet() { return new CDC(true); }

    public record Info(String name, String kind, String id, String network) {}
    public record Tally(String option, long votes) {}

    public JsonElement claimable(String asset, String amount, String to) {
        return request(Map.of("op", "claimables", "action", "send", "params", List.of(asset, amount, to)));
    }
    public JsonElement claimBalance(String id) {
        return request(Map.of("op", "claimables", "action", "claim", "params", List.of(id)));
    }
    public JsonElement request(Map<String, ?> fields) {
        JsonObject message = JSON.toJsonTree(fields).getAsJsonObject();
        if (asset != null && "create".equals(fields.get("op"))) message.addProperty("asset", asset);
        if (mainnet) message.addProperty("network", "mainnet");
        String bin = System.getenv().getOrDefault("CURVE_CDC_BIN", "curve-cdc");
        try {
            Process child = new ProcessBuilder(bin, "bridge")
                .redirectError(ProcessBuilder.Redirect.INHERIT).start();
            try {
                try (var stdin = child.outputWriter(StandardCharsets.UTF_8)) {
                    stdin.write(JSON.toJson(message));
                }
                JsonObject reply;
                try (var stdout = child.inputReader(StandardCharsets.UTF_8)) {
                    reply = JsonParser.parseReader(stdout).getAsJsonObject();
                }
                int exit = child.waitFor();
                if (exit != 0 || !reply.get("ok").getAsBoolean()) {
                    throw new IllegalStateException(reply.has("error")
                        ? reply.get("error").getAsString() : "Curve CDC bridge failed");
                }
                return reply.get("result");
            } finally {
                if (child.isAlive()) child.destroyForcibly();
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Unable to run " + bin, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Curve CDC bridge interrupted", e);
        }
    }

    public String account() { return request(Map.of("op", "account")).getAsString(); }
    public List<Info> list() {
        return List.of(JSON.fromJson(request(Map.of("op", "list")), Info[].class));
    }
    public App open(String name) {
        return module(list().stream().filter(i -> name.equals(i.name())).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown app")));
    }
    public App join(String name, String invite) {
        return module(JSON.fromJson(request(Map.of("op", "join", "name", name, "invite", invite)), Info.class));
    }
    /** Explicitly request deployment on Mainnet. */
    public record PromotionOptions(String asset, String quote) {}
    public Info promote(String name, PromotionOptions options) {
        var mapping = new java.util.HashMap<String, String>();
        if (options.asset() != null) mapping.put("asset", options.asset());
        if (options.quote() != null) mapping.put("quote", options.quote());
        return JSON.fromJson(request(Map.of("op", "promote", "name", name, "options", mapping)), Info.class);
    }
    public Info promote(String name, String mainnetAsset) {
        return JSON.fromJson(request(Map.of("op", "promote", "name", name, "options", Map.of("asset", mainnetAsset))), Info.class);
    }
    public Info promote(String name) {
        return JSON.fromJson(request(Map.of("op", "promote", "name", name)), Info.class);
    }
    public JsonElement call(String name, String action, String... params) {
        return request(Map.of("op", "call", "name", name, "action", action, "params", params));
    }

    private App module(Info info) {
        return switch (info.kind()) {
            case "wallet", "vault" -> new Money(info);
            case "poll" -> new Poll(info);
            case "passes" -> new Passes(info);
            case "workflow" -> new Workflow(info);
// BEGIN CDC open
            case "agenda" -> new AgendaContract(info);
            case "airdrop" -> new AirdropContract(info);
            case "allowancewallet" -> new AllowancewalletContract(info);
            case "atomictrade" -> new AtomictradeContract(info);
            case "attendance" -> new AttendanceContract(info);
            case "auction" -> new AuctionContract(info);
            case "authorship" -> new AuthorshipContract(info);
            case "batchcredit" -> new BatchcreditContract(info);
            case "bond" -> new BondContract(info);
            case "bonding" -> new BondingContract(info);
            case "bookkeeping" -> new BookkeepingContract(info);
            case "bookloan" -> new BookloanContract(info);
            case "bounty" -> new BountyContract(info);
            case "bundle" -> new BundleContract(info);
            case "buyback" -> new BuybackContract(info);
            case "calibration" -> new CalibrationContract(info);
            case "capped" -> new CappedContract(info);
            case "changeorder" -> new ChangeorderContract(info);
            case "checkpoint" -> new CheckpointContract(info);
            case "circle" -> new CircleContract(info);
            case "circuit" -> new CircuitContract(info);
            case "classroom" -> new ClassroomContract(info);
            case "clawback" -> new ClawbackContract(info);
            case "cliffvesting" -> new CliffvestingContract(info);
            case "coldchain" -> new ColdchainContract(info);
            case "collection" -> new CollectionContract(info);
            case "consent" -> new ConsentContract(info);
            case "cooldown" -> new CooldownContract(info);
            case "council" -> new CouncilContract(info);
            case "debate" -> new DebateContract(info);
            case "delegation" -> new DelegationContract(info);
            case "directory" -> new DirectoryContract(info);
            case "donationbox" -> new DonationboxContract(info);
            case "duel" -> new DuelContract(info);
            case "dutchsale" -> new DutchsaleContract(info);
            case "earnest" -> new EarnestContract(info);
            case "endorsements" -> new EndorsementsContract(info);
            case "envelope" -> new EnvelopeContract(info);
            case "equipment" -> new EquipmentContract(info);
            case "exam" -> new ExamContract(info);
            case "feed" -> new FeedContract(info);
            case "finding" -> new FindingContract(info);
            case "follows" -> new FollowsContract(info);
            case "forum" -> new ForumContract(info);
            case "forwarding" -> new ForwardingContract(info);
            case "fusion" -> new FusionContract(info);
            case "goalvault" -> new GoalvaultContract(info);
            case "gradebook" -> new GradebookContract(info);
            case "groupbuy" -> new GroupbuyContract(info);
            case "groupentry" -> new GroupentryContract(info);
            case "guardian" -> new GuardianContract(info);
            case "guestbook" -> new GuestbookContract(info);
            case "handover" -> new HandoverContract(info);
            case "heartbeat" -> new HeartbeatContract(info);
            case "helpdesk" -> new HelpdeskContract(info);
            case "inheritance" -> new InheritanceContract(info);
            case "inspection" -> new InspectionContract(info);
            case "inspectionpay" -> new InspectionpayContract(info);
            case "installment" -> new InstallmentContract(info);
            case "journal" -> new JournalContract(info);
            case "leaderboard" -> new LeaderboardContract(info);
            case "lease" -> new LeaseContract(info);
            case "leavebank" -> new LeavebankContract(info);
            case "legalhold" -> new LegalholdContract(info);
            case "limitbook" -> new LimitbookContract(info);
            case "liquiditypool" -> new LiquiditypoolContract(info);
            case "loyalty" -> new LoyaltyContract(info);
            case "maintenance" -> new MaintenanceContract(info);
            case "mandate" -> new MandateContract(info);
            case "manifest" -> new ManifestContract(info);
            case "matched" -> new MatchedContract(info);
            case "mediation" -> new MediationContract(info);
            case "mentorship" -> new MentorshipContract(info);
            case "metered" -> new MeteredContract(info);
            case "mileage" -> new MileageContract(info);
            case "milestones" -> new MilestonesContract(info);
            case "moderation" -> new ModerationContract(info);
            case "motion" -> new MotionContract(info);
            case "netting" -> new NettingContract(info);
            case "newsroom" -> new NewsroomContract(info);
            case "officehours" -> new OfficehoursContract(info);
            case "payroll" -> new PayrollContract(info);
            case "petition" -> new PetitionContract(info);
            case "plusone" -> new PlusoneContract(info);
            case "preorder" -> new PreorderContract(info);
            case "prerequisite" -> new PrerequisiteContract(info);
            case "procurement" -> new ProcurementContract(info);
            case "production" -> new ProductionContract(info);
            case "quest" -> new QuestContract(info);
            case "quorum" -> new QuorumContract(info);
            case "quota" -> new QuotaContract(info);
            case "railpass" -> new RailpassContract(info);
            case "ratings" -> new RatingsContract(info);
            case "rebate" -> new RebateContract(info);
            case "recall" -> new RecallContract(info);
            case "receipt" -> new ReceiptContract(info);
            case "recording" -> new RecordingContract(info);
            case "recusal" -> new RecusalContract(info);
            case "redemption" -> new RedemptionContract(info);
            case "referendum" -> new ReferendumContract(info);
            case "reimbursement" -> new ReimbursementContract(info);
            case "rental" -> new RentalContract(info);
            case "reservation" -> new ReservationContract(info);
            case "reservevault" -> new ReservevaultContract(info);
            case "rewardpool" -> new RewardpoolContract(info);
            case "roomplan" -> new RoomplanContract(info);
            case "rota" -> new RotaContract(info);
            case "roundup" -> new RoundupContract(info);
            case "routing" -> new RoutingContract(info);
            case "royalty" -> new RoyaltyContract(info);
            case "safelist" -> new SafelistContract(info);
            case "salary" -> new SalaryContract(info);
            case "savingsclub" -> new SavingsclubContract(info);
            case "scholarship" -> new ScholarshipContract(info);
            case "seasonpass" -> new SeasonpassContract(info);
            case "seating" -> new SeatingContract(info);
            case "securedloan" -> new SecuredloanContract(info);
            case "shifts" -> new ShiftsContract(info);
            case "shipment" -> new ShipmentContract(info);
            case "showcase" -> new ShowcaseContract(info);
            case "sinkingfund" -> new SinkingfundContract(info);
            case "speakerqueue" -> new SpeakerqueueContract(info);
            case "sponsorship" -> new SponsorshipContract(info);
            case "stagecue" -> new StagecueContract(info);
            case "stamina" -> new StaminaContract(info);
            case "stockroom" -> new StockroomContract(info);
            case "subscription" -> new SubscriptionContract(info);
            case "sweep" -> new SweepContract(info);
            case "syllabus" -> new SyllabusContract(info);
            case "timebank" -> new TimebankContract(info);
            case "timedgate" -> new TimedgateContract(info);
            case "timesheet" -> new TimesheetContract(info);
            case "tipping" -> new TippingContract(info);
            case "vaultshares" -> new VaultsharesContract(info);
            case "veto" -> new VetoContract(info);
            case "voucherbook" -> new VoucherbookContract(info);
            case "waitlist" -> new WaitlistContract(info);
            case "warranty" -> new WarrantyContract(info);
            case "witness" -> new WitnessContract(info);
            case "workshop" -> new WorkshopContract(info);
            case "wristband" -> new WristbandContract(info);
// END CDC open
            case "treasury", "ballot", "passbook", "requests", "escrow", "vesting", "crowdfund", "split", "budget", "notice", "joint", "invoice", "gift", "store", "roles", "credentials", "registry" -> new Contract(info);
            default -> throw new IllegalArgumentException("Unknown CDC module");
        };
    }
    public Info create(String kind, String name, Object options) {
        return JSON.fromJson(request(Map.of("op", "create", "kind", kind,
                "name", name, "options", options)), Info.class);
    }
    private record MoneyOptions(String lock, String limit) {}
// BEGIN CDC constructors
    public AgendaContract agenda(String name, long capacity) {
        return new AgendaContract(create("agenda", name, Map.of("capacity", capacity)));
    }
    public AirdropContract airdrop(String name, long capacity, String duration) {
        return new AirdropContract(create("airdrop", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public AllowancewalletContract allowancewallet(String name, String beneficiary, String amount, String duration) {
        return new AllowancewalletContract(create("allowancewallet", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public AtomictradeContract atomictrade(String name, String beneficiary, String quote, String amount, String goal, String duration) {
        return new AtomictradeContract(create("atomictrade", name, Map.of("beneficiary", beneficiary, "quote", quote, "amount", amount, "goal", goal, "duration", duration)));
    }
    public AttendanceContract attendance(String name, long capacity) {
        return new AttendanceContract(create("attendance", name, Map.of("capacity", capacity)));
    }
    public AuctionContract auction(String name, String amount, String duration) {
        return new AuctionContract(create("auction", name, Map.of("amount", amount, "duration", duration)));
    }
    public AuthorshipContract authorship(String name) {
        return new AuthorshipContract(create("authorship", name, Map.of()));
    }
    public BatchcreditContract batchcredit(String name, String duration) {
        return new BatchcreditContract(create("batchcredit", name, Map.of("duration", duration)));
    }
    public BondContract bond(String name, String seller, String beneficiary, String amount, String duration) {
        return new BondContract(create("bond", name, Map.of("seller", seller, "beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public BondingContract bonding(String name, String amount, long capacity) {
        return new BondingContract(create("bonding", name, Map.of("amount", amount, "capacity", capacity)));
    }
    public BookkeepingContract bookkeeping(String name, long capacity) {
        return new BookkeepingContract(create("bookkeeping", name, Map.of("capacity", capacity)));
    }
    public BookloanContract bookloan(String name, long capacity, String duration) {
        return new BookloanContract(create("bookloan", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public BountyContract bounty(String name, String amount, String duration) {
        return new BountyContract(create("bounty", name, Map.of("amount", amount, "duration", duration)));
    }
    public BundleContract bundle(String name, long capacity) {
        return new BundleContract(create("bundle", name, Map.of("capacity", capacity)));
    }
    public BuybackContract buyback(String name, String amount) {
        return new BuybackContract(create("buyback", name, Map.of("amount", amount)));
    }
    public CalibrationContract calibration(String name, long capacity, String duration) {
        return new CalibrationContract(create("calibration", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public CappedContract capped(String name, long capacity) {
        return new CappedContract(create("capped", name, Map.of("capacity", capacity)));
    }
    public ChangeorderContract changeorder(String name, String beneficiary, long capacity) {
        return new ChangeorderContract(create("changeorder", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public CheckpointContract checkpoint(String name, long capacity) {
        return new CheckpointContract(create("checkpoint", name, Map.of("capacity", capacity)));
    }
    public CircleContract circle(String name, long capacity) {
        return new CircleContract(create("circle", name, Map.of("capacity", capacity)));
    }
    public CircuitContract circuit(String name, String beneficiary, String duration) {
        return new CircuitContract(create("circuit", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public ClassroomContract classroom(String name, long capacity) {
        return new ClassroomContract(create("classroom", name, Map.of("capacity", capacity)));
    }
    public ClawbackContract clawback(String name, String beneficiary, String duration) {
        return new ClawbackContract(create("clawback", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public CliffvestingContract cliffvesting(String name, String beneficiary, String amount, String duration, String cliff) {
        return new CliffvestingContract(create("cliffvesting", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration, "cliff", cliff)));
    }
    public ColdchainContract coldchain(String name, String beneficiary, long capacity) {
        return new ColdchainContract(create("coldchain", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public CollectionContract collection(String name, long capacity) {
        return new CollectionContract(create("collection", name, Map.of("capacity", capacity)));
    }
    public ConsentContract consent(String name, String duration) {
        return new ConsentContract(create("consent", name, Map.of("duration", duration)));
    }
    public CooldownContract cooldown(String name, String duration) {
        return new CooldownContract(create("cooldown", name, Map.of("duration", duration)));
    }
    public CouncilContract council(String name, long capacity) {
        return new CouncilContract(create("council", name, Map.of("capacity", capacity)));
    }
    public DebateContract debate(String name, String beneficiary, long capacity) {
        return new DebateContract(create("debate", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public DelegationContract delegation(String name) {
        return new DelegationContract(create("delegation", name, Map.of()));
    }
    public DirectoryContract directory(String name) {
        return new DirectoryContract(create("directory", name, Map.of()));
    }
    public DonationboxContract donationbox(String name) {
        return new DonationboxContract(create("donationbox", name, Map.of()));
    }
    public DuelContract duel(String name, String beneficiary, long capacity) {
        return new DuelContract(create("duel", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public DutchsaleContract dutchsale(String name, String goal, String amount, String duration) {
        return new DutchsaleContract(create("dutchsale", name, Map.of("goal", goal, "amount", amount, "duration", duration)));
    }
    public EarnestContract earnest(String name, String seller, String amount, String goal, String duration) {
        return new EarnestContract(create("earnest", name, Map.of("seller", seller, "amount", amount, "goal", goal, "duration", duration)));
    }
    public EndorsementsContract endorsements(String name, long capacity) {
        return new EndorsementsContract(create("endorsements", name, Map.of("capacity", capacity)));
    }
    public EnvelopeContract envelope(String name, long capacity) {
        return new EnvelopeContract(create("envelope", name, Map.of("capacity", capacity)));
    }
    public EquipmentContract equipment(String name, long capacity) {
        return new EquipmentContract(create("equipment", name, Map.of("capacity", capacity)));
    }
    public ExamContract exam(String name, String duration) {
        return new ExamContract(create("exam", name, Map.of("duration", duration)));
    }
    public FeedContract feed(String name, String duration) {
        return new FeedContract(create("feed", name, Map.of("duration", duration)));
    }
    public FindingContract finding(String name, String beneficiary) {
        return new FindingContract(create("finding", name, Map.of("beneficiary", beneficiary)));
    }
    public FollowsContract follows(String name) {
        return new FollowsContract(create("follows", name, Map.of()));
    }
    public ForumContract forum(String name) {
        return new ForumContract(create("forum", name, Map.of()));
    }
    public ForwardingContract forwarding(String name, String beneficiary) {
        return new ForwardingContract(create("forwarding", name, Map.of("beneficiary", beneficiary)));
    }
    public FusionContract fusion(String name, long capacity) {
        return new FusionContract(create("fusion", name, Map.of("capacity", capacity)));
    }
    public GoalvaultContract goalvault(String name, String goal) {
        return new GoalvaultContract(create("goalvault", name, Map.of("goal", goal)));
    }
    public GradebookContract gradebook(String name, long capacity) {
        return new GradebookContract(create("gradebook", name, Map.of("capacity", capacity)));
    }
    public GroupbuyContract groupbuy(String name, String amount, long capacity, String duration) {
        return new GroupbuyContract(create("groupbuy", name, Map.of("amount", amount, "capacity", capacity, "duration", duration)));
    }
    public GroupentryContract groupentry(String name, String beneficiary, long capacity) {
        return new GroupentryContract(create("groupentry", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public GuardianContract guardian(String name, String beneficiary, String duration) {
        return new GuardianContract(create("guardian", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public GuestbookContract guestbook(String name) {
        return new GuestbookContract(create("guestbook", name, Map.of()));
    }
    public HandoverContract handover(String name, String duration) {
        return new HandoverContract(create("handover", name, Map.of("duration", duration)));
    }
    public HeartbeatContract heartbeat(String name, String duration) {
        return new HeartbeatContract(create("heartbeat", name, Map.of("duration", duration)));
    }
    public HelpdeskContract helpdesk(String name, String beneficiary, String duration) {
        return new HelpdeskContract(create("helpdesk", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public InheritanceContract inheritance(String name, String beneficiary, String duration) {
        return new InheritanceContract(create("inheritance", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public InspectionContract inspection(String name, String beneficiary, long capacity) {
        return new InspectionContract(create("inspection", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public InspectionpayContract inspectionpay(String name, String seller, String amount, String duration) {
        return new InspectionpayContract(create("inspectionpay", name, Map.of("seller", seller, "amount", amount, "duration", duration)));
    }
    public InstallmentContract installment(String name, String beneficiary, String amount, long capacity, String duration) {
        return new InstallmentContract(create("installment", name, Map.of("beneficiary", beneficiary, "amount", amount, "capacity", capacity, "duration", duration)));
    }
    public JournalContract journal(String name) {
        return new JournalContract(create("journal", name, Map.of()));
    }
    public LeaderboardContract leaderboard(String name, String duration) {
        return new LeaderboardContract(create("leaderboard", name, Map.of("duration", duration)));
    }
    public LeaseContract lease(String name, String duration) {
        return new LeaseContract(create("lease", name, Map.of("duration", duration)));
    }
    public LeavebankContract leavebank(String name) {
        return new LeavebankContract(create("leavebank", name, Map.of()));
    }
    public LegalholdContract legalhold(String name, String beneficiary) {
        return new LegalholdContract(create("legalhold", name, Map.of("beneficiary", beneficiary)));
    }
    public LimitbookContract limitbook(String name, long capacity) {
        return new LimitbookContract(create("limitbook", name, Map.of("capacity", capacity)));
    }
    public LiquiditypoolContract liquiditypool(String name, String quote, long fee) {
        return new LiquiditypoolContract(create("liquiditypool", name, Map.of("quote", quote, "fee", fee)));
    }
    public LoyaltyContract loyalty(String name, long capacity) {
        return new LoyaltyContract(create("loyalty", name, Map.of("capacity", capacity)));
    }
    public MaintenanceContract maintenance(String name, String beneficiary, long capacity) {
        return new MaintenanceContract(create("maintenance", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public MandateContract mandate(String name, String beneficiary, long capacity) {
        return new MandateContract(create("mandate", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public ManifestContract manifest(String name, String beneficiary) {
        return new ManifestContract(create("manifest", name, Map.of("beneficiary", beneficiary)));
    }
    public MatchedContract matched(String name, String beneficiary, String duration) {
        return new MatchedContract(create("matched", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public MediationContract mediation(String name, String seller, String beneficiary, String amount, String duration) {
        return new MediationContract(create("mediation", name, Map.of("seller", seller, "beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public MentorshipContract mentorship(String name, long capacity) {
        return new MentorshipContract(create("mentorship", name, Map.of("capacity", capacity)));
    }
    public MeteredContract metered(String name, String beneficiary, String amount) {
        return new MeteredContract(create("metered", name, Map.of("beneficiary", beneficiary, "amount", amount)));
    }
    public MileageContract mileage(String name, String beneficiary, long capacity) {
        return new MileageContract(create("mileage", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public MilestonesContract milestones(String name, String seller, String amount, long capacity, String duration) {
        return new MilestonesContract(create("milestones", name, Map.of("seller", seller, "amount", amount, "capacity", capacity, "duration", duration)));
    }
    public ModerationContract moderation(String name, long capacity) {
        return new ModerationContract(create("moderation", name, Map.of("capacity", capacity)));
    }
    public MotionContract motion(String name) {
        return new MotionContract(create("motion", name, Map.of()));
    }
    public NettingContract netting(String name, String beneficiary, String duration) {
        return new NettingContract(create("netting", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public NewsroomContract newsroom(String name) {
        return new NewsroomContract(create("newsroom", name, Map.of()));
    }
    public OfficehoursContract officehours(String name, long capacity, String duration) {
        return new OfficehoursContract(create("officehours", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public PayrollContract payroll(String name) {
        return new PayrollContract(create("payroll", name, Map.of()));
    }
    public PetitionContract petition(String name, long capacity) {
        return new PetitionContract(create("petition", name, Map.of("capacity", capacity)));
    }
    public PlusoneContract plusone(String name) {
        return new PlusoneContract(create("plusone", name, Map.of()));
    }
    public PreorderContract preorder(String name, String amount, long capacity, String duration) {
        return new PreorderContract(create("preorder", name, Map.of("amount", amount, "capacity", capacity, "duration", duration)));
    }
    public PrerequisiteContract prerequisite(String name) {
        return new PrerequisiteContract(create("prerequisite", name, Map.of()));
    }
    public ProcurementContract procurement(String name, long capacity, String duration) {
        return new ProcurementContract(create("procurement", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public ProductionContract production(String name, String beneficiary, long capacity) {
        return new ProductionContract(create("production", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public QuestContract quest(String name, long capacity) {
        return new QuestContract(create("quest", name, Map.of("capacity", capacity)));
    }
    public QuorumContract quorum(String name, long capacity) {
        return new QuorumContract(create("quorum", name, Map.of("capacity", capacity)));
    }
    public QuotaContract quota(String name, long capacity, String duration) {
        return new QuotaContract(create("quota", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public RailpassContract railpass(String name, long capacity) {
        return new RailpassContract(create("railpass", name, Map.of("capacity", capacity)));
    }
    public RatingsContract ratings(String name) {
        return new RatingsContract(create("ratings", name, Map.of()));
    }
    public RebateContract rebate(String name, String amount, String goal) {
        return new RebateContract(create("rebate", name, Map.of("amount", amount, "goal", goal)));
    }
    public RecallContract recall(String name, long capacity) {
        return new RecallContract(create("recall", name, Map.of("capacity", capacity)));
    }
    public ReceiptContract receipt(String name, long capacity) {
        return new ReceiptContract(create("receipt", name, Map.of("capacity", capacity)));
    }
    public RecordingContract recording(String name, String beneficiary) {
        return new RecordingContract(create("recording", name, Map.of("beneficiary", beneficiary)));
    }
    public RecusalContract recusal(String name) {
        return new RecusalContract(create("recusal", name, Map.of()));
    }
    public RedemptionContract redemption(String name) {
        return new RedemptionContract(create("redemption", name, Map.of()));
    }
    public ReferendumContract referendum(String name, long capacity, String duration) {
        return new ReferendumContract(create("referendum", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public ReimbursementContract reimbursement(String name, String beneficiary, String amount) {
        return new ReimbursementContract(create("reimbursement", name, Map.of("beneficiary", beneficiary, "amount", amount)));
    }
    public RentalContract rental(String name, String duration) {
        return new RentalContract(create("rental", name, Map.of("duration", duration)));
    }
    public ReservationContract reservation(String name, long capacity, String duration) {
        return new ReservationContract(create("reservation", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public ReservevaultContract reservevault(String name, String amount, String duration) {
        return new ReservevaultContract(create("reservevault", name, Map.of("amount", amount, "duration", duration)));
    }
    public RewardpoolContract rewardpool(String name, String amount, String duration) {
        return new RewardpoolContract(create("rewardpool", name, Map.of("amount", amount, "duration", duration)));
    }
    public RoomplanContract roomplan(String name, long capacity) {
        return new RoomplanContract(create("roomplan", name, Map.of("capacity", capacity)));
    }
    public RotaContract rota(String name, long capacity) {
        return new RotaContract(create("rota", name, Map.of("capacity", capacity)));
    }
    public RoundupContract roundup(String name, String amount, String beneficiary) {
        return new RoundupContract(create("roundup", name, Map.of("amount", amount, "beneficiary", beneficiary)));
    }
    public RoutingContract routing(String name, long capacity) {
        return new RoutingContract(create("routing", name, Map.of("capacity", capacity)));
    }
    public RoyaltyContract royalty(String name, String amount) {
        return new RoyaltyContract(create("royalty", name, Map.of("amount", amount)));
    }
    public SafelistContract safelist(String name, String duration) {
        return new SafelistContract(create("safelist", name, Map.of("duration", duration)));
    }
    public SalaryContract salary(String name, String beneficiary, String amount, String duration) {
        return new SalaryContract(create("salary", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public SavingsclubContract savingsclub(String name, String beneficiary, String amount, long capacity, String duration) {
        return new SavingsclubContract(create("savingsclub", name, Map.of("beneficiary", beneficiary, "amount", amount, "capacity", capacity, "duration", duration)));
    }
    public ScholarshipContract scholarship(String name, long capacity, String duration) {
        return new ScholarshipContract(create("scholarship", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public SeasonpassContract seasonpass(String name, String beneficiary, long capacity) {
        return new SeasonpassContract(create("seasonpass", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public SeatingContract seating(String name, long capacity) {
        return new SeatingContract(create("seating", name, Map.of("capacity", capacity)));
    }
    public SecuredloanContract securedloan(String name, String beneficiary, String quote, String amount, String goal, long interest, String duration) {
        return new SecuredloanContract(create("securedloan", name, Map.of("beneficiary", beneficiary, "quote", quote, "amount", amount, "goal", goal, "interest", interest, "duration", duration)));
    }
    public ShiftsContract shifts(String name, long capacity) {
        return new ShiftsContract(create("shifts", name, Map.of("capacity", capacity)));
    }
    public ShipmentContract shipment(String name) {
        return new ShipmentContract(create("shipment", name, Map.of()));
    }
    public ShowcaseContract showcase(String name, long capacity) {
        return new ShowcaseContract(create("showcase", name, Map.of("capacity", capacity)));
    }
    public SinkingfundContract sinkingfund(String name, String beneficiary) {
        return new SinkingfundContract(create("sinkingfund", name, Map.of("beneficiary", beneficiary)));
    }
    public SpeakerqueueContract speakerqueue(String name, long capacity) {
        return new SpeakerqueueContract(create("speakerqueue", name, Map.of("capacity", capacity)));
    }
    public SponsorshipContract sponsorship(String name, String seller, String beneficiary, String duration) {
        return new SponsorshipContract(create("sponsorship", name, Map.of("seller", seller, "beneficiary", beneficiary, "duration", duration)));
    }
    public StagecueContract stagecue(String name) {
        return new StagecueContract(create("stagecue", name, Map.of()));
    }
    public StaminaContract stamina(String name, long capacity, String duration) {
        return new StaminaContract(create("stamina", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public StockroomContract stockroom(String name, String beneficiary) {
        return new StockroomContract(create("stockroom", name, Map.of("beneficiary", beneficiary)));
    }
    public SubscriptionContract subscription(String name, String beneficiary, String amount, String duration) {
        return new SubscriptionContract(create("subscription", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public SweepContract sweep(String name, String beneficiary, String amount) {
        return new SweepContract(create("sweep", name, Map.of("beneficiary", beneficiary, "amount", amount)));
    }
    public SyllabusContract syllabus(String name, long capacity) {
        return new SyllabusContract(create("syllabus", name, Map.of("capacity", capacity)));
    }
    public TimebankContract timebank(String name, String duration) {
        return new TimebankContract(create("timebank", name, Map.of("duration", duration)));
    }
    public TimedgateContract timedgate(String name, String duration) {
        return new TimedgateContract(create("timedgate", name, Map.of("duration", duration)));
    }
    public TimesheetContract timesheet(String name) {
        return new TimesheetContract(create("timesheet", name, Map.of()));
    }
    public TippingContract tipping(String name, String amount) {
        return new TippingContract(create("tipping", name, Map.of("amount", amount)));
    }
    public VaultsharesContract vaultshares(String name) {
        return new VaultsharesContract(create("vaultshares", name, Map.of()));
    }
    public VetoContract veto(String name, String beneficiary, String duration) {
        return new VetoContract(create("veto", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public VoucherbookContract voucherbook(String name) {
        return new VoucherbookContract(create("voucherbook", name, Map.of()));
    }
    public WaitlistContract waitlist(String name) {
        return new WaitlistContract(create("waitlist", name, Map.of()));
    }
    public WarrantyContract warranty(String name, long capacity, String duration) {
        return new WarrantyContract(create("warranty", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public WitnessContract witness(String name, String beneficiary) {
        return new WitnessContract(create("witness", name, Map.of("beneficiary", beneficiary)));
    }
    public WorkshopContract workshop(String name, long capacity, String duration) {
        return new WorkshopContract(create("workshop", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public WristbandContract wristband(String name, String beneficiary, long capacity) {
        return new WristbandContract(create("wristband", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
// END CDC constructors
    public Contract budget(String name, String amount) {
        return new Contract(create("budget", name, Map.of("amount", amount)));
    }
    public Contract notice(String name, String duration) {
        return new Contract(create("notice", name, Map.of("duration", duration)));
    }
    public Contract joint(String name, String beneficiary) {
        return new Contract(create("joint", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract invoice(String name, String amount) {
        return new Contract(create("invoice", name, Map.of("amount", amount)));
    }
    public Contract gift(String name, String beneficiary, String amount, String duration) {
        return new Contract(create("gift", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public Contract store(String name, String amount, int capacity) {
        return new Contract(create("store", name, Map.of("amount", amount, "capacity", capacity)));
    }
    public Contract roles(String name) {
        return new Contract(create("roles", name, Map.of()));
    }
    public Contract credentials(String name, String duration) {
        return new Contract(create("credentials", name, Map.of("duration", duration)));
    }
    public Contract registry(String name) {
        return new Contract(create("registry", name, Map.of()));
    }
    public Money wallet(String name) { return wallet(name, null); }
    public Money wallet(String name, String limit) {
        return new Money(create("wallet", name, new MoneyOptions(null, limit)));
    }
    public Money vault(String name) { return vault(name, null, null); }
    public Money vault(String name, String lock, String limit) {
        return new Money(create("vault", name, new MoneyOptions(lock, limit)));
    }
    public Poll poll(String name, String question, List<String> options, String duration) {
        return new Poll(create("poll", name, Map.of("question", question,
                "options", options, "duration", duration)));
    }
    public Passes passes(String name, String title, int capacity) {
        return new Passes(create("passes", name, Map.of("title", title, "capacity", capacity)));
    }
    public Workflow workflow(String name, List<String> stages, boolean selfService) {
        return new Workflow(create("workflow", name, Map.of("stages", stages, "selfService", selfService)));
    }

    public abstract sealed class App permits Money, Poll, Passes, Workflow, Contract {
        public final Info info;
        private App(Info info) { this.info = info; }
        public final JsonElement invoke(String action, String... args) {
            return call(info.name(), action, args);
        }
    }
    public non-sealed class Contract extends App { private Contract(Info info) { super(info); } }
    public final class Money extends App {
        private Money(Info info) { super(info); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant unlock() { return Instant.parse(invoke("unlock").getAsString()); }
        public void deposit(String amount) { invoke("deposit", amount); }
        public void withdraw(String amount) { invoke("withdraw", amount); }
        public void send(String amount, String address) { invoke("send", amount, address); }
    }
    public final class Passes extends App {
        private Passes(Info info) { super(info); }
        public long claim() { return invoke("claim").getAsLong(); }
        public long remaining() { return invoke("remaining").getAsLong(); }
    }
    public final class Poll extends App {
        private Poll(Info info) { super(info); }
        public Instant closes() { return Instant.parse(invoke("closes").getAsString()); }
        public void vote(int oneBased) { invoke("vote", Integer.toString(oneBased)); }
        public List<Tally> results() {
            return List.of(JSON.fromJson(invoke("results"), Tally[].class));
        }
    }
    public final class Workflow extends App {
        private Workflow(Info info) { super(info); }
        public long count() { return invoke("count").getAsLong(); }
        public long open() { return invoke("open").getAsLong(); }
        public String status(long id) { return invoke("status", Long.toString(id)).getAsString(); }
        public String advance(long id) { return invoke("advance", Long.toString(id)).getAsString(); }
    }
    // BEGIN CDC instances
    public final class AgendaContract extends Contract {
        private AgendaContract(Info info) { super(info); }
        public String title(long slot) { return invoke("title", Long.toString(slot)).getAsString(); }
        public void accept(long slot, String title) { invoke("accept", Long.toString(slot), title); }
        public void publish() { invoke("publish"); }
        public String speaker(long slot) { return invoke("speaker", Long.toString(slot)).getAsString(); }
        public void schedule(long slot, String speaker, String title) { invoke("schedule", Long.toString(slot), speaker, title); }
        public boolean confirmed(long slot) { return invoke("confirmed", Long.toString(slot)).getAsBoolean(); }
        public boolean published() { return invoke("published").getAsBoolean(); }
    }

    public final class AirdropContract extends Contract {
        private AirdropContract(Info info) { super(info); }
        public void seal() { invoke("seal"); }
        public long claim() { return invoke("claim").getAsLong(); }
        public void assign(String to, long units) { invoke("assign", to, Long.toString(units)); }
        public boolean sealed_() { return invoke("sealed").getAsBoolean(); }
        public boolean claimed(String to) { return invoke("claimed", to).getAsBoolean(); }
        public long allocation(String to) { return invoke("allocation", to).getAsLong(); }
    }

    public final class AllowancewalletContract extends Contract {
        private AllowancewalletContract(Info info) { super(info); }
        public void draw(String amount) { invoke("draw", amount); }
        public void revoke() { invoke("revoke"); }
        public String balance() { return invoke("balance").getAsString(); }
        public void deposit(String amount) { invoke("deposit", amount); }
        public boolean revoked() { return invoke("revoked").getAsBoolean(); }
        public void withdraw(String amount) { invoke("withdraw", amount); }
        public String remaining() { return invoke("remaining").getAsString(); }
    }

    public final class AtomictradeContract extends Contract {
        private AtomictradeContract(Info info) { super(info); }
        public void fund() { invoke("fund"); }
        public String asset() { return invoke("asset").getAsString(); }
        public String owner() { return invoke("owner").getAsString(); }
        public String price() { return invoke("price").getAsString(); }
        public void accept() { invoke("accept"); }
        public String amount() { return invoke("amount").getAsString(); }
        public void cancel() { invoke("cancel"); }
        public long status() { return invoke("status").getAsLong(); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public String quote_asset() { return invoke("quote_asset").getAsString(); }
        public String counterparty() { return invoke("counterparty").getAsString(); }
        public String quote_balance() { return invoke("quote_balance").getAsString(); }
    }

    public final class AttendanceContract extends Contract {
        private AttendanceContract(Info info) { super(info); }
        public void mark(String participant, long event) { invoke("mark", participant, Long.toString(event)); }
        public long credits(String participant) { return invoke("credits", participant).getAsLong(); }
        public boolean attended(String participant, long event) { return invoke("attended", participant, Long.toString(event)).getAsBoolean(); }
        public boolean complete(String participant) { return invoke("complete", participant).getAsBoolean(); }
    }

    public final class AuctionContract extends Contract {
        private AuctionContract(Info info) { super(info); }
        public void bid(String amount) { invoke("bid", amount); }
        public Instant ends() { return Instant.parse(invoke("ends").getAsString()); }
        public String credit(String user) { return invoke("credit", user).getAsString(); }
        public String leader() { return invoke("leader").getAsString(); }
        public void refund() { invoke("refund"); }
        public void settle() { invoke("settle"); }
        public String balance() { return invoke("balance").getAsString(); }
        public String highest() { return invoke("highest").getAsString(); }
        public boolean settled() { return invoke("settled").getAsBoolean(); }
    }

    public final class AuthorshipContract extends Contract {
        private AuthorshipContract(Info info) { super(info); }
        public void confirm(String reference, String proposer) { invoke("confirm", reference, proposer); }
        public void propose(String colleague, String reference) { invoke("propose", colleague, reference); }
        public void retract(String reference) { invoke("retract", reference); }
        public String proposer(String reference) { return invoke("proposer", reference).getAsString(); }
        public boolean confirmed(String reference) { return invoke("confirmed", reference).getAsBoolean(); }
        public String collaborator(String reference) { return invoke("collaborator", reference).getAsString(); }
    }

    public final class BatchcreditContract extends Contract {
        private BatchcreditContract(Info info) { super(info); }
        public long issue(String to, long units) { return invoke("issue", to, Long.toString(units)).getAsLong(); }
        public void consume(long id, long units) { invoke("consume", Long.toString(id), Long.toString(units)); }
        public Instant expires(long id) { return Instant.parse(invoke("expires", Long.toString(id)).getAsString()); }
        public long remaining(long id) { return invoke("remaining", Long.toString(id)).getAsLong(); }
    }

    public final class BondContract extends Contract {
        private BondContract(Info info) { super(info); }
        public Instant ends() { return Instant.parse(invoke("ends").getAsString()); }
        public void post() { invoke("post"); }
        public void award(String amount) { invoke("award", amount); }
        public boolean closed() { return invoke("closed").getAsBoolean(); }
        public String balance() { return invoke("balance").getAsString(); }
        public String penalty() { return invoke("penalty").getAsString(); }
        public void recover() { invoke("recover"); }
    }

    public final class BondingContract extends Contract {
        private BondingContract(Info info) { super(info); }
        public String ask() { return invoke("ask").getAsString(); }
        public String bid() { return invoke("bid").getAsString(); }
        public void buy(String maximum) { invoke("buy", maximum); }
        public void sell(String minimum) { invoke("sell", minimum); }
        public long units(String holder) { return invoke("units", holder).getAsLong(); }
        public long supply() { return invoke("supply").getAsLong(); }
        public String balance() { return invoke("balance").getAsString(); }
    }

    public final class BookkeepingContract extends Contract {
        private BookkeepingContract(Info info) { super(info); }
        public void post(String reference, long debit, long credit, long units) { invoke("post", reference, Long.toString(debit), Long.toString(credit), Long.toString(units)); }
        public long debits(long account) { return invoke("debits", Long.toString(account)).getAsLong(); }
        public boolean posted(String reference) { return invoke("posted", reference).getAsBoolean(); }
        public long credits(long account) { return invoke("credits", Long.toString(account)).getAsLong(); }
        public void reverse(String reference) { invoke("reverse", reference); }
        public boolean reversed(String reference) { return invoke("reversed", reference).getAsBoolean(); }
    }

    public final class BookloanContract extends Contract {
        private BookloanContract(Info info) { super(info); }
        public Instant due(long copy) { return Instant.parse(invoke("due", Long.toString(copy)).getAsString()); }
        public void renew(long copy) { invoke("renew", Long.toString(copy)); }
        public void checkin(long copy) { invoke("checkin", Long.toString(copy)); }
        public boolean overdue(long copy) { return invoke("overdue", Long.toString(copy)).getAsBoolean(); }
        public boolean borrowed(long copy) { return invoke("borrowed", Long.toString(copy)).getAsBoolean(); }
        public String borrower(long copy) { return invoke("borrower", Long.toString(copy)).getAsString(); }
        public void checkout(long copy, String reader) { invoke("checkout", Long.toString(copy), reader); }
    }

    public final class BountyContract extends Contract {
        private BountyContract(Info info) { super(info); }
        public void fund() { invoke("fund"); }
        public void award(String user) { invoke("award", user); }
        public String entry(String user) { return invoke("entry", user).getAsString(); }
        public boolean closed() { return invoke("closed").getAsBoolean(); }
        public void submit(String reference) { invoke("submit", reference); }
        public String winner() { return invoke("winner").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void reclaim() { invoke("reclaim"); }
        public Instant deadline() { return Instant.parse(invoke("deadline").getAsString()); }
    }

    public final class BundleContract extends Contract {
        private BundleContract(Info info) { super(info); }
        public void define(long part, long quantity) { invoke("define", Long.toString(part), Long.toString(quantity)); }
        public long packed() { return invoke("packed").getAsLong(); }
        public void unpack(long quantity) { invoke("unpack", Long.toString(quantity)); }
        public void restock(long part, long quantity) { invoke("restock", Long.toString(part), Long.toString(quantity)); }
        public void assemble(long quantity) { invoke("assemble", Long.toString(quantity)); }
        public long required(long part) { return invoke("required", Long.toString(part)).getAsLong(); }
        public long remaining(long part) { return invoke("remaining", Long.toString(part)).getAsLong(); }
    }

    public final class BuybackContract extends Contract {
        private BuybackContract(Info info) { super(info); }
        public long units(String holder) { return invoke("units", holder).getAsLong(); }
        public void assign(String holder, long units) { invoke("assign", holder, Long.toString(units)); }
        public void excess() { invoke("excess"); }
        public void redeem(long units) { invoke("redeem", Long.toString(units)); }
        public String balance() { return invoke("balance").getAsString(); }
        public void activate() { invoke("activate"); }
        public String reserved() { return invoke("reserved").getAsString(); }
    }

    public final class CalibrationContract extends Contract {
        private CalibrationContract(Info info) { super(info); }
        public long error(String serial, long attempt) { return invoke("error", serial, Long.toString(attempt)).getAsLong(); }
        public boolean valid(String serial) { return invoke("valid", serial).getAsBoolean(); }
        public Instant expires(String serial) { return Instant.parse(invoke("expires", serial).getAsString()); }
        public long attempts(String serial) { return invoke("attempts", serial).getAsLong(); }
        public boolean calibrate(String serial, long expected, long measured) { return invoke("calibrate", serial, Long.toString(expected), Long.toString(measured)).getAsBoolean(); }
    }

    public final class CappedContract extends Contract {
        private CappedContract(Info info) { super(info); }
        public void burn(long units) { invoke("burn", Long.toString(units)); }
        public void mint(String to, long units) { invoke("mint", to, Long.toString(units)); }
        public long issued() { return invoke("issued").getAsLong(); }
        public long supply() { return invoke("supply").getAsLong(); }
        public long balance(String holder) { return invoke("balance", holder).getAsLong(); }
        public void transfer(String to, long units) { invoke("transfer", to, Long.toString(units)); }
    }

    public final class ChangeorderContract extends Contract {
        private ChangeorderContract(Info info) { super(info); }
        public long units(String reference) { return invoke("units", reference).getAsLong(); }
        public void decide(String reference, boolean approve) { invoke("decide", reference, Boolean.toString(approve)); }
        public long status(String reference) { return invoke("status", reference).getAsLong(); }
        public void propose(String reference, long units) { invoke("propose", reference, Long.toString(units)); }
        public long remaining() { return invoke("remaining").getAsLong(); }
    }

    public final class CheckpointContract extends Contract {
        private CheckpointContract(Info info) { super(info); }
        public void stamp(long position, String reference) { invoke("stamp", Long.toString(position), reference); }
        public void assign(long position, String signer) { invoke("assign", Long.toString(position), signer); }
        public String receipt(long position) { return invoke("receipt", Long.toString(position)).getAsString(); }
        public long progress() { return invoke("progress").getAsLong(); }
        public Instant timestamp(long position) { return Instant.parse(invoke("timestamp", Long.toString(position)).getAsString()); }
    }

    public final class CircleContract extends Contract {
        private CircleContract(Info info) { super(info); }
        public void join(String sponsor) { invoke("join", sponsor); }
        public void leave() { invoke("leave"); }
        public void cancel(String guest) { invoke("cancel", guest); }
        public void invite(String guest) { invoke("invite", guest); }
        public boolean member(String user) { return invoke("member", user).getAsBoolean(); }
        public long members() { return invoke("members").getAsLong(); }
        public String sponsor(String user) { return invoke("sponsor", user).getAsString(); }
        public long dependents(String user) { return invoke("dependents", user).getAsLong(); }
        public long generation(String user) { return invoke("generation", user).getAsLong(); }
    }

    public final class CircuitContract extends Contract {
        private CircuitContract(Info info) { super(info); }
        public boolean open() { return invoke("open").getAsBoolean(); }
        public void trip() { invoke("trip"); }
        public void reset() { invoke("reset"); }
        public Instant resets() { return Instant.parse(invoke("resets").getAsString()); }
    }

    public final class ClassroomContract extends Contract {
        private ClassroomContract(Info info) { super(info); }
        public void drop() { invoke("drop"); }
        public void close() { invoke("close"); }
        public void enroll() { invoke("enroll"); }
        public void invite(String student) { invoke("invite", student); }
        public boolean invited(String student) { return invoke("invited", student).getAsBoolean(); }
        public boolean enrolled(String student) { return invoke("enrolled", student).getAsBoolean(); }
        public long remaining() { return invoke("remaining").getAsLong(); }
    }

    public final class ClawbackContract extends Contract {
        private ClawbackContract(Info info) { super(info); }
        public void claim() { invoke("claim"); }
        public void grant(String amount) { invoke("grant", amount); }
        public void waive() { invoke("waive"); }
        public void revoke() { invoke("revoke"); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant release_at() { return Instant.parse(invoke("release_at").getAsString()); }
    }

    public final class CliffvestingContract extends Contract {
        private CliffvestingContract(Info info) { super(info); }
        public Instant end() { return Instant.parse(invoke("end").getAsString()); }
        public void fund() { invoke("fund"); }
        public String asset() { return invoke("asset").getAsString(); }
        public String claim() { return invoke("claim").getAsString(); }
        public Instant cliff() { return Instant.parse(invoke("cliff").getAsString()); }
        public String owner() { return invoke("owner").getAsString(); }
        public Instant start() { return Instant.parse(invoke("start").getAsString()); }
        public String total() { return invoke("total").getAsString(); }
        public long status() { return invoke("status").getAsLong(); }
        public String balance() { return invoke("balance").getAsString(); }
        public String claimed() { return invoke("claimed").getAsString(); }
        public String available() { return invoke("available").getAsString(); }
        public String recipient() { return invoke("recipient").getAsString(); }
        public String remaining() { return invoke("remaining").getAsString(); }
        public long cliff_seconds() { return invoke("cliff_seconds").getAsLong(); }
    }

    public final class ColdchainContract extends Contract {
        private ColdchainContract(Info info) { super(info); }
        public long peak() { return invoke("peak").getAsLong(); }
        public void finish() { invoke("finish"); }
        public void report(long reading) { invoke("report", Long.toString(reading)); }
        public boolean sealed_() { return invoke("sealed").getAsBoolean(); }
        public long samples() { return invoke("samples").getAsLong(); }
        public boolean breached() { return invoke("breached").getAsBoolean(); }
        public Instant firstbreach() { return Instant.parse(invoke("firstbreach").getAsString()); }
    }

    public final class CollectionContract extends Contract {
        private CollectionContract(Info info) { super(info); }
        public void burn(long id) { invoke("burn", Long.toString(id)); }
        public long mint(String to, String reference) { return invoke("mint", to, reference).getAsLong(); }
        public boolean burned(long id) { return invoke("burned", Long.toString(id)).getAsBoolean(); }
        public String holder(long id) { return invoke("holder", Long.toString(id)).getAsString(); }
        public long minted() { return invoke("minted").getAsLong(); }
        public String metadata(long id) { return invoke("metadata", Long.toString(id)).getAsString(); }
        public void transfer(long id, String to) { invoke("transfer", Long.toString(id), to); }
    }

    public final class ConsentContract extends Contract {
        private ConsentContract(Info info) { super(info); }
        public void permit(String to, String purpose) { invoke("permit", to, purpose); }
        public void revoke(String to, String purpose) { invoke("revoke", to, purpose); }
        public boolean allowed(String subject, String to, String purpose) { return invoke("allowed", subject, to, purpose).getAsBoolean(); }
        public void decline(String subject, String purpose) { invoke("decline", subject, purpose); }
    }

    public final class CooldownContract extends Contract {
        private CooldownContract(Info info) { super(info); }
        public void send(String amount, String to) { invoke("send", amount, to); }
        public Instant ready() { return Instant.parse(invoke("ready").getAsString()); }
        public String balance() { return invoke("balance").getAsString(); }
        public void deposit(String amount) { invoke("deposit", amount); }
    }

    public final class CouncilContract extends Contract {
        private CouncilContract(Info info) { super(info); }
        public long seats() { return invoke("seats").getAsLong(); }
        public void accept(long seat) { invoke("accept", Long.toString(seat)); }
        public String member(long seat) { return invoke("member", Long.toString(seat)).getAsString(); }
        public void resign() { invoke("resign"); }
        public String nominee(long seat) { return invoke("nominee", Long.toString(seat)).getAsString(); }
        public void nominate(long seat, String user) { invoke("nominate", Long.toString(seat), user); }
    }

    public final class DebateContract extends Contract {
        private DebateContract(Info info) { super(info); }
        public String next() { return invoke("next").getAsString(); }
        public long argue(String reference) { return invoke("argue", reference).getAsLong(); }
        public String speaker(long id) { return invoke("speaker", Long.toString(id)).getAsString(); }
        public String argument(long id) { return invoke("argument", Long.toString(id)).getAsString(); }
        public boolean finished() { return invoke("finished").getAsBoolean(); }
    }

    public final class DelegationContract extends Contract {
        private DelegationContract(Info info) { super(info); }
        public void recall() { invoke("recall"); }
        public long backing(String user) { return invoke("backing", user).getAsLong(); }
        public void delegate(String to) { invoke("delegate", to); }
        public String representative(String user) { return invoke("representative", user).getAsString(); }
    }

    public final class DirectoryContract extends Contract {
        private DirectoryContract(Info info) { super(info); }
        public long update(String reference) { return invoke("update", reference).getAsLong(); }
        public void verify(String user, long revision) { invoke("verify", user, Long.toString(revision)); }
        public long revision(String user) { return invoke("revision", user).getAsLong(); }
        public boolean verified(String user) { return invoke("verified", user).getAsBoolean(); }
        public String reference(String user) { return invoke("reference", user).getAsString(); }
    }

    public final class DonationboxContract extends Contract {
        private DonationboxContract(Info info) { super(info); }
        public String total() { return invoke("total").getAsString(); }
        public void donate(String amount) { invoke("donate", amount); }
        public long donors() { return invoke("donors").getAsLong(); }
        public String balance() { return invoke("balance").getAsString(); }
        public String donated(String donor) { return invoke("donated", donor).getAsString(); }
    }

    public final class DuelContract extends Contract {
        private DuelContract(Info info) { super(info); }
        public void take(long count) { invoke("take", Long.toString(count)); }
        public String turn() { return invoke("turn").getAsString(); }
        public String winner() { return invoke("winner").getAsString(); }
        public long remaining() { return invoke("remaining").getAsLong(); }
    }

    public final class DutchsaleContract extends Contract {
        private DutchsaleContract(Info info) { super(info); }
        public String buy(String maximum) { return invoke("buy", maximum).getAsString(); }
        public boolean sold() { return invoke("sold").getAsBoolean(); }
        public String buyer() { return invoke("buyer").getAsString(); }
        public String price() { return invoke("price").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
    }

    public final class EarnestContract extends Contract {
        private EarnestContract(Info info) { super(info); }
        public void cancel() { invoke("cancel"); }
        public long status() { return invoke("status").getAsLong(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void forfeit() { invoke("forfeit"); }
        public void reserve() { invoke("reserve"); }
        public void complete() { invoke("complete"); }
        public Instant deadline() { return Instant.parse(invoke("deadline").getAsString()); }
    }

    public final class EndorsementsContract extends Contract {
        private EndorsementsContract(Info info) { super(info); }
        public void endorse(String target, String skill) { invoke("endorse", target, skill); }
        public void retract(String target, String skill) { invoke("retract", target, skill); }
        public long support(String target, String skill) { return invoke("support", target, skill).getAsLong(); }
        public boolean endorsed(String user, String target, String skill) { return invoke("endorsed", user, target, skill).getAsBoolean(); }
        public long available(String user) { return invoke("available", user).getAsLong(); }
    }

    public final class EnvelopeContract extends Contract {
        private EnvelopeContract(Info info) { super(info); }
        public void spend(long bucket, String to, String amount) { invoke("spend", Long.toString(bucket), to, amount); }
        public String balance() { return invoke("balance").getAsString(); }
        public void allocate(long bucket, String amount) { invoke("allocate", Long.toString(bucket), amount); }
        public String allocated(long bucket) { return invoke("allocated", Long.toString(bucket)).getAsString(); }
        public void move_funds(long source, long target, String amount) { invoke("move_funds", Long.toString(source), Long.toString(target), amount); }
    }

    public final class EquipmentContract extends Contract {
        private EquipmentContract(Info info) { super(info); }
        public void offer(long id, String borrower) { invoke("offer", Long.toString(id), borrower); }
        public void accept(long id) { invoke("accept", Long.toString(id)); }
        public void cancel(long id) { invoke("cancel", Long.toString(id)); }
        public long status(long id) { return invoke("status", Long.toString(id)).getAsLong(); }
        public void inspect(long id, boolean retire) { invoke("inspect", Long.toString(id), Boolean.toString(retire)); }
        public String borrower(long id) { return invoke("borrower", Long.toString(id)).getAsString(); }
        public void handback(long id) { invoke("handback", Long.toString(id)); }
    }

    public final class ExamContract extends Contract {
        private ExamContract(Info info) { super(info); }
        public void start() { invoke("start"); }
        public String answer(String student) { return invoke("answer", student).getAsString(); }
        public void invite(String student) { invoke("invite", student); }
        public void submit(String reference) { invoke("submit", reference); }
        public Instant expires(String student) { return Instant.parse(invoke("expires", student).getAsString()); }
        public boolean submitted(String student) { return invoke("submitted", student).getAsBoolean(); }
    }

    public final class FeedContract extends Contract {
        private FeedContract(Info info) { super(info); }
        public boolean fresh() { return invoke("fresh").getAsBoolean(); }
        public long latest() { return invoke("latest").getAsLong(); }
        public void publish(long sequence, long value) { invoke("publish", Long.toString(sequence), Long.toString(value)); }
        public long sequence() { return invoke("sequence").getAsLong(); }
    }

    public final class FindingContract extends Contract {
        private FindingContract(Info info) { super(info); }
        public long remedy(String issue, String evidence) { return invoke("remedy", issue, evidence).getAsLong(); }
        public void report(String issue) { invoke("report", issue); }
        public void review(String issue, long revision, boolean close) { invoke("review", issue, Long.toString(revision), Boolean.toString(close)); }
        public long status(String issue) { return invoke("status", issue).getAsLong(); }
        public String evidence(String issue, long revision) { return invoke("evidence", issue, Long.toString(revision)).getAsString(); }
        public long revisions(String issue) { return invoke("revisions", issue).getAsLong(); }
        public long outstanding() { return invoke("outstanding").getAsLong(); }
    }

    public final class FollowsContract extends Contract {
        private FollowsContract(Info info) { super(info); }
        public void block(String follower) { invoke("block", follower); }
        public void follow(String target) { invoke("follow", target); }
        public boolean blocked(String user, String follower) { return invoke("blocked", user, follower).getAsBoolean(); }
        public void unblock(String follower) { invoke("unblock", follower); }
        public void unfollow(String target) { invoke("unfollow", target); }
        public long followers(String target) { return invoke("followers", target).getAsLong(); }
        public boolean following(String user, String target) { return invoke("following", user, target).getAsBoolean(); }
    }

    public final class ForumContract extends Contract {
        private ForumContract(Info info) { super(info); }
        public long ask(String reference) { return invoke("ask", reference).getAsLong(); }
        public long reply(long id, String reference) { return invoke("reply", Long.toString(id), reference).getAsLong(); }
        public void accept(long id, long index) { invoke("accept", Long.toString(id), Long.toString(index)); }
        public String answer(long id, long index) { return invoke("answer", Long.toString(id), Long.toString(index)).getAsString(); }
        public long replies(long id) { return invoke("replies", Long.toString(id)).getAsLong(); }
        public long accepted(long id) { return invoke("accepted", Long.toString(id)).getAsLong(); }
        public String question(long id) { return invoke("question", Long.toString(id)).getAsString(); }
    }

    public final class ForwardingContract extends Contract {
        private ForwardingContract(Info info) { super(info); }
        public void pay(long order, String expected, String amount) { invoke("pay", Long.toString(order), expected, amount); }
        public String paid(String payer, long order) { return invoke("paid", payer, Long.toString(order)).getAsString(); }
        public void accept() { invoke("accept"); }
        public String balance() { return invoke("balance").getAsString(); }
        public void nominate(String next) { invoke("nominate", next); }
        public String recipient() { return invoke("recipient").getAsString(); }
    }

    public final class FusionContract extends Contract {
        private FusionContract(Info info) { super(info); }
        public void craft(long tier) { invoke("craft", Long.toString(tier)); }
        public void grant(String player, long quantity) { invoke("grant", player, Long.toString(quantity)); }
        public long balance(String player, long tier) { return invoke("balance", player, Long.toString(tier)).getAsLong(); }
        public void salvage(long tier) { invoke("salvage", Long.toString(tier)); }
    }

    public final class GoalvaultContract extends Contract {
        private GoalvaultContract(Info info) { super(info); }
        public String balance() { return invoke("balance").getAsString(); }
        public void collect() { invoke("collect"); }
        public void deposit(String amount) { invoke("deposit", amount); }
        public String missing() { return invoke("missing").getAsString(); }
    }

    public final class GradebookContract extends Contract {
        private GradebookContract(Info info) { super(info); }
        public void grade(String student, long task, long points) { invoke("grade", student, Long.toString(task), Long.toString(points)); }
        public long score(String student, long task) { return invoke("score", student, Long.toString(task)).getAsLong(); }
        public long graded(String student) { return invoke("graded", student).getAsLong(); }
        public long average(String student) { return invoke("average", student).getAsLong(); }
    }

    public final class GroupbuyContract extends Contract {
        private GroupbuyContract(Info info) { super(info); }
        public void refund() { invoke("refund"); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public void reserve() { invoke("reserve"); }
        public boolean complete() { return invoke("complete").getAsBoolean(); }
        public long quantity() { return invoke("quantity").getAsLong(); }
        public boolean reserved(String user) { return invoke("reserved", user).getAsBoolean(); }
    }

    public final class GroupentryContract extends Contract {
        private GroupentryContract(Info info) { super(info); }
        public long free() { return invoke("free").getAsLong(); }
        public void admit(String leader, long places) { invoke("admit", leader, Long.toString(places)); }
        public void issue(String leader, long places) { invoke("issue", leader, Long.toString(places)); }
        public void release(String leader, long places) { invoke("release", leader, Long.toString(places)); }
        public long admitted() { return invoke("admitted").getAsLong(); }
        public long remaining(String leader) { return invoke("remaining", leader).getAsLong(); }
    }

    public final class GuardianContract extends Contract {
        private GuardianContract(Info info) { super(info); }
        public void send(String amount, String to) { invoke("send", amount, to); }
        public boolean armed() { return invoke("armed").getAsBoolean(); }
        public void rearm() { invoke("rearm"); }
        public void freeze() { invoke("freeze"); }
        public boolean frozen() { return invoke("frozen").getAsBoolean(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void deposit(String amount) { invoke("deposit", amount); }
    }

    public final class GuestbookContract extends Contract {
        private GuestbookContract(Info info) { super(info); }
        public void write(String reference) { invoke("write", reference); }
        public String author(long id) { return invoke("author", Long.toString(id)).getAsString(); }
        public void review(String user, String reference, boolean accept) { invoke("review", user, reference, Boolean.toString(accept)); }
        public long entries() { return invoke("entries").getAsLong(); }
        public boolean pending(String user) { return invoke("pending", user).getAsBoolean(); }
        public void withdraw() { invoke("withdraw"); }
        public String published(long id) { return invoke("published", Long.toString(id)).getAsString(); }
    }

    public final class HandoverContract extends Contract {
        private HandoverContract(Info info) { super(info); }
        public void accept() { invoke("accept"); }
        public void cancel() { invoke("cancel"); }
        public void nominate(String to) { invoke("nominate", to); }
        public String nominated() { return invoke("nominated").getAsString(); }
        public String controller() { return invoke("controller").getAsString(); }
    }

    public final class HeartbeatContract extends Contract {
        private HeartbeatContract(Info info) { super(info); }
        public void ping() { invoke("ping"); }
        public boolean alive() { return invoke("alive").getAsBoolean(); }
        public void report() { invoke("report"); }
        public long outages() { return invoke("outages").getAsLong(); }
    }

    public final class HelpdeskContract extends Contract {
        private HelpdeskContract(Info info) { super(info); }
        public long file(String reference) { return invoke("file", reference).getAsLong(); }
        public boolean late(long id) { return invoke("late", Long.toString(id)).getAsBoolean(); }
        public void answer(long id, String response) { invoke("answer", Long.toString(id), response); }
        public String ticket(long id) { return invoke("ticket", Long.toString(id)).getAsString(); }
        public String response(long id) { return invoke("response", Long.toString(id)).getAsString(); }
        public Instant deadline_at(long id) { return Instant.parse(invoke("deadline_at", Long.toString(id)).getAsString()); }
    }

    public final class InheritanceContract extends Contract {
        private InheritanceContract(Info info) { super(info); }
        public void send(String amount, String to) { invoke("send", amount, to); }
        public String balance() { return invoke("balance").getAsString(); }
        public void deposit(String amount) { invoke("deposit", amount); }
        public void inherit() { invoke("inherit"); }
        public Instant deadline() { return Instant.parse(invoke("deadline").getAsString()); }
        public void heartbeat() { invoke("heartbeat"); }
    }

    public final class InspectionContract extends Contract {
        private InspectionContract(Info info) { super(info); }
        public long faults() { return invoke("faults").getAsLong(); }
        public boolean passed() { return invoke("passed").getAsBoolean(); }
        public boolean tested(String serial) { return invoke("tested", serial).getAsBoolean(); }
        public void inspect(String serial, boolean good) { invoke("inspect", serial, Boolean.toString(good)); }
        public boolean outcome(String serial) { return invoke("outcome", serial).getAsBoolean(); }
        public void configure(long tolerated) { invoke("configure", Long.toString(tolerated)); }
        public long inspected() { return invoke("inspected").getAsLong(); }
    }

    public final class InspectionpayContract extends Contract {
        private InspectionpayContract(Info info) { super(info); }
        public void fund() { invoke("fund"); }
        public boolean closed() { return invoke("closed").getAsBoolean(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void decline() { invoke("decline"); }
        public void release() { invoke("release"); }
        public Instant deadline() { return Instant.parse(invoke("deadline").getAsString()); }
    }

    public final class InstallmentContract extends Contract {
        private InstallmentContract(Info info) { super(info); }
        public void fund() { invoke("fund"); }
        public String paid() { return invoke("paid").getAsString(); }
        public String claim() { return invoke("claim").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public String available() { return invoke("available").getAsString(); }
    }

    public final class JournalContract extends Contract {
        private JournalContract(Info info) { super(info); }
        public void seal() { invoke("seal"); }
        public long size() { return invoke("size").getAsLong(); }
        public String entry(long id) { return invoke("entry", Long.toString(id)).getAsString(); }
        public long append(String value) { return invoke("append", value).getAsLong(); }
        public boolean sealed_() { return invoke("sealed").getAsBoolean(); }
    }

    public final class LeaderboardContract extends Contract {
        private LeaderboardContract(Info info) { super(info); }
        public long best(String player) { return invoke("best", player).getAsLong(); }
        public Instant closes() { return Instant.parse(invoke("closes").getAsString()); }
        public String leader() { return invoke("leader").getAsString(); }
        public void submit(String player, long points) { invoke("submit", player, Long.toString(points)); }
        public long highscore() { return invoke("highscore").getAsLong(); }
    }

    public final class LeaseContract extends Contract {
        private LeaseContract(Info info) { super(info); }
        public boolean active() { return invoke("active").getAsBoolean(); }
        public long ticket() { return invoke("ticket").getAsLong(); }
        public long acquire() { return invoke("acquire").getAsLong(); }
        public void release(long ticket) { invoke("release", Long.toString(ticket)); }
    }

    public final class LeavebankContract extends Contract {
        private LeavebankContract(Info info) { super(info); }
        public void cancel() { invoke("cancel"); }
        public void credit(String worker, long days) { invoke("credit", worker, Long.toString(days)); }
        public void decide(String worker, boolean approve) { invoke("decide", worker, Boolean.toString(approve)); }
        public long pending(String worker) { return invoke("pending", worker).getAsLong(); }
        public void request(long days) { invoke("request", Long.toString(days)); }
        public long available(String worker) { return invoke("available", worker).getAsLong(); }
    }

    public final class LegalholdContract extends Contract {
        private LegalholdContract(Info info) { super(info); }
        public boolean held(String document, String case_id) { return invoke("held", document, case_id).getAsBoolean(); }
        public void hold(String document, String case_id) { invoke("hold", document, case_id); }
        public long holds(String document) { return invoke("holds", document).getAsLong(); }
        public void retire(String document) { invoke("retire", document); }
        public void release(String document, String case_id) { invoke("release", document, case_id); }
        public boolean retired(String document) { return invoke("retired", document).getAsBoolean(); }
        public void register(String document) { invoke("register", document); }
    }

    public final class LimitbookContract extends Contract {
        private LimitbookContract(Info info) { super(info); }
        public void fill(String seller, long quantity, String price) { invoke("fill", seller, Long.toString(quantity), price); }
        public void issue(String to, long units) { invoke("issue", to, Long.toString(units)); }
        public String price(String seller) { return invoke("price", seller).getAsString(); }
        public long units(String holder) { return invoke("units", holder).getAsLong(); }
        public void cancel() { invoke("cancel"); }
        public long listed(String seller) { return invoke("listed", seller).getAsLong(); }
        public void list_units(long units, String price) { invoke("list_units", Long.toString(units), price); }
    }

    public final class LiquiditypoolContract extends Contract {
        private LiquiditypoolContract(Info info) { super(info); }
        public long fee() { return invoke("fee").getAsLong(); }
        public String swap(boolean base_in, String amount, String min_output) { return invoke("swap", Boolean.toString(base_in), amount, min_output).getAsString(); }
        public String asset() { return invoke("asset").getAsString(); }
        public String supply() { return invoke("supply").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public String deposit(String max_base, String max_quote, String min_shares) { return invoke("deposit", max_base, max_quote, min_shares).getAsString(); }
        public String reserve() { return invoke("reserve").getAsString(); }
        public String withdraw(String shares, String min_base, String min_quote) { return invoke("withdraw", shares, min_base, min_quote).getAsString(); }
        public String quote_asset() { return invoke("quote_asset").getAsString(); }
        public String quote_reserve() { return invoke("quote_reserve").getAsString(); }
    }

    public final class LoyaltyContract extends Contract {
        private LoyaltyContract(Info info) { super(info); }
        public void stamp(String to, String order) { invoke("stamp", to, order); }
        public long redeem() { return invoke("redeem").getAsLong(); }
        public long stamps(String customer) { return invoke("stamps", customer).getAsLong(); }
        public long rewards(String customer) { return invoke("rewards", customer).getAsLong(); }
    }

    public final class MaintenanceContract extends Contract {
        private MaintenanceContract(Info info) { super(info); }
        public long hours() { return invoke("hours").getAsLong(); }
        public String record_(long id) { return invoke("record", Long.toString(id)).getAsString(); }
        public void operate(long hours) { invoke("operate", Long.toString(hours)); }
        public long service(long meter, String reference) { return invoke("service", Long.toString(meter), reference).getAsLong(); }
        public long services() { return invoke("services").getAsLong(); }
        public long intervalleft() { return invoke("intervalleft").getAsLong(); }
    }

    public final class MandateContract extends Contract {
        private MandateContract(Info info) { super(info); }
        public String scope() { return invoke("scope").getAsString(); }
        public void record_(String scope, String reference) { invoke("record", scope, reference); }
        public void revoke() { invoke("revoke"); }
        public boolean revoked() { return invoke("revoked").getAsBoolean(); }
        public boolean recorded(String reference) { return invoke("recorded", reference).getAsBoolean(); }
        public void authorize(String scope) { invoke("authorize", scope); }
        public long remaining() { return invoke("remaining").getAsLong(); }
    }

    public final class ManifestContract extends Contract {
        private ManifestContract(Info info) { super(info); }
        public void load(String reference) { invoke("load", reference); }
        public void seal() { invoke("seal"); }
        public long loaded() { return invoke("loaded").getAsLong(); }
        public boolean sealed_() { return invoke("sealed").getAsBoolean(); }
        public long status(String reference) { return invoke("status", reference).getAsLong(); }
        public void unload(String reference) { invoke("unload", reference); }
        public boolean complete() { return invoke("complete").getAsBoolean(); }
        public long unloaded() { return invoke("unloaded").getAsLong(); }
    }

    public final class MatchedContract extends Contract {
        private MatchedContract(Info info) { super(info); }
        public void donate(String amount) { invoke("donate", amount); }
        public String balance() { return invoke("balance").getAsString(); }
        public String matched() { return invoke("matched").getAsString(); }
        public void reclaim() { invoke("reclaim"); }
        public void sponsor(String amount) { invoke("sponsor", amount); }
        public Instant deadline() { return Instant.parse(invoke("deadline").getAsString()); }
    }

    public final class MediationContract extends Contract {
        private MediationContract(Info info) { super(info); }
        public void fund() { invoke("fund"); }
        public boolean closed() { return invoke("closed").getAsBoolean(); }
        public void settle(boolean release) { invoke("settle", Boolean.toString(release)); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant deadline() { return Instant.parse(invoke("deadline").getAsString()); }
        public boolean disputed() { return invoke("disputed").getAsBoolean(); }
        public void escalate() { invoke("escalate"); }
    }

    public final class MentorshipContract extends Contract {
        private MentorshipContract(Info info) { super(info); }
        public void accept(String student) { invoke("accept", student); }
        public String mentor(String student) { return invoke("mentor", student).getAsString(); }
        public void dismiss(String student) { invoke("dismiss", student); }
        public void request(String mentor) { invoke("request", mentor); }
        public void withdraw() { invoke("withdraw"); }
        public long available(String user) { return invoke("available", user).getAsLong(); }
        public boolean active_match(String student) { return invoke("active_match", student).getAsBoolean(); }
    }

    public final class MeteredContract extends Contract {
        private MeteredContract(Info info) { super(info); }
        public void buy(long quantity) { invoke("buy", Long.toString(quantity)); }
        public void charge(long reading) { invoke("charge", Long.toString(reading)); }
        public void refund() { invoke("refund"); }
        public String balance() { return invoke("balance").getAsString(); }
        public long consumed() { return invoke("consumed").getAsLong(); }
        public long authorized() { return invoke("authorized").getAsLong(); }
    }

    public final class MileageContract extends Contract {
        private MileageContract(Info info) { super(info); }
        public void offer(long meter) { invoke("offer", Long.toString(meter)); }
        public void accept(long meter) { invoke("accept", Long.toString(meter)); }
        public long excess() { return invoke("excess").getAsLong(); }
        public void report(long meter) { invoke("report", Long.toString(meter)); }
        public long closing() { return invoke("closing").getAsLong(); }
        public void confirm(long meter) { invoke("confirm", Long.toString(meter)); }
        public long opening() { return invoke("opening").getAsLong(); }
        public long distance() { return invoke("distance").getAsLong(); }
        public boolean finalized() { return invoke("finalized").getAsBoolean(); }
    }

    public final class MilestonesContract extends Contract {
        private MilestonesContract(Info info) { super(info); }
        public void fund() { invoke("fund"); }
        public boolean closed() { return invoke("closed").getAsBoolean(); }
        public void refund() { invoke("refund"); }
        public void review(long step, boolean accept) { invoke("review", Long.toString(step), Boolean.toString(accept)); }
        public void submit(long step) { invoke("submit", Long.toString(step)); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public boolean pending() { return invoke("pending").getAsBoolean(); }
        public long approved() { return invoke("approved").getAsLong(); }
    }

    public final class ModerationContract extends Contract {
        private ModerationContract(Info info) { super(info); }
        public void flag(String reference) { invoke("flag", reference); }
        public void rule(String reference, boolean hide) { invoke("rule", reference, Boolean.toString(hide)); }
        public boolean hidden(String reference) { return invoke("hidden", reference).getAsBoolean(); }
        public boolean decided(String reference) { return invoke("decided", reference).getAsBoolean(); }
        public long reports(String reference) { return invoke("reports", reference).getAsLong(); }
    }

    public final class MotionContract extends Contract {
        private MotionContract(Info info) { super(info); }
        public void decide(long id, boolean adopt) { invoke("decide", Long.toString(id), Boolean.toString(adopt)); }
        public long status(long id) { return invoke("status", Long.toString(id)).getAsLong(); }
        public long propose(String reference) { return invoke("propose", reference).getAsLong(); }
        public String sponsor(long id) { return invoke("sponsor", Long.toString(id)).getAsString(); }
        public void support(long id) { invoke("support", Long.toString(id)); }
        public String reference(long id) { return invoke("reference", Long.toString(id)).getAsString(); }
    }

    public final class NettingContract extends Contract {
        private NettingContract(Info info) { super(info); }
        public String due(String user) { return invoke("due", user).getAsString(); }
        public void post(String amount) { invoke("post", amount); }
        public void commit(String amount) { invoke("commit", amount); }
        public String settle() { return invoke("settle").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public String committed(String user) { return invoke("committed", user).getAsString(); }
        public boolean withdrawn(String user) { return invoke("withdrawn", user).getAsBoolean(); }
        public String collateral(String user) { return invoke("collateral", user).getAsString(); }
    }

    public final class NewsroomContract extends Contract {
        private NewsroomContract(Info info) { super(info); }
        public long correct(long id, long previous, String reference) { return invoke("correct", Long.toString(id), Long.toString(previous), reference).getAsLong(); }
        public String edition(long id, long revision) { return invoke("edition", Long.toString(id), Long.toString(revision)).getAsString(); }
        public long publish(String reference) { return invoke("publish", reference).getAsLong(); }
        public void retract(long id) { invoke("retract", Long.toString(id)); }
        public long revision(long id) { return invoke("revision", Long.toString(id)).getAsLong(); }
        public boolean retracted(long id) { return invoke("retracted", Long.toString(id)).getAsBoolean(); }
    }

    public final class OfficehoursContract extends Contract {
        private OfficehoursContract(Info info) { super(info); }
        public void book(long slot) { invoke("book", Long.toString(slot)); }
        public void cancel() { invoke("cancel"); }
        public Instant closes() { return Instant.parse(invoke("closes").getAsString()); }
        public boolean attended(String student) { return invoke("attended", student).getAsBoolean(); }
        public void complete(long slot) { invoke("complete", Long.toString(slot)); }
        public boolean reserved(long slot) { return invoke("reserved", Long.toString(slot)).getAsBoolean(); }
        public long appointment(String student) { return invoke("appointment", student).getAsLong(); }
    }

    public final class PayrollContract extends Contract {
        private PayrollContract(Info info) { super(info); }
        public String owed(String employee) { return invoke("owed", employee).getAsString(); }
        public String slip(String employee, long cycle) { return invoke("slip", employee, Long.toString(cycle)).getAsString(); }
        public void credit(String employee, long cycle, String amount) { invoke("credit", employee, Long.toString(cycle), amount); }
        public String balance() { return invoke("balance").getAsString(); }
        public String collect() { return invoke("collect").getAsString(); }
    }

    public final class PetitionContract extends Contract {
        private PetitionContract(Info info) { super(info); }
        public void sign() { invoke("sign"); }
        public boolean signed(String user) { return invoke("signed", user).getAsBoolean(); }
        public void unsign() { invoke("unsign"); }
        public void publish(String reference) { invoke("publish", reference); }
        public boolean reached() { return invoke("reached").getAsBoolean(); }
        public String reference() { return invoke("reference").getAsString(); }
        public long signatures() { return invoke("signatures").getAsLong(); }
    }

    public final class PlusoneContract extends Contract {
        private PlusoneContract(Info info) { super(info); }
        public void solo(String user) { invoke("solo", user); }
        public void admit(String user, String guest) { invoke("admit", user, guest); }
        public void clear() { invoke("clear"); }
        public void invite(String user) { invoke("invite", user); }
        public boolean invited(String user) { return invoke("invited", user).getAsBoolean(); }
        public boolean admitted(String user) { return invoke("admitted", user).getAsBoolean(); }
        public void nominate(String guest) { invoke("nominate", guest); }
        public String companion(String user) { return invoke("companion", user).getAsString(); }
    }

    public final class PreorderContract extends Contract {
        private PreorderContract(Info info) { super(info); }
        public void open() { invoke("open"); }
        public void cancel() { invoke("cancel"); }
        public long orders() { return invoke("orders").getAsLong(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void confirm() { invoke("confirm"); }
        public void reserve() { invoke("reserve"); }
        public boolean confirmed() { return invoke("confirmed").getAsBoolean(); }
    }

    public final class PrerequisiteContract extends Contract {
        private PrerequisiteContract(Info info) { super(info); }
        public long course(long prerequisite) { return invoke("course", Long.toString(prerequisite)).getAsLong(); }
        public void complete(String student, long id) { invoke("complete", student, Long.toString(id)); }
        public boolean eligible(String student, long id) { return invoke("eligible", student, Long.toString(id)).getAsBoolean(); }
        public long required(long id) { return invoke("required", Long.toString(id)).getAsLong(); }
        public boolean completed(String student, long id) { return invoke("completed", student, Long.toString(id)).getAsBoolean(); }
    }

    public final class ProcurementContract extends Contract {
        private ProcurementContract(Info info) { super(info); }
        public long price() { return invoke("price").getAsLong(); }
        public void quote(long price) { invoke("quote", Long.toString(price)); }
        public Instant closes() { return Instant.parse(invoke("closes").getAsString()); }
        public boolean awarded() { return invoke("awarded").getAsBoolean(); }
        public String supplier() { return invoke("supplier").getAsString(); }
    }

    public final class ProductionContract extends Contract {
        private ProductionContract(Info info) { super(info); }
        public long waste() { return invoke("waste").getAsLong(); }
        public void report(long units, long usable) { invoke("report", Long.toString(units), Long.toString(usable)); }
        public void review(long units, long usable, boolean accept) { invoke("review", Long.toString(units), Long.toString(usable), Boolean.toString(accept)); }
        public long pending() { return invoke("pending").getAsLong(); }
        public long approved() { return invoke("approved").getAsLong(); }
        public long proposed() { return invoke("proposed").getAsLong(); }
        public long unprocessed() { return invoke("unprocessed").getAsLong(); }
    }

    public final class QuestContract extends Contract {
        private QuestContract(Info info) { super(info); }
        public void claim() { invoke("claim"); }
        public void attest(String player, long objective) { invoke("attest", player, Long.toString(objective)); }
        public boolean claimed(String player) { return invoke("claimed", player).getAsBoolean(); }
        public long progress(String player) { return invoke("progress", player).getAsLong(); }
        public boolean completed(String player, long objective) { return invoke("completed", player, Long.toString(objective)).getAsBoolean(); }
    }

    public final class QuorumContract extends Contract {
        private QuorumContract(Info info) { super(info); }
        public boolean met() { return invoke("met").getAsBoolean(); }
        public void close() { invoke("close"); }
        public void enter() { invoke("enter"); }
        public void leave() { invoke("leave"); }
        public long start() { return invoke("start").getAsLong(); }
        public boolean present(String user) { return invoke("present", user).getAsBoolean(); }
        public long session() { return invoke("session").getAsLong(); }
        public long count_here() { return invoke("count_here").getAsLong(); }
    }

    public final class QuotaContract extends Contract {
        private QuotaContract(Info info) { super(info); }
        public long left(String user) { return invoke("left", user).getAsLong(); }
        public void charge(String user, long units) { invoke("charge", user, Long.toString(units)); }
    }

    public final class RailpassContract extends Contract {
        private RailpassContract(Info info) { super(info); }
        public void book(long start, long end) { invoke("book", Long.toString(start), Long.toString(end)); }
        public void close() { invoke("close"); }
        public long seats(long segment) { return invoke("seats", Long.toString(segment)).getAsLong(); }
        public boolean booked(String rider) { return invoke("booked", rider).getAsBoolean(); }
        public void cancel() { invoke("cancel"); }
        public boolean closed() { return invoke("closed").getAsBoolean(); }
    }

    public final class RatingsContract extends Contract {
        private RatingsContract(Info info) { super(info); }
        public void rate(String item, long stars) { invoke("rate", item, Long.toString(stars)); }
        public long score(String user, String item) { return invoke("score", user, item).getAsLong(); }
        public void permit(String user, String item) { invoke("permit", user, item); }
        public long average(String item) { return invoke("average", item).getAsLong(); }
        public long reviews(String item) { return invoke("reviews", item).getAsLong(); }
    }

    public final class RebateContract extends Contract {
        private RebateContract(Info info) { super(info); }
        public String pay(String amount) { return invoke("pay", amount).getAsString(); }
        public String spent(String user) { return invoke("spent", user).getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public boolean rewarded(String user) { return invoke("rewarded", user).getAsBoolean(); }
    }

    public final class RecallContract extends Contract {
        private RecallContract(Info info) { super(info); }
        public String reason() { return invoke("reason").getAsString(); }
        public void dismiss(String user) { invoke("dismiss", user); }
        public void inspect(String user, long quantity) { invoke("inspect", user, Long.toString(quantity)); }
        public void announce(String reason) { invoke("announce", reason); }
        public boolean recalled() { return invoke("recalled").getAsBoolean(); }
        public long reserved() { return invoke("reserved").getAsLong(); }
        public long returned(String user) { return invoke("returned", user).getAsLong(); }
        public long remaining() { return invoke("remaining").getAsLong(); }
        public void acknowledge(long quantity) { invoke("acknowledge", Long.toString(quantity)); }
    }

    public final class ReceiptContract extends Contract {
        private ReceiptContract(Info info) { super(info); }
        public void issue(String holder, long units) { invoke("issue", holder, Long.toString(units)); }
        public void cancel(long ticket) { invoke("cancel", Long.toString(ticket)); }
        public long ticket(String holder) { return invoke("ticket", holder).getAsLong(); }
        public long balance(String holder) { return invoke("balance", holder).getAsLong(); }
        public void confirm(String holder, long ticket, long units) { invoke("confirm", holder, Long.toString(ticket), Long.toString(units)); }
        public long pending(String holder) { return invoke("pending", holder).getAsLong(); }
        public long request(long units) { return invoke("request", Long.toString(units)).getAsLong(); }
        public long released() { return invoke("released").getAsLong(); }
        public void transfer(String to, long units) { invoke("transfer", to, Long.toString(units)); }
        public long unissued() { return invoke("unissued").getAsLong(); }
    }

    public final class RecordingContract extends Contract {
        private RecordingContract(Info info) { super(info); }
        public void approve(long version, String reference) { invoke("approve", Long.toString(version), reference); }
        public long propose(String reference) { return invoke("propose", reference).getAsLong(); }
        public void publish(long version) { invoke("publish", Long.toString(version)); }
        public long version() { return invoke("version").getAsLong(); }
        public boolean approved() { return invoke("approved").getAsBoolean(); }
        public boolean released() { return invoke("released").getAsBoolean(); }
        public void withdraw(long version, boolean speaker) { invoke("withdraw", Long.toString(version), Boolean.toString(speaker)); }
        public String reference() { return invoke("reference").getAsString(); }
    }

    public final class RecusalContract extends Contract {
        private RecusalContract(Info info) { super(info); }
        public void assign(String matter, String reviewer) { invoke("assign", matter, reviewer); }
        public void recuse(String matter) { invoke("recuse", matter); }
        public long status(String matter, String reviewer) { return invoke("status", matter, reviewer).getAsLong(); }
        public void submit(String matter, String opinion) { invoke("submit", matter, opinion); }
        public String opinion(String matter, String reviewer) { return invoke("opinion", matter, reviewer).getAsString(); }
        public long received(String matter) { return invoke("received", matter).getAsLong(); }
    }

    public final class RedemptionContract extends Contract {
        private RedemptionContract(Info info) { super(info); }
        public void void_(String serial) { invoke("void", serial); }
        public void issue(String serial, String to) { invoke("issue", serial, to); }
        public void redeem(String serial) { invoke("redeem", serial); }
        public long status(String serial) { return invoke("status", serial).getAsLong(); }
    }

    public final class ReferendumContract extends Contract {
        private ReferendumContract(Info info) { super(info); }
        public long no() { return invoke("no").getAsLong(); }
        public long yes() { return invoke("yes").getAsLong(); }
        public void vote(boolean support) { invoke("vote", Boolean.toString(support)); }
        public Instant closes() { return Instant.parse(invoke("closes").getAsString()); }
        public void enroll(String user) { invoke("enroll", user); }
        public boolean passed() { return invoke("passed").getAsBoolean(); }
        public boolean eligible(String user) { return invoke("eligible", user).getAsBoolean(); }
    }

    public final class ReimbursementContract extends Contract {
        private ReimbursementContract(Info info) { super(info); }
        public String cost(long receipt) { return invoke("cost", Long.toString(receipt)).getAsString(); }
        public void file(long receipt, String amount) { invoke("file", Long.toString(receipt), amount); }
        public void reject(long receipt) { invoke("reject", Long.toString(receipt)); }
        public long status(long receipt) { return invoke("status", Long.toString(receipt)).getAsLong(); }
        public void approve(long receipt) { invoke("approve", Long.toString(receipt)); }
        public String balance() { return invoke("balance").getAsString(); }
    }

    public final class RentalContract extends Contract {
        private RentalContract(Info info) { super(info); }
        public void lend(String to) { invoke("lend", to); }
        public String user() { return invoke("user").getAsString(); }
        public String title() { return invoke("title").getAsString(); }
        public boolean active() { return invoke("active").getAsBoolean(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public void transfer(String to) { invoke("transfer", to); }
        public void surrender() { invoke("surrender"); }
    }

    public final class ReservationContract extends Contract {
        private ReservationContract(Info info) { super(info); }
        public void hold(long slot) { invoke("hold", Long.toString(slot)); }
        public void cancel(long slot) { invoke("cancel", Long.toString(slot)); }
        public String holder(long slot) { return invoke("holder", Long.toString(slot)).getAsString(); }
        public void confirm(long slot, String user) { invoke("confirm", Long.toString(slot), user); }
        public Instant expires(long slot) { return Instant.parse(invoke("expires", Long.toString(slot)).getAsString()); }
        public boolean available(long slot) { return invoke("available", Long.toString(slot)).getAsBoolean(); }
        public boolean confirmed(long slot) { return invoke("confirmed", Long.toString(slot)).getAsBoolean(); }
    }

    public final class ReservevaultContract extends Contract {
        private ReservevaultContract(Info info) { super(info); }
        public void send(String amount, String to) { invoke("send", amount, to); }
        public String balance() { return invoke("balance").getAsString(); }
        public void deposit(String amount) { invoke("deposit", amount); }
        public Instant maturity() { return Instant.parse(invoke("maturity").getAsString()); }
        public String available() { return invoke("available").getAsString(); }
    }

    public final class RewardpoolContract extends Contract {
        private RewardpoolContract(Info info) { super(info); }
        public void claim() { invoke("claim"); }
        public void enroll(String user) { invoke("enroll", user); }
        public String balance() { return invoke("balance").getAsString(); }
        public boolean claimed(String user) { return invoke("claimed", user).getAsBoolean(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public void reclaim() { invoke("reclaim"); }
        public boolean eligible(String user) { return invoke("eligible", user).getAsBoolean(); }
    }

    public final class RoomplanContract extends Contract {
        private RoomplanContract(Info info) { super(info); }
        public void book(long room, long slot, String user) { invoke("book", Long.toString(room), Long.toString(slot), user); }
        public long room(String user, long slot) { return invoke("room", user, Long.toString(slot)).getAsLong(); }
        public void cancel(long room, long slot) { invoke("cancel", Long.toString(room), Long.toString(slot)); }
        public boolean occupied(long room, long slot) { return invoke("occupied", Long.toString(room), Long.toString(slot)).getAsBoolean(); }
        public void relocate(long room, long slot, long destination) { invoke("relocate", Long.toString(room), Long.toString(slot), Long.toString(destination)); }
        public String presenter(long room, long slot) { return invoke("presenter", Long.toString(room), Long.toString(slot)).getAsString(); }
    }

    public final class RotaContract extends Contract {
        private RotaContract(Info info) { super(info); }
        public long turn() { return invoke("turn").getAsLong(); }
        public void assign(String user) { invoke("assign", user); }
        public void finish() { invoke("finish"); }
        public String current() { return invoke("current").getAsString(); }
        public long completed(String user) { return invoke("completed", user).getAsLong(); }
    }

    public final class RoundupContract extends Contract {
        private RoundupContract(Info info) { super(info); }
        public void pay(String amount, String maximum) { invoke("pay", amount, maximum); }
        public String saved(String buyer) { return invoke("saved", buyer).getAsString(); }
        public String spent(String buyer) { return invoke("spent", buyer).getAsString(); }
    }

    public final class RoutingContract extends Contract {
        private RoutingContract(Info info) { super(info); }
        public void add(String to) { invoke("add", to); }
        public String assign(String job) { return invoke("assign", job).getAsString(); }
        public long cursor() { return invoke("cursor").getAsLong(); }
        public String destination(String job) { return invoke("destination", job).getAsString(); }
    }

    public final class RoyaltyContract extends Contract {
        private RoyaltyContract(Info info) { super(info); }
        public void buy(String seller, String amount) { invoke("buy", seller, amount); }
        public void list(String amount) { invoke("list", amount); }
        public String price() { return invoke("price").getAsString(); }
        public long sales() { return invoke("sales").getAsLong(); }
        public void cancel() { invoke("cancel"); }
        public String holder() { return invoke("holder").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
    }

    public final class SafelistContract extends Contract {
        private SafelistContract(Info info) { super(info); }
        public void send(String amount, String to) { invoke("send", amount, to); }
        public void allow(String to) { invoke("allow", to); }
        public void remove(String to) { invoke("remove", to); }
        public boolean allowed(String to) { return invoke("allowed", to).getAsBoolean(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void deposit(String amount) { invoke("deposit", amount); }
    }

    public final class SalaryContract extends Contract {
        private SalaryContract(Info info) { super(info); }
        public String paid() { return invoke("paid").getAsString(); }
        public void stop() { invoke("stop"); }
        public String claim() { return invoke("claim").getAsString(); }
        public void start() { invoke("start"); }
        public String earned() { return invoke("earned").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public boolean stopped() { return invoke("stopped").getAsBoolean(); }
        public String available() { return invoke("available").getAsString(); }
    }

    public final class SavingsclubContract extends Contract {
        private SavingsclubContract(Info info) { super(info); }
        public void join() { invoke("join"); }
        public void invite(String user) { invoke("invite", user); }
        public void refund() { invoke("refund"); }
        public void approve() { invoke("approve"); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public long members() { return invoke("members").getAsLong(); }
        public boolean released() { return invoke("released").getAsBoolean(); }
        public long approvals() { return invoke("approvals").getAsLong(); }
    }

    public final class ScholarshipContract extends Contract {
        private ScholarshipContract(Info info) { super(info); }
        public void apply(String reference) { invoke("apply", reference); }
        public void offer(String student) { invoke("offer", student); }
        public Instant closes() { return Instant.parse(invoke("closes").getAsString()); }
        public long status(String student) { return invoke("status", student).getAsLong(); }
        public void respond(boolean accept) { invoke("respond", Boolean.toString(accept)); }
        public String reference(String student) { return invoke("reference", student).getAsString(); }
        public long remaining() { return invoke("remaining").getAsLong(); }
    }

    public final class SeasonpassContract extends Contract {
        private SeasonpassContract(Info info) { super(info); }
        public void scan(long id, String user, long fixture) { invoke("scan", Long.toString(id), user, Long.toString(fixture)); }
        public boolean used(long id, long fixture) { return invoke("used", Long.toString(id), Long.toString(fixture)).getAsBoolean(); }
        public long issue(String user) { return invoke("issue", user).getAsLong(); }
        public String holder(long id) { return invoke("holder", Long.toString(id)).getAsString(); }
        public String entered(long id, long fixture) { return invoke("entered", Long.toString(id), Long.toString(fixture)).getAsString(); }
        public void transfer(long id, String to) { invoke("transfer", Long.toString(id), to); }
    }

    public final class SeatingContract extends Contract {
        private SeatingContract(Info info) { super(info); }
        public long seat(String user) { return invoke("seat", user).getAsLong(); }
        public void offer(String to) { invoke("offer", to); }
        public void accept(String from, long wanted) { invoke("accept", from, Long.toString(wanted)); }
        public void assign(String user, long seat) { invoke("assign", user, Long.toString(seat)); }
        public void cancel() { invoke("cancel"); }
        public void freeze() { invoke("freeze"); }
        public boolean frozen() { return invoke("frozen").getAsBoolean(); }
        public String holder(long seat) { return invoke("holder", Long.toString(seat)).getAsString(); }
    }

    public final class SecuredloanContract extends Contract {
        private SecuredloanContract(Info info) { super(info); }
        public Instant due() { return Instant.parse(invoke("due").getAsString()); }
        public void fund() { invoke("fund"); }
        public String asset() { return invoke("asset").getAsString(); }
        public String owner() { return invoke("owner").getAsString(); }
        public void repay() { invoke("repay"); }
        public void seize() { invoke("seize"); }
        public void borrow() { invoke("borrow"); }
        public void cancel() { invoke("cancel"); }
        public long status() { return invoke("status").getAsLong(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void collect() { invoke("collect"); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public String borrower() { return invoke("borrower").getAsString(); }
        public boolean collected() { return invoke("collected").getAsBoolean(); }
        public String principal() { return invoke("principal").getAsString(); }
        public String repayment() { return invoke("repayment").getAsString(); }
        public String collateral() { return invoke("collateral").getAsString(); }
        public String collectable() { return invoke("collectable").getAsString(); }
        public long interest_bps() { return invoke("interest_bps").getAsLong(); }
        public String collateral_asset() { return invoke("collateral_asset").getAsString(); }
        public String collateral_balance() { return invoke("collateral_balance").getAsString(); }
    }

    public final class ShiftsContract extends Contract {
        private ShiftsContract(Info info) { super(info); }
        public void lock(String shift) { invoke("lock", shift); }
        public void post(String shift) { invoke("post", shift); }
        public void leave(String shift) { invoke("leave", shift); }
        public boolean booked(String shift, String worker) { return invoke("booked", shift, worker).getAsBoolean(); }
        public long filled(String shift) { return invoke("filled", shift).getAsLong(); }
        public void join_shift(String shift) { invoke("join_shift", shift); }
    }

    public final class ShipmentContract extends Contract {
        private ShipmentContract(Info info) { super(info); }
        public void cancel(long id) { invoke("cancel", Long.toString(id)); }
        public void pickup(long id) { invoke("pickup", Long.toString(id)); }
        public long status(long id) { return invoke("status", Long.toString(id)).getAsLong(); }
        public String carrier(long id) { return invoke("carrier", Long.toString(id)).getAsString(); }
        public void receive(long id) { invoke("receive", Long.toString(id)); }
        public long dispatch(String carrier, String recipient) { return invoke("dispatch", carrier, recipient).getAsLong(); }
        public String recipient(long id) { return invoke("recipient", Long.toString(id)).getAsString(); }
    }

    public final class ShowcaseContract extends Contract {
        private ShowcaseContract(Info info) { super(info); }
        public void hide(String artist) { invoke("hide", artist); }
        public void submit(String reference) { invoke("submit", reference); }
        public void publish(String artist, String reference) { invoke("publish", artist, reference); }
        public long exhibits() { return invoke("exhibits").getAsLong(); }
        public boolean featured(String artist) { return invoke("featured", artist).getAsBoolean(); }
        public void withdraw() { invoke("withdraw"); }
        public String reference(String artist) { return invoke("reference", artist).getAsString(); }
    }

    public final class SinkingfundContract extends Contract {
        private SinkingfundContract(Info info) { super(info); }
        public void cancel(String project) { invoke("cancel", project); }
        public void approve(String project) { invoke("approve", project); }
        public String balance() { return invoke("balance").getAsString(); }
        public void collect(String project) { invoke("collect", project); }
        public void earmark(String project, String amount) { invoke("earmark", project, amount); }
        public boolean approved(String project) { return invoke("approved", project).getAsBoolean(); }
        public String allocated(String project) { return invoke("allocated", project).getAsString(); }
    }

    public final class SpeakerqueueContract extends Contract {
        private SpeakerqueueContract(Info info) { super(info); }
        public long ask(String question) { return invoke("ask", question).getAsLong(); }
        public long votes(long id) { return invoke("votes", Long.toString(id)).getAsLong(); }
        public void finish(long id) { invoke("finish", Long.toString(id)); }
        public void select(long id) { invoke("select", Long.toString(id)); }
        public long current() { return invoke("current").getAsLong(); }
        public void endorse(long id) { invoke("endorse", Long.toString(id)); }
        public String speaker(long id) { return invoke("speaker", Long.toString(id)).getAsString(); }
        public boolean answered(long id) { return invoke("answered", Long.toString(id)).getAsBoolean(); }
        public String question(long id) { return invoke("question", Long.toString(id)).getAsString(); }
    }

    public final class SponsorshipContract extends Contract {
        private SponsorshipContract(Info info) { super(info); }
        public void fund(String amount) { invoke("fund", amount); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public String payment(long order) { return invoke("payment", Long.toString(order)).getAsString(); }
        public void recover() { invoke("recover"); }
        public void authorize(long order, String amount) { invoke("authorize", Long.toString(order), amount); }
    }

    public final class StagecueContract extends Contract {
        private StagecueContract(Info info) { super(info); }
        public long cue(String performer) { return invoke("cue", performer).getAsLong(); }
        public Instant ended(long id) { return Instant.parse(invoke("ended", Long.toString(id)).getAsString()); }
        public void start(long id) { invoke("start", Long.toString(id)); }
        public void finish(long id, boolean forced) { invoke("finish", Long.toString(id), Boolean.toString(forced)); }
        public long status(long id) { return invoke("status", Long.toString(id)).getAsLong(); }
        public long current() { return invoke("current").getAsLong(); }
        public Instant started(long id) { return Instant.parse(invoke("started", Long.toString(id)).getAsString()); }
        public String performer(long id) { return invoke("performer", Long.toString(id)).getAsString(); }
    }

    public final class StaminaContract extends Contract {
        private StaminaContract(Info info) { super(info); }
        public void spend(long units) { invoke("spend", Long.toString(units)); }
        public long energy(String player) { return invoke("energy", player).getAsLong(); }
        public void enroll(String player) { invoke("enroll", player); }
    }

    public final class StockroomContract extends Contract {
        private StockroomContract(Info info) { super(info); }
        public long total(String sku) { return invoke("total", sku).getAsLong(); }
        public long quantity(String sku, long bin) { return invoke("quantity", sku, Long.toString(bin)).getAsLong(); }
        public void relocate(String sku, long source, long destination, long units) { invoke("relocate", sku, Long.toString(source), Long.toString(destination), Long.toString(units)); }
        public void reconcile(String sku, long bin, boolean arrival, long units) { invoke("reconcile", sku, Long.toString(bin), Boolean.toString(arrival), Long.toString(units)); }
    }

    public final class SubscriptionContract extends Contract {
        private SubscriptionContract(Info info) { super(info); }
        public void renew() { invoke("renew"); }
        public void topup(String amount) { invoke("topup", amount); }
        public boolean active() { return invoke("active").getAsBoolean(); }
        public void cancel() { invoke("cancel"); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public boolean canceled() { return invoke("canceled").getAsBoolean(); }
    }

    public final class SweepContract extends Contract {
        private SweepContract(Info info) { super(info); }
        public String excess() { return invoke("excess").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void deposit(String amount) { invoke("deposit", amount); }
        public String forward() { return invoke("forward").getAsString(); }
        public void withdraw(String amount) { invoke("withdraw", amount); }
    }

    public final class SyllabusContract extends Contract {
        private SyllabusContract(Info info) { super(info); }
        public String lesson(long id) { return invoke("lesson", Long.toString(id)).getAsString(); }
        public void review(String student, long id, boolean passed) { invoke("review", student, Long.toString(id), Boolean.toString(passed)); }
        public void submit(long id, String reference) { invoke("submit", Long.toString(id), reference); }
        public long publish(String reference) { return invoke("publish", reference).getAsLong(); }
        public long progress(String student) { return invoke("progress", student).getAsLong(); }
        public String submission(String student) { return invoke("submission", student).getAsString(); }
    }

    public final class TimebankContract extends Contract {
        private TimebankContract(Info info) { super(info); }
        public long open(String amount) { return invoke("open", amount).getAsLong(); }
        public String value(long ticket) { return invoke("value", Long.toString(ticket)).getAsString(); }
        public void assign(long ticket, String to) { invoke("assign", Long.toString(ticket), to); }
        public String holder(long ticket) { return invoke("holder", Long.toString(ticket)).getAsString(); }
        public void redeem(long ticket) { invoke("redeem", Long.toString(ticket)); }
        public String balance() { return invoke("balance").getAsString(); }
        public Instant maturity(long ticket) { return Instant.parse(invoke("maturity", Long.toString(ticket)).getAsString()); }
    }

    public final class TimedgateContract extends Contract {
        private TimedgateContract(Info info) { super(info); }
        public void open() { invoke("open"); }
        public void close() { invoke("close"); }
        public void enter(String guest) { invoke("enter", guest); }
        public boolean active() { return invoke("active").getAsBoolean(); }
        public Instant closes() { return Instant.parse(invoke("closes").getAsString()); }
        public void invite(String guest) { invoke("invite", guest); }
        public long arrived() { return invoke("arrived").getAsLong(); }
        public Instant checkin(String guest) { return Instant.parse(invoke("checkin", guest).getAsString()); }
    }

    public final class TimesheetContract extends Contract {
        private TimesheetContract(Info info) { super(info); }
        public void review(String worker, String day, boolean accept) { invoke("review", worker, day, Boolean.toString(accept)); }
        public long status(String worker, String day) { return invoke("status", worker, day).getAsLong(); }
        public void submit(String day, long minutes) { invoke("submit", day, Long.toString(minutes)); }
        public long minutes(String worker, String day) { return invoke("minutes", worker, day).getAsLong(); }
        public long approved(String worker) { return invoke("approved", worker).getAsLong(); }
    }

    public final class TippingContract extends Contract {
        private TippingContract(Info info) { super(info); }
        public void tip(String creator, String amount) { invoke("tip", creator, amount); }
        public String best(String creator) { return invoke("best", creator).getAsString(); }
        public String leader(String creator) { return invoke("leader", creator).getAsString(); }
        public String tipped(String creator) { return invoke("tipped", creator).getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
    }

    public final class VaultsharesContract extends Contract {
        private VaultsharesContract(Info info) { super(info); }
        public void mint(String amount) { invoke("mint", amount); }
        public void redeem(String amount) { invoke("redeem", amount); }
        public String shares(String user) { return invoke("shares", user).getAsString(); }
        public String supply() { return invoke("supply").getAsString(); }
        public String balance() { return invoke("balance").getAsString(); }
        public void transfer(String to, String amount) { invoke("transfer", to, amount); }
    }

    public final class VetoContract extends Contract {
        private VetoContract(Info info) { super(info); }
        public void block() { invoke("block"); }
        public boolean blocked() { return invoke("blocked").getAsBoolean(); }
        public Instant expires() { return Instant.parse(invoke("expires").getAsString()); }
        public void publish(String reference) { invoke("publish", reference); }
        public boolean effective() { return invoke("effective").getAsBoolean(); }
        public String reference() { return invoke("reference").getAsString(); }
    }

    public final class VoucherbookContract extends Contract {
        private VoucherbookContract(Info info) { super(info); }
        public void issue(String to, long units) { invoke("issue", to, Long.toString(units)); }
        public void spend(String receipt, long units) { invoke("spend", receipt, Long.toString(units)); }
        public long balance(String holder) { return invoke("balance", holder).getAsLong(); }
        public long redeemed(String holder, String receipt) { return invoke("redeemed", holder, receipt).getAsLong(); }
    }

    public final class WaitlistContract extends Contract {
        private WaitlistContract(Info info) { super(info); }
        public String front() { return invoke("front").getAsString(); }
        public String serve() { return invoke("serve").getAsString(); }
        public boolean queued(String user) { return invoke("queued", user).getAsBoolean(); }
        public long enqueue() { return invoke("enqueue").getAsLong(); }
        public long waiting() { return invoke("waiting").getAsLong(); }
    }

    public final class WarrantyContract extends Contract {
        private WarrantyContract(Info info) { super(info); }
        public void file(String serial, String reference) { invoke("file", serial, reference); }
        public boolean covered(String serial) { return invoke("covered", serial).getAsBoolean(); }
        public Instant expires(String serial) { return Instant.parse(invoke("expires", serial).getAsString()); }
        public boolean pending(String serial) { return invoke("pending", serial).getAsBoolean(); }
        public void resolve(String serial, String reference, boolean repaired) { invoke("resolve", serial, reference, Boolean.toString(repaired)); }
        public void register(String serial, String holder) { invoke("register", serial, holder); }
        public String reference(String serial) { return invoke("reference", serial).getAsString(); }
        public long remaining(String serial) { return invoke("remaining", serial).getAsLong(); }
    }

    public final class WitnessContract extends Contract {
        private WitnessContract(Info info) { super(info); }
        public void attest(long id, String reference) { invoke("attest", Long.toString(id), reference); }
        public void confirm(long id) { invoke("confirm", Long.toString(id)); }
        public long declare(String reference) { return invoke("declare", reference).getAsLong(); }
        public boolean confirmed(long id) { return invoke("confirmed", Long.toString(id)).getAsBoolean(); }
        public String statement(long id) { return invoke("statement", Long.toString(id)).getAsString(); }
        public boolean witnessed(long id) { return invoke("witnessed", Long.toString(id)).getAsBoolean(); }
    }

    public final class WorkshopContract extends Contract {
        private WorkshopContract(Info info) { super(info); }
        public void join() { invoke("join"); }
        public void open() { invoke("open"); }
        public void leave() { invoke("leave"); }
        public void invite(String user) { invoke("invite", user); }
        public long enrolled() { return invoke("enrolled").getAsLong(); }
        public boolean confirmed() { return invoke("confirmed").getAsBoolean(); }
        public Instant countdown() { return Instant.parse(invoke("countdown").getAsString()); }
        public boolean registered(String user) { return invoke("registered", user).getAsBoolean(); }
    }

    public final class WristbandContract extends Contract {
        private WristbandContract(Info info) { super(info); }
        public void scan(String user, boolean entering) { invoke("scan", user, Boolean.toString(entering)); }
        public void issue(String user) { invoke("issue", user); }
        public boolean inside(String user) { return invoke("inside", user).getAsBoolean(); }
        public void retire(String user) { invoke("retire", user); }
        public long visits(String user) { return invoke("visits", user).getAsLong(); }
        public boolean retired(String user) { return invoke("retired", user).getAsBoolean(); }
        public long occupancy() { return invoke("occupancy").getAsLong(); }
    }
// END CDC instances

}
