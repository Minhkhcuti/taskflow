FROM node:22-alpine AS web
WORKDIR /work
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM eclipse-temurin:21-jdk AS api
WORKDIR /work
COPY backend/.mvn/ .mvn/
COPY backend/mvnw backend/pom.xml ./
RUN sh mvnw -B -q dependency:go-offline
COPY backend/src/ src/
RUN sh mvnw -B -DskipTests package

FROM caddy:2 AS edge
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=edge /usr/bin/caddy /usr/local/bin/caddy
COPY --from=web /work/dist/ /app/web/
COPY --from=api /work/target/*.jar /app/app.jar
COPY deploy/Caddyfile deploy/start.sh ./
RUN sed -i 's/\r$//' start.sh Caddyfile
ENV HOME=/tmp PORT=10000
USER 10001:10001
EXPOSE 10000
CMD ["bash","/app/start.sh"]
