package com.cardarena.config;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Enforces that staging and production deployments receive ALL required configuration
 * strictly from real environment variables (never placeholder values or local .env files).
 * Never logs actual secret values.
 */
@Component
@Profile({"staging", "prod"})
public class ProductionEnvironmentValidator {

    private static final Logger log = LoggerFactory.getLogger(ProductionEnvironmentValidator.class);

    private static final List<String> REQUIRED_VARS = List.of(
            "DATABASE_URL",
            "DATABASE_USERNAME",
            "DATABASE_PASSWORD",
            "JWT_SECRET",
            "FRONTEND_ORIGIN"
    );

    private final Environment environment;

    public ProductionEnvironmentValidator(Environment environment) {
        this.environment = environment;
    }

    @PostConstruct
    void validate() {
        List<String> problems = new ArrayList<>();

        for (String key : REQUIRED_VARS) {
            String value = environment.getProperty(key);
            if (value == null || value.isBlank()) {
                problems.add(key + " is missing or blank");
                continue;
            }
            String lower = value.toLowerCase();
            if (lower.contains("replace_with") || lower.contains("change_me") || lower.contains("dev_only")) {
                problems.add(key + " still contains a placeholder value");
            }
        }

        String dbUrl = environment.getProperty("DATABASE_URL", "");
        if (!dbUrl.isBlank() && !dbUrl.startsWith("jdbc:postgresql://")) {
            problems.add("DATABASE_URL must start with jdbc:postgresql://");
        }
        if (dbUrl.contains("localhost") || dbUrl.contains("127.0.0.1")) {
            problems.add("DATABASE_URL points to localhost in a staging/prod profile");
        }

        String jwtSecret = environment.getProperty("JWT_SECRET", "");
        if (!jwtSecret.isBlank() && jwtSecret.length() < 32) {
            problems.add("JWT_SECRET must be at least 32 characters long");
        }

        String origin = environment.getProperty("FRONTEND_ORIGIN", "");
        if (!origin.isBlank() && (origin.contains("*") || origin.endsWith("/"))) {
            problems.add("FRONTEND_ORIGIN must be exact origin(s) without '*' or trailing slash");
        }

        if (!problems.isEmpty()) {
            throw new IllegalStateException(
                    "Invalid staging/production environment configuration:\n - " + String.join("\n - ", problems)
            );
        }

        log.info("Validated required staging/production environment variables ({} checked).", REQUIRED_VARS.size());
    }
}
