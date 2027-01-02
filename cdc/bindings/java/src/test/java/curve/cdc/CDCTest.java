package curve.cdc;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import static org.junit.jupiter.api.Assertions.*;

class CDCTest {
    @Test
    @EnabledIfEnvironmentVariable(named = "CURVE_LOCAL", matches = "1")
    void localWorkflow() {
        assertFalse(System.getenv().getOrDefault("CURVE_HOME", "").isBlank());
        CDC cdc = new CDC();
        var usage = cdc.quota("usage", 2, "1 hour");
        assertEquals(2, usage.left(cdc.account()));
        usage.charge(cdc.account(), 1);
        assertEquals(1, usage.left(cdc.account()));
        assertInstanceOf(CDC.QuotaContract.class, cdc.open("usage"));
        var token = cdc.request(java.util.Map.of("op", "assets", "action", "id", "params", List.of("BIND"))).getAsString();
        cdc.usingAsset(token).wallet("issued");
        assertEquals("0.0000000", cdc.call("issued", "balance").getAsString());
        cdc.budget("daily", "25");
        assertEquals("25.0000000", cdc.call("daily", "remaining").getAsString());
        cdc.create("passbook", "door", java.util.Map.of("capacity", 2, "features", List.of("expand")));
        assertInstanceOf(CDC.Contract.class, cdc.open("door"));
        cdc.call("door", "expand", "5");
        assertEquals(7, cdc.call("door", "remaining").getAsInt());
        assertTrue(cdc.account().startsWith("G"));
        var flow = cdc.workflow("case", List.of("New", "Ready ✅"), true);
        assertTrue(flow.info.id().startsWith("C"));
        long id = flow.open();
        assertEquals("New", flow.status(id));
        assertEquals("Ready ✅", flow.advance(id));
        var joined = assertInstanceOf(CDC.Workflow.class, cdc.join("invite", flow.info.id()));
        assertEquals(1, joined.count());
        assertInstanceOf(CDC.Workflow.class, cdc.open("case"));
        assertThrows(IllegalStateException.class, () -> cdc.wallet("case"));
    }
}
