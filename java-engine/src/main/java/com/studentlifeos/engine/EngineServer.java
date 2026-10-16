package com.studentlifeos.engine;

import com.studentlifeos.engine.calculator.CalorieCalculator;
import com.studentlifeos.engine.calculator.CalorieResult;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lightweight, hardened Java SE HttpServer daemon for calculation and analytics engine.
 * Thread-safe, bounded thread pool, graceful shutdown, and zero third-party dependencies.
 */
public class EngineServer {

    public static final int DEFAULT_PORT = 8081;
    public static final int MIN_PORT = 1;
    public static final int MAX_PORT = 65535;
    public static final int MAX_PAYLOAD_BYTES = 64 * 1024; // 64 KB

    private static final String JSON_CONTENT_TYPE = "application/json; charset=UTF-8";

    /**
     * Resolve the operational server port from CLI arguments or environment variables.
     * Priority: CLI argument -> JAVA_ENGINE_PORT -> ENGINE_PORT -> PORT -> DEFAULT_PORT (8081).
     *
     * @param args Command line arguments
     * @return Validated integer port
     * @throws IllegalArgumentException if configured port value is non-numeric or out of bounds
     */
    public static int resolvePort(String[] args) {
        if (args != null && args.length > 0 && args[0] != null && !args[0].trim().isEmpty()) {
            return parseAndValidatePort(args[0].trim(), "command line argument");
        }

        String portEnv = System.getenv("JAVA_ENGINE_PORT");
        if (portEnv != null && !portEnv.trim().isEmpty()) {
            return parseAndValidatePort(portEnv.trim(), "JAVA_ENGINE_PORT environment variable");
        }

        portEnv = System.getenv("ENGINE_PORT");
        if (portEnv != null && !portEnv.trim().isEmpty()) {
            return parseAndValidatePort(portEnv.trim(), "ENGINE_PORT environment variable");
        }

        portEnv = System.getenv("PORT");
        if (portEnv != null && !portEnv.trim().isEmpty()) {
            return parseAndValidatePort(portEnv.trim(), "PORT environment variable");
        }

        return DEFAULT_PORT;
    }

    /**
     * Resolves the optional internal shared secret configured for engine-to-backend communication.
     * @return Validated secret string or null if not configured (open/local mode)
     */
    public static String getEngineSecret() {
        String secret = System.getenv("JAVA_ENGINE_SECRET");
        if (secret != null && !secret.trim().isEmpty()) {
            return secret.trim();
        }
        secret = System.getenv("ENGINE_SECRET");
        if (secret != null && !secret.trim().isEmpty()) {
            return secret.trim();
        }
        return null;
    }

    private static int parseAndValidatePort(String val, String source) {
        try {
            int port = Integer.parseInt(val);
            if (port < MIN_PORT || port > MAX_PORT) {
                throw new IllegalArgumentException(String.format(
                    "Invalid port (%s) from %s: Port must be between %d and %d.",
                    val, source, MIN_PORT, MAX_PORT
                ));
            }
            return port;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(String.format(
                "Invalid port value ('%s') from %s: Must be a valid numeric integer.",
                val, source
            ));
        }
    }

