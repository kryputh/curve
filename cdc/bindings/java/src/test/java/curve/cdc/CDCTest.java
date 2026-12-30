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
