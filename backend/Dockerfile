FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app
COPY gradlew settings.gradle.kts build.gradle.kts ./
COPY gradle ./gradle
COPY src ./src
RUN chmod +x gradlew && ./gradlew --no-daemon bootJar

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/build/libs/app.jar /tmp/app.jar
RUN java -Djarmode=tools -jar /tmp/app.jar extract --destination . && rm /tmp/app.jar
# The hosted CPU is slow, and most of a start is spent loading classes. This run starts the app
# until it finds no database and saves the loaded classes to app.jsa, which makes later starts
# about three times faster. Java ignores the file if it ever does not match.
RUN DATABASE_URL=jdbc:postgresql://127.0.0.1:1/none POSTGRES_PASSWORD=none \
    SPRING_DATASOURCE_HIKARI_INITIALIZATION_FAIL_TIMEOUT=1 SPRING_FLYWAY_CONNECT_RETRIES=0 \
    java -XX:ArchiveClassesAtExit=app.jsa -XX:TieredStopAtLevel=1 -XX:+UseSerialGC -jar app.jar \
    > /dev/null 2>&1; test -s app.jsa
RUN addgroup -S app && adduser -S app -G app
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-XX:TieredStopAtLevel=1", "-XX:+UseSerialGC", "-jar", "app.jar"]
