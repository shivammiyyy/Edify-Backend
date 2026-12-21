package com.example.ragingestor.observability;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

    public record HealthResponse(String service, String status, String version) {}

    private static final HealthResponse HEALTH = new HealthResponse("Edify Backend", "UP", "0.1.0");

    @GetMapping({"/", "/health"})
    public HealthResponse health() {
        return HEALTH;
    }
}
