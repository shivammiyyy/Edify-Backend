package com.example.ragingestor.observability;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class HealthControllerTest {

    private final HealthController controller = new HealthController();

    @Test
    void rootAndHealthReturnServiceStatus() {
        HealthController.HealthResponse response = controller.health();

        assertEquals("Edify Backend", response.service());
        assertEquals("UP", response.status());
        assertEquals("0.1.0", response.version());
    }
}
