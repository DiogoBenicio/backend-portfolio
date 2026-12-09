# ─── Stage 1: Build ───────────────────────────────────────
FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Cache de dependências via resolve — mais robusto que go-offline
COPY pom.xml .
RUN MAVEN_OPTS="-Xmx256m -XX:+UseSerialGC" mvn dependency:resolve -B -q || true

COPY src ./src
RUN MAVEN_OPTS="-Xmx256m -XX:+UseSerialGC" mvn clean package -B -q -DskipTests

# ─── Stage 2: Runtime ─────────────────────────────────────
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk upgrade --no-cache && apk add --no-cache ca-certificates curl && update-ca-certificates

RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

COPY --from=builder /app/target/weather-api-*.jar app.jar

EXPOSE 8080

ENV JAVA_TOOL_OPTIONS="-Xms64m -Xmx128m -XX:+UseSerialGC -XX:MaxMetaspaceSize=160m -Djava.net.preferIPv4Stack=true"

ENTRYPOINT ["java", "-jar", "app.jar"]
