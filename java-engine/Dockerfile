FROM eclipse-temurin:21-jdk-alpine AS build

WORKDIR /build
COPY src ./src

RUN mkdir -p out \
    && javac -encoding UTF-8 -d out $(find src/main/java -name '*.java')

FROM eclipse-temurin:21-jre-alpine

WORKDIR /app
COPY --from=build /build/out ./out

ENV PORT=8081
EXPOSE 8081

CMD ["sh", "-c", "exec java -cp /app/out com.studentlifeos.engine.EngineServer ${PORT:-8081}"]