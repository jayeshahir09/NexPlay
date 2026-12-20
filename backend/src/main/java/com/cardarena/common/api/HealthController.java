package com.cardarena.common.api;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Arrays;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    private final Environment environment;
    private final String version;

    public HealthController(
            Environment environment,
            @Value("${app.version:0.1.0}") String version
    ) {
        this.environment = environment;
        this.version = version;
    }

    @GetMapping
    public Map<String, Object> health() {
        String[] activeProfiles = environment.getActiveProfiles();
        String profile = activeProfiles.length > 0 ? String.join(",", activeProfiles) : "default";
        return Map.of(
                "service", "card-arena-backend",
                "status", "UP",
                "version", version,
                "profile", profile,
                "profiles", Arrays.asList(activeProfiles),
                "timestamp", Instant.now().toString()
        );
    }
}
