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

    public CDC() { this(false); }
    private CDC(boolean mainnet) { this.mainnet = mainnet; }
    public static CDC mainnet() { return new CDC(true); }

    public record Info(String name, String kind, String id, String network) {}
    public record Tally(String option, long votes) {}

    public JsonElement request(Map<String, ?> fields) {
        JsonObject message = JSON.toJsonTree(fields).getAsJsonObject();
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
            case "treasury", "ballot", "passbook", "requests", "escrow", "vesting", "crowdfund", "split", "budget", "notice", "joint", "invoice", "gift", "store", "roles", "credentials", "registry" -> new Contract(info);
            default -> throw new IllegalArgumentException("Unknown CDC module");
        };
    }
    public Info create(String kind, String name, Object options) {
        return JSON.fromJson(request(Map.of("op", "create", "kind", kind,
                "name", name, "options", options)), Info.class);
    }
    private record MoneyOptions(String lock, String limit) {}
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
