# ==========================================================
# Card Arena Backend — Multi-stage Production Dockerfile
# Java 21 LTS + Spring Boot 3.4 + non-root runtime
# Tuned for low-memory free tiers (e.g. Render Free 512 MB)
# ==========================================================

# ----- Stage 1: Build -----
FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /build

COPY pom.xml .
RUN mvn -B -q dependency:go-offline

COPY src ./src
RUN mvn -B -q -DskipTests clean package

# ----- Stage 2: Lightweight Non-Root Runtime -----
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

# Create non-root system user
RUN addgroup -S cardarena && adduser -S cardarena -G cardarena

# Install wget for container healthcheck
RUN apk add --no-cache wget

COPY --from=builder /build/target/*.jar /app/app.jar
RUN chown cardarena:cardarena /app/app.jar

USER cardarena

ENV PORT=8080 \
    SERVER_PORT=8080 \
    SPRING_PROFILES_ACTIVE=prod \
    JAVA_TOOL_OPTIONS="-Xmx280m -Xms128m -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom"

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:${PORT:-8080}/actuator/health" || exit 1

ENTRYPOINT ["sh", "-c", "exec java -Dserver.port=${PORT:-8080} -jar /app/app.jar"]
