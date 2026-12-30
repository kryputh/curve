package curve.cdk;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import static org.junit.jupiter.api.Assertions.*;

class CDKTest {
    @Test
    @EnabledIfEnvironmentVariable(named = "CURVE_LOCAL", matches = "1")
    void localWorkflow() {
        assertFalse(System.getenv().getOrDefault("CURVE_HOME", "").isBlank());
        CDK cdk = new CDK();
        assertTrue(cdk.account().startsWith("G"));
        var flow = cdk.workflow("case", List.of("New", "Ready ✅"), true);
        assertTrue(flow.info.id().startsWith("C"));
        long id = flow.open();
        assertEquals("New", flow.status(id));
        assertEquals("Ready ✅", flow.advance(id));
        var joined = assertInstanceOf(CDK.Workflow.class, cdk.join("invite", flow.info.id()));
        assertEquals(1, joined.count());
        assertInstanceOf(CDK.Workflow.class, cdk.open("case"));
        assertThrows(IllegalStateException.class, () -> cdk.wallet("case"));
    }
}
