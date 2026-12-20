package com.cardarena.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProductionEnvironmentValidatorTest {

    @Test
    void rejectsMissingOrPlaceholderProductionVariables() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "jdbc:postgresql://localhost:5432/cardarena")
                .withProperty("DATABASE_USERNAME", "postgres")
                .withProperty("DATABASE_PASSWORD", "REPLACE_WITH_NEON_PASSWORD")
                .withProperty("JWT_SECRET", "short")
                .withProperty("FRONTEND_ORIGIN", "https://cardarena.example.com/");

        ProductionEnvironmentValidator validator = new ProductionEnvironmentValidator(env);
        assertThatThrownBy(validator::validate)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DATABASE_URL points to localhost")
                .hasMessageContaining("DATABASE_PASSWORD still contains a placeholder")
                .hasMessageContaining("JWT_SECRET must be at least 32 characters")
                .hasMessageContaining("FRONTEND_ORIGIN must be exact origin");
    }

    @Test
    void acceptsValidProductionEnvironmentVariables() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "jdbc:postgresql://ep-demo.ap-southeast-1.aws.neon.tech/neondb?sslmode=require")
                .withProperty("DATABASE_USERNAME", "neondb_owner")
                .withProperty("DATABASE_PASSWORD", "super-strong-neon-password")
                .withProperty("JWT_SECRET", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
                .withProperty("FRONTEND_ORIGIN", "https://cardarena.vercel.app");

        ProductionEnvironmentValidator validator = new ProductionEnvironmentValidator(env);
        assertThatCode(validator::validate).doesNotThrowAnyException();
    }
}