    /**
     * Creates, configures, and starts the HttpServer with bounded thread pool and shutdown hook.
     *
     * @param port Target port (or 0 for ephemeral port allocation)
     * @return Running HttpServer instance
     * @throws IOException if the server fails to bind
     */
    public static HttpServer startServer(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/calculate/calories", new CalorieCalculationHandler());
        server.createContext("/health", new HealthCheckHandler());

        // Bounded thread pool with named daemon threads
        int poolSize = Math.max(4, Runtime.getRuntime().availableProcessors());
        ExecutorService threadPool = Executors.newFixedThreadPool(poolSize, new ThreadFactory() {
            private final AtomicInteger counter = new AtomicInteger(1);
            @Override
            public Thread newThread(Runnable r) {
                Thread t = new Thread(r, "engine-worker-" + counter.getAndIncrement());
                t.setDaemon(false);
                return t;
            }
        });
        server.setExecutor(threadPool);

        // Register graceful shutdown hook
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            logInfo("Initiating graceful shutdown of Java Calculation Engine...");
            try {
                server.stop(1); // 1-second grace period for active requests
            } catch (Exception ignored) {}

            threadPool.shutdown();
            try {
                if (!threadPool.awaitTermination(3, TimeUnit.SECONDS)) {
                    threadPool.shutdownNow();
                }
            } catch (InterruptedException e) {
                threadPool.shutdownNow();
                Thread.currentThread().interrupt();
            }
            logInfo("Java Calculation Engine stopped cleanly.");
        }, "engine-shutdown-hook"));

        server.start();
        return server;
    }

    public static void main(String[] args) {
        int port;
        try {
            port = resolvePort(args);
        } catch (IllegalArgumentException e) {
            System.err.println("[CONFIG ERROR] " + e.getMessage());
            System.exit(1);
            return;
        }

        try {
            HttpServer server = startServer(port);
            int activePort = server.getAddress().getPort();
            System.out.println("=================================================");
            System.out.println(" Student Life OS - Java SE Calculation Engine");
            System.out.println(" Running on port: " + activePort);
            System.out.println(" Endpoint: POST http://localhost:" + activePort + "/calculate/calories");
            System.out.println(" Health:   GET  http://localhost:" + activePort + "/health");
            System.out.println("=================================================");
        } catch (IOException e) {
            System.err.println("[FATAL] Failed to start HTTP server on port " + port + ": " + e.getMessage());
            System.exit(1);
        }
    }

    /**
     * Handler for POST /calculate/calories
     */
    public static class CalorieCalculationHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            try {
                addCorsHeaders(exchange);

                if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                    exchange.sendResponseHeaders(204, -1);
                    return;
                }

                if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                    logRequest(exchange, 405, "Method not allowed");
                    sendJsonResponse(exchange, 405, "{\"success\":false,\"error\":\"Method not allowed. Use POST.\"}");
                    return;
                }

                String configuredSecret = getEngineSecret();
                if (configuredSecret != null && !configuredSecret.isEmpty()) {
                    String providedSecret = exchange.getRequestHeaders().getFirst("X-Engine-Secret");
                    if (providedSecret == null || !configuredSecret.equals(providedSecret.trim())) {
                        logRequest(exchange, 401, "Unauthorized: Invalid or missing X-Engine-Secret");
                        sendJsonResponse(exchange, 401, "{\"success\":false,\"error\":\"Unauthorized. Valid engine secret required.\"}");
                        return;
                    }
                }

                String requestBody;
                try (InputStream is = exchange.getRequestBody()) {
                    requestBody = readRequestBody(is);
                } catch (IOException e) {
                    logRequest(exchange, 400, "Payload read error: " + e.getMessage());
                    sendJsonResponse(exchange, 400, "{\"success\":false,\"error\":\"" + escapeJson(e.getMessage()) + "\"}");
                    return;
                }

                Map<String, String> data = parseFlatJson(requestBody);
                if (data == null) {
                    logRequest(exchange, 400, "Malformed JSON body");
                    sendJsonResponse(exchange, 400, "{\"success\":false,\"error\":\"Invalid or malformed JSON payload.\"}");
                    return;
                }

                List<String> missingFields = new ArrayList<>();
                if (!data.containsKey("age") || data.get("age").trim().isEmpty()) missingFields.add("age");
                if (!data.containsKey("gender") || data.get("gender").trim().isEmpty()) missingFields.add("gender");
                if (!data.containsKey("height_cm") || data.get("height_cm").trim().isEmpty()) missingFields.add("height_cm");
                if (!data.containsKey("weight_kg") || data.get("weight_kg").trim().isEmpty()) missingFields.add("weight_kg");
                if (!data.containsKey("activity_level") || data.get("activity_level").trim().isEmpty()) missingFields.add("activity_level");

                if (!missingFields.isEmpty()) {
                    String errorMsg = "Missing required profile data: " + String.join(", ", missingFields);
                    logRequest(exchange, 400, errorMsg);
                    sendJsonResponse(exchange, 400, String.format(Locale.ROOT, "{\"success\":false,\"error\":\"%s\"}", escapeJson(errorMsg)));
                    return;
                }

                int age;
                double heightCm;
                double weightKg;
                try {
                    age = Integer.parseInt(data.get("age").trim());
                    heightCm = Double.parseDouble(data.get("height_cm").trim());
                    weightKg = Double.parseDouble(data.get("weight_kg").trim());
                } catch (NumberFormatException e) {
                    logRequest(exchange, 400, "Number format error in age, height, or weight");
                    sendJsonResponse(exchange, 400, "{\"success\":false,\"error\":\"Invalid numeric value provided for age, height, or weight.\"}");
                    return;
                }

                String gender = data.get("gender").trim();
                String activityLevel = data.get("activity_level").trim();

                try {
                    CalorieResult result = CalorieCalculator.calculate(age, gender, heightCm, weightKg, activityLevel);
                    String responseJson = String.format(Locale.ROOT, "{\"success\":true,\"data\":%s}", result.toJson());
                    logRequest(exchange, 200, "Calculation success");
                    sendJsonResponse(exchange, 200, responseJson);
                } catch (IllegalArgumentException e) {
                    logRequest(exchange, 400, "Validation error: " + e.getMessage());
                    sendJsonResponse(exchange, 400, String.format(Locale.ROOT, "{\"success\":false,\"error\":\"%s\"}", escapeJson(e.getMessage())));
                }

            } catch (Throwable t) {
                System.err.println("[ERROR] Unexpected server exception: " + t.getMessage());
                try {
                    sendJsonResponse(exchange, 500, "{\"success\":false,\"error\":\"Internal calculation engine error.\"}");
                } catch (Exception ignored) {}
            }
        }
    }

    /**
     * Handler for GET /health
     */
    public static class HealthCheckHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            try {
                addCorsHeaders(exchange);
                if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                    exchange.sendResponseHeaders(204, -1);
                    return;
                }

                if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                    logRequest(exchange, 405, "Method not allowed");
                    sendJsonResponse(exchange, 405, "{\"success\":false,\"error\":\"Method not allowed. Use GET.\"}");
                    return;
                }

                String response = "{\"status\":\"healthy\",\"service\":\"student-life-os-java-engine\"}";
                logRequest(exchange, 200, "Health check ok");
                sendJsonResponse(exchange, 200, response);
            } catch (Throwable t) {
                System.err.println("[ERROR] Health check exception: " + t.getMessage());
                try {
                    sendJsonResponse(exchange, 500, "{\"status\":\"error\",\"service\":\"student-life-os-java-engine\"}");
                } catch (Exception ignored) {}
            }
        }
    }

    private static void addCorsHeaders(HttpExchange exchange) {
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    }

    private static void sendJsonResponse(HttpExchange exchange, int statusCode, String responseJson) throws IOException {
        byte[] bytes = responseJson.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", JSON_CONTENT_TYPE);
        exchange.sendResponseHeaders(statusCode, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
            os.flush();
        }
    }

    private static String readRequestBody(InputStream is) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buffer = new byte[2048];
        int bytesRead;
        int totalRead = 0;
        while ((bytesRead = is.read(buffer)) != -1) {
            totalRead += bytesRead;
            if (totalRead > MAX_PAYLOAD_BYTES) {
                throw new IOException("Request payload exceeds maximum allowed size of 64KB.");
            }
            baos.write(buffer, 0, bytesRead);
        }
        return baos.toString(StandardCharsets.UTF_8);
    }

    /**
     * Parses a flat JSON object into a key-value Map.
     * Returns null if the JSON string is malformed or not an object.
     *
     * @param json Input raw JSON string
     * @return Map of string key-value pairs, or null if syntax is invalid
     */
    public static Map<String, String> parseFlatJson(String json) {
        if (json == null) return null;
        String trimmed = json.trim();
        if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
            return null;
        }

        String inner = trimmed.substring(1, trimmed.length() - 1).trim();
        Map<String, String> map = new HashMap<>();
        if (inner.isEmpty()) {
            return map;
        }

        // Match "key"\s*:\s*("string"|numeric/boolean)
        Pattern pattern = Pattern.compile("\"([^\"]+)\"\\s*:\\s*(\"(?:\\\\\"|[^\"])*\"|[^,}]+)");
        Matcher matcher = pattern.matcher(inner);
        while (matcher.find()) {
            String key = matcher.group(1).trim();
            String val = matcher.group(2).trim();
            if (val.startsWith("\"") && val.endsWith("\"") && val.length() >= 2) {
                val = val.substring(1, val.length() - 1)
                         .replace("\\\"", "\"")
                         .replace("\\\\", "\\");
            }
            map.put(key, val);
        }

        // Quick sanity check: if the inner text has key candidates that failed parsing, return null
        if (map.isEmpty() && inner.contains(":")) {
            return null;
        }

        return map;
    }

    public static String escapeJson(String input) {
        if (input == null) return "";
        return input.replace("\\", "\\\\")
                    .replace("\"", "\\\"")
                    .replace("\b", "\\b")
                    .replace("\f", "\\f")
                    .replace("\n", "\\n")
                    .replace("\r", "\\r")
                    .replace("\t", "\\t");
    }

    private static void logInfo(String message) {
        String timestamp = DateTimeFormatter.ISO_INSTANT.format(Instant.now());
        System.out.printf("[%s] [INFO] %s%n", timestamp, message);
    }

    private static void logRequest(HttpExchange exchange, int statusCode, String note) {
        String timestamp = DateTimeFormatter.ISO_INSTANT.format(Instant.now());
        System.out.printf("[%s] %s %s -> %d (%s)%n", timestamp, exchange.getRequestMethod(), exchange.getRequestURI().getPath(), statusCode, note);
    }
}
