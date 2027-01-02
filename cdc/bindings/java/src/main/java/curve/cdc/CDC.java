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
            case "agenda",
                "airdrop",
                "allowancewallet",
                "atomictrade",
                "attendance",
                "auction",
                "authorship",
                "batchcredit",
                "bond",
                "bonding",
                "bookkeeping",
                "bookloan",
                "bounty",
                "bundle",
                "buyback",
                "calibration",
                "capped",
                "changeorder",
                "checkpoint",
                "circle",
                "circuit",
                "classroom",
                "clawback",
                "cliffvesting",
                "coldchain",
                "collection",
                "consent",
                "cooldown",
                "council",
                "debate",
                "delegation",
                "directory",
                "donationbox",
                "duel",
                "dutchsale",
                "earnest",
                "endorsements",
                "envelope",
                "equipment",
                "exam",
                "feed",
                "finding",
                "follows",
                "forum",
                "forwarding",
                "fusion",
                "goalvault",
                "gradebook",
                "groupbuy",
                "groupentry",
                "guardian",
                "guestbook",
                "handover",
                "heartbeat",
                "helpdesk",
                "inheritance",
                "inspection",
                "inspectionpay",
                "installment",
                "journal",
                "leaderboard",
                "lease",
                "leavebank",
                "legalhold",
                "limitbook",
                "liquiditypool",
                "loyalty",
                "maintenance",
                "mandate",
                "manifest",
                "matched",
                "mediation",
                "mentorship",
                "metered",
                "mileage",
                "milestones",
                "moderation",
                "motion",
                "netting",
                "newsroom",
                "officehours",
                "payroll",
                "petition",
                "plusone",
                "preorder",
                "prerequisite",
                "procurement",
                "production",
                "quest",
                "quorum",
                "quota",
                "railpass",
                "ratings",
                "rebate",
                "recall",
                "receipt",
                "recording",
                "recusal",
                "redemption",
                "referendum",
                "reimbursement",
                "rental",
                "reservation",
                "reservevault",
                "rewardpool",
                "roomplan",
                "rota",
                "roundup",
                "routing",
                "royalty",
                "safelist",
                "salary",
                "savingsclub",
                "scholarship",
                "seasonpass",
                "seating",
                "securedloan",
                "shifts",
                "shipment",
                "showcase",
                "sinkingfund",
                "speakerqueue",
                "sponsorship",
                "stagecue",
                "stamina",
                "stockroom",
                "subscription",
                "sweep",
                "syllabus",
                "timebank",
                "timedgate",
                "timesheet",
                "tipping",
                "vaultshares",
                "veto",
                "voucherbook",
                "waitlist",
                "warranty",
                "witness",
                "workshop",
                "wristband" -> new Contract(info);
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
    public Contract agenda(String name, int capacity) {
        return new Contract(create("agenda", name, Map.of("capacity", capacity)));
    }
    public Contract airdrop(String name, int capacity, String duration) {
        return new Contract(create("airdrop", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract allowancewallet(String name, String beneficiary, String amount, String duration) {
        return new Contract(create("allowancewallet", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public Contract atomictrade(String name, String beneficiary, String quote, String amount, String goal, String duration) {
        return new Contract(create("atomictrade", name, Map.of("beneficiary", beneficiary, "quote", quote, "amount", amount, "goal", goal, "duration", duration)));
    }
    public Contract attendance(String name, int capacity) {
        return new Contract(create("attendance", name, Map.of("capacity", capacity)));
    }
    public Contract auction(String name, String amount, String duration) {
        return new Contract(create("auction", name, Map.of("amount", amount, "duration", duration)));
    }
    public Contract authorship(String name) {
        return new Contract(create("authorship", name, Map.of()));
    }
    public Contract batchcredit(String name, String duration) {
        return new Contract(create("batchcredit", name, Map.of("duration", duration)));
    }
    public Contract bond(String name, String seller, String beneficiary, String amount, String duration) {
        return new Contract(create("bond", name, Map.of("seller", seller, "beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public Contract bonding(String name, String amount, int capacity) {
        return new Contract(create("bonding", name, Map.of("amount", amount, "capacity", capacity)));
    }
    public Contract bookkeeping(String name, int capacity) {
        return new Contract(create("bookkeeping", name, Map.of("capacity", capacity)));
    }
    public Contract bookloan(String name, int capacity, String duration) {
        return new Contract(create("bookloan", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract bounty(String name, String amount, String duration) {
        return new Contract(create("bounty", name, Map.of("amount", amount, "duration", duration)));
    }
    public Contract bundle(String name, int capacity) {
        return new Contract(create("bundle", name, Map.of("capacity", capacity)));
    }
    public Contract buyback(String name, String amount) {
        return new Contract(create("buyback", name, Map.of("amount", amount)));
    }
    public Contract calibration(String name, int capacity, String duration) {
        return new Contract(create("calibration", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract capped(String name, int capacity) {
        return new Contract(create("capped", name, Map.of("capacity", capacity)));
    }
    public Contract changeorder(String name, String beneficiary, int capacity) {
        return new Contract(create("changeorder", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract checkpoint(String name, int capacity) {
        return new Contract(create("checkpoint", name, Map.of("capacity", capacity)));
    }
    public Contract circle(String name, int capacity) {
        return new Contract(create("circle", name, Map.of("capacity", capacity)));
    }
    public Contract circuit(String name, String beneficiary, String duration) {
        return new Contract(create("circuit", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract classroom(String name, int capacity) {
        return new Contract(create("classroom", name, Map.of("capacity", capacity)));
    }
    public Contract clawback(String name, String beneficiary, String duration) {
        return new Contract(create("clawback", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract cliffvesting(String name, String beneficiary, String amount, String duration, String cliff) {
        return new Contract(create("cliffvesting", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration, "cliff", cliff)));
    }
    public Contract coldchain(String name, String beneficiary, int capacity) {
        return new Contract(create("coldchain", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract collection(String name, int capacity) {
        return new Contract(create("collection", name, Map.of("capacity", capacity)));
    }
    public Contract consent(String name, String duration) {
        return new Contract(create("consent", name, Map.of("duration", duration)));
    }
    public Contract cooldown(String name, String duration) {
        return new Contract(create("cooldown", name, Map.of("duration", duration)));
    }
    public Contract council(String name, int capacity) {
        return new Contract(create("council", name, Map.of("capacity", capacity)));
    }
    public Contract debate(String name, String beneficiary, int capacity) {
        return new Contract(create("debate", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract delegation(String name) {
        return new Contract(create("delegation", name, Map.of()));
    }
    public Contract directory(String name) {
        return new Contract(create("directory", name, Map.of()));
    }
    public Contract donationbox(String name) {
        return new Contract(create("donationbox", name, Map.of()));
    }
    public Contract duel(String name, String beneficiary, int capacity) {
        return new Contract(create("duel", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract dutchsale(String name, String goal, String amount, String duration) {
        return new Contract(create("dutchsale", name, Map.of("goal", goal, "amount", amount, "duration", duration)));
    }
    public Contract earnest(String name, String seller, String amount, String goal, String duration) {
        return new Contract(create("earnest", name, Map.of("seller", seller, "amount", amount, "goal", goal, "duration", duration)));
    }
    public Contract endorsements(String name, int capacity) {
        return new Contract(create("endorsements", name, Map.of("capacity", capacity)));
    }
    public Contract envelope(String name, int capacity) {
        return new Contract(create("envelope", name, Map.of("capacity", capacity)));
    }
    public Contract equipment(String name, int capacity) {
        return new Contract(create("equipment", name, Map.of("capacity", capacity)));
    }
    public Contract exam(String name, String duration) {
        return new Contract(create("exam", name, Map.of("duration", duration)));
    }
    public Contract feed(String name, String duration) {
        return new Contract(create("feed", name, Map.of("duration", duration)));
    }
    public Contract finding(String name, String beneficiary) {
        return new Contract(create("finding", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract follows(String name) {
        return new Contract(create("follows", name, Map.of()));
    }
    public Contract forum(String name) {
        return new Contract(create("forum", name, Map.of()));
    }
    public Contract forwarding(String name, String beneficiary) {
        return new Contract(create("forwarding", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract fusion(String name, int capacity) {
        return new Contract(create("fusion", name, Map.of("capacity", capacity)));
    }
    public Contract goalvault(String name, String goal) {
        return new Contract(create("goalvault", name, Map.of("goal", goal)));
    }
    public Contract gradebook(String name, int capacity) {
        return new Contract(create("gradebook", name, Map.of("capacity", capacity)));
    }
    public Contract groupbuy(String name, String amount, int capacity, String duration) {
        return new Contract(create("groupbuy", name, Map.of("amount", amount, "capacity", capacity, "duration", duration)));
    }
    public Contract groupentry(String name, String beneficiary, int capacity) {
        return new Contract(create("groupentry", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract guardian(String name, String beneficiary, String duration) {
        return new Contract(create("guardian", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract guestbook(String name) {
        return new Contract(create("guestbook", name, Map.of()));
    }
    public Contract handover(String name, String duration) {
        return new Contract(create("handover", name, Map.of("duration", duration)));
    }
    public Contract heartbeat(String name, String duration) {
        return new Contract(create("heartbeat", name, Map.of("duration", duration)));
    }
    public Contract helpdesk(String name, String beneficiary, String duration) {
        return new Contract(create("helpdesk", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract inheritance(String name, String beneficiary, String duration) {
        return new Contract(create("inheritance", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract inspection(String name, String beneficiary, int capacity) {
        return new Contract(create("inspection", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract inspectionpay(String name, String seller, String amount, String duration) {
        return new Contract(create("inspectionpay", name, Map.of("seller", seller, "amount", amount, "duration", duration)));
    }
    public Contract installment(String name, String beneficiary, String amount, int capacity, String duration) {
        return new Contract(create("installment", name, Map.of("beneficiary", beneficiary, "amount", amount, "capacity", capacity, "duration", duration)));
    }
    public Contract journal(String name) {
        return new Contract(create("journal", name, Map.of()));
    }
    public Contract leaderboard(String name, String duration) {
        return new Contract(create("leaderboard", name, Map.of("duration", duration)));
    }
    public Contract lease(String name, String duration) {
        return new Contract(create("lease", name, Map.of("duration", duration)));
    }
    public Contract leavebank(String name) {
        return new Contract(create("leavebank", name, Map.of()));
    }
    public Contract legalhold(String name, String beneficiary) {
        return new Contract(create("legalhold", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract limitbook(String name, int capacity) {
        return new Contract(create("limitbook", name, Map.of("capacity", capacity)));
    }
    public Contract liquiditypool(String name, String quote, int fee) {
        return new Contract(create("liquiditypool", name, Map.of("quote", quote, "fee", fee)));
    }
    public Contract loyalty(String name, int capacity) {
        return new Contract(create("loyalty", name, Map.of("capacity", capacity)));
    }
    public Contract maintenance(String name, String beneficiary, int capacity) {
        return new Contract(create("maintenance", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract mandate(String name, String beneficiary, int capacity) {
        return new Contract(create("mandate", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract manifest(String name, String beneficiary) {
        return new Contract(create("manifest", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract matched(String name, String beneficiary, String duration) {
        return new Contract(create("matched", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract mediation(String name, String seller, String beneficiary, String amount, String duration) {
        return new Contract(create("mediation", name, Map.of("seller", seller, "beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public Contract mentorship(String name, int capacity) {
        return new Contract(create("mentorship", name, Map.of("capacity", capacity)));
    }
    public Contract metered(String name, String beneficiary, String amount) {
        return new Contract(create("metered", name, Map.of("beneficiary", beneficiary, "amount", amount)));
    }
    public Contract mileage(String name, String beneficiary, int capacity) {
        return new Contract(create("mileage", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract milestones(String name, String seller, String amount, int capacity, String duration) {
        return new Contract(create("milestones", name, Map.of("seller", seller, "amount", amount, "capacity", capacity, "duration", duration)));
    }
    public Contract moderation(String name, int capacity) {
        return new Contract(create("moderation", name, Map.of("capacity", capacity)));
    }
    public Contract motion(String name) {
        return new Contract(create("motion", name, Map.of()));
    }
    public Contract netting(String name, String beneficiary, String duration) {
        return new Contract(create("netting", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract newsroom(String name) {
        return new Contract(create("newsroom", name, Map.of()));
    }
    public Contract officehours(String name, int capacity, String duration) {
        return new Contract(create("officehours", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract payroll(String name) {
        return new Contract(create("payroll", name, Map.of()));
    }
    public Contract petition(String name, int capacity) {
        return new Contract(create("petition", name, Map.of("capacity", capacity)));
    }
    public Contract plusone(String name) {
        return new Contract(create("plusone", name, Map.of()));
    }
    public Contract preorder(String name, String amount, int capacity, String duration) {
        return new Contract(create("preorder", name, Map.of("amount", amount, "capacity", capacity, "duration", duration)));
    }
    public Contract prerequisite(String name) {
        return new Contract(create("prerequisite", name, Map.of()));
    }
    public Contract procurement(String name, int capacity, String duration) {
        return new Contract(create("procurement", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract production(String name, String beneficiary, int capacity) {
        return new Contract(create("production", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract quest(String name, int capacity) {
        return new Contract(create("quest", name, Map.of("capacity", capacity)));
    }
    public Contract quorum(String name, int capacity) {
        return new Contract(create("quorum", name, Map.of("capacity", capacity)));
    }
    public Contract quota(String name, int capacity, String duration) {
        return new Contract(create("quota", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract railpass(String name, int capacity) {
        return new Contract(create("railpass", name, Map.of("capacity", capacity)));
    }
    public Contract ratings(String name) {
        return new Contract(create("ratings", name, Map.of()));
    }
    public Contract rebate(String name, String amount, String goal) {
        return new Contract(create("rebate", name, Map.of("amount", amount, "goal", goal)));
    }
    public Contract recall(String name, int capacity) {
        return new Contract(create("recall", name, Map.of("capacity", capacity)));
    }
    public Contract receipt(String name, int capacity) {
        return new Contract(create("receipt", name, Map.of("capacity", capacity)));
    }
    public Contract recording(String name, String beneficiary) {
        return new Contract(create("recording", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract recusal(String name) {
        return new Contract(create("recusal", name, Map.of()));
    }
    public Contract redemption(String name) {
        return new Contract(create("redemption", name, Map.of()));
    }
    public Contract referendum(String name, int capacity, String duration) {
        return new Contract(create("referendum", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract reimbursement(String name, String beneficiary, String amount) {
        return new Contract(create("reimbursement", name, Map.of("beneficiary", beneficiary, "amount", amount)));
    }
    public Contract rental(String name, String duration) {
        return new Contract(create("rental", name, Map.of("duration", duration)));
    }
    public Contract reservation(String name, int capacity, String duration) {
        return new Contract(create("reservation", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract reservevault(String name, String amount, String duration) {
        return new Contract(create("reservevault", name, Map.of("amount", amount, "duration", duration)));
    }
    public Contract rewardpool(String name, String amount, String duration) {
        return new Contract(create("rewardpool", name, Map.of("amount", amount, "duration", duration)));
    }
    public Contract roomplan(String name, int capacity) {
        return new Contract(create("roomplan", name, Map.of("capacity", capacity)));
    }
    public Contract rota(String name, int capacity) {
        return new Contract(create("rota", name, Map.of("capacity", capacity)));
    }
    public Contract roundup(String name, String amount, String beneficiary) {
        return new Contract(create("roundup", name, Map.of("amount", amount, "beneficiary", beneficiary)));
    }
    public Contract routing(String name, int capacity) {
        return new Contract(create("routing", name, Map.of("capacity", capacity)));
    }
    public Contract royalty(String name, String amount) {
        return new Contract(create("royalty", name, Map.of("amount", amount)));
    }
    public Contract safelist(String name, String duration) {
        return new Contract(create("safelist", name, Map.of("duration", duration)));
    }
    public Contract salary(String name, String beneficiary, String amount, String duration) {
        return new Contract(create("salary", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public Contract savingsclub(String name, String beneficiary, String amount, int capacity, String duration) {
        return new Contract(create("savingsclub", name, Map.of("beneficiary", beneficiary, "amount", amount, "capacity", capacity, "duration", duration)));
    }
    public Contract scholarship(String name, int capacity, String duration) {
        return new Contract(create("scholarship", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract seasonpass(String name, String beneficiary, int capacity) {
        return new Contract(create("seasonpass", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
    }
    public Contract seating(String name, int capacity) {
        return new Contract(create("seating", name, Map.of("capacity", capacity)));
    }
    public Contract securedloan(String name, String beneficiary, String quote, String amount, String goal, int interest, String duration) {
        return new Contract(create("securedloan", name, Map.of("beneficiary", beneficiary, "quote", quote, "amount", amount, "goal", goal, "interest", interest, "duration", duration)));
    }
    public Contract shifts(String name, int capacity) {
        return new Contract(create("shifts", name, Map.of("capacity", capacity)));
    }
    public Contract shipment(String name) {
        return new Contract(create("shipment", name, Map.of()));
    }
    public Contract showcase(String name, int capacity) {
        return new Contract(create("showcase", name, Map.of("capacity", capacity)));
    }
    public Contract sinkingfund(String name, String beneficiary) {
        return new Contract(create("sinkingfund", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract speakerqueue(String name, int capacity) {
        return new Contract(create("speakerqueue", name, Map.of("capacity", capacity)));
    }
    public Contract sponsorship(String name, String seller, String beneficiary, String duration) {
        return new Contract(create("sponsorship", name, Map.of("seller", seller, "beneficiary", beneficiary, "duration", duration)));
    }
    public Contract stagecue(String name) {
        return new Contract(create("stagecue", name, Map.of()));
    }
    public Contract stamina(String name, int capacity, String duration) {
        return new Contract(create("stamina", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract stockroom(String name, String beneficiary) {
        return new Contract(create("stockroom", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract subscription(String name, String beneficiary, String amount, String duration) {
        return new Contract(create("subscription", name, Map.of("beneficiary", beneficiary, "amount", amount, "duration", duration)));
    }
    public Contract sweep(String name, String beneficiary, String amount) {
        return new Contract(create("sweep", name, Map.of("beneficiary", beneficiary, "amount", amount)));
    }
    public Contract syllabus(String name, int capacity) {
        return new Contract(create("syllabus", name, Map.of("capacity", capacity)));
    }
    public Contract timebank(String name, String duration) {
        return new Contract(create("timebank", name, Map.of("duration", duration)));
    }
    public Contract timedgate(String name, String duration) {
        return new Contract(create("timedgate", name, Map.of("duration", duration)));
    }
    public Contract timesheet(String name) {
        return new Contract(create("timesheet", name, Map.of()));
    }
    public Contract tipping(String name, String amount) {
        return new Contract(create("tipping", name, Map.of("amount", amount)));
    }
    public Contract vaultshares(String name) {
        return new Contract(create("vaultshares", name, Map.of()));
    }
    public Contract veto(String name, String beneficiary, String duration) {
        return new Contract(create("veto", name, Map.of("beneficiary", beneficiary, "duration", duration)));
    }
    public Contract voucherbook(String name) {
        return new Contract(create("voucherbook", name, Map.of()));
    }
    public Contract waitlist(String name) {
        return new Contract(create("waitlist", name, Map.of()));
    }
    public Contract warranty(String name, int capacity, String duration) {
        return new Contract(create("warranty", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract witness(String name, String beneficiary) {
        return new Contract(create("witness", name, Map.of("beneficiary", beneficiary)));
    }
    public Contract workshop(String name, int capacity, String duration) {
        return new Contract(create("workshop", name, Map.of("capacity", capacity, "duration", duration)));
    }
    public Contract wristband(String name, String beneficiary, int capacity) {
        return new Contract(create("wristband", name, Map.of("beneficiary", beneficiary, "capacity", capacity)));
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
    public final class Contract extends App { private Contract(Info info) { super(info); } }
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
}
