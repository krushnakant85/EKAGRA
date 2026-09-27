package com.studentlifeos.engine;

import com.studentlifeos.engine.calculator.CalorieCalculator;
import com.studentlifeos.engine.calculator.CalorieResult;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lightweight Java SE HttpServer daemon for calculation and analytics engine.
 */
public class EngineServer {

    private static final int DEFAULT_PORT = 8081;

    public static void main(String[] args) throws IOException {
        int port = DEFAULT_PORT;
        String portEnv = System.getenv("ENGINE_PORT");
        if (portEnv == null) {
            portEnv = System.getenv("PORT");
        }
        if (portEnv != null) {
            try {
                port = Integer.parseInt(portEnv.trim());
            } catch (NumberFormatException ignored) {
                port = DEFAULT_PORT;
            }
        }
        if (args.length > 0) {
            try {
                port = Integer.parseInt(args[0].trim());
            } catch (NumberFormatException ignored) {
            }
        }

        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/calculate/calories", new CalorieCalculationHandler());
        java.util.concurrent.ExecutorService threadPool = java.util.concurrent.Executors.newFixedThreadPool(4);
        server.setExecutor(threadPool);
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            server.stop(0);
            threadPool.shutdown();
        }));
        server.start();

        System.out.println("=================================================");
        System.out.println(" Student Life OS - Java SE Calculation Engine");
        System.out.println(" Running on port: " + port);
        System.out.println(" Endpoint: POST http://localhost:" + port + "/calculate/calories");
        System.out.println(" Health:   GET  http://localhost:" + port + "/health");
        System.out.println("=================================================");
    }

    /**
     * Handler for POST /calculate/calories
     */
    static class CalorieCalculationHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            addCorsHeaders(exchange);

            if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                exchange.sendResponseHeaders(204, -1);
                return;
            }

            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJsonResponse(exchange, 405, "{\"success\":false,\"error\":\"Method not allowed. Use POST.\"}");
                return;
            }

            String requestBody = readRequestBody(exchange.getRequestBody());
            Map<String, String> data = parseFlatJson(requestBody);

            List<String> missingFields = new ArrayList<>();
            if (!data.containsKey("age")) missingFields.add("age");
            if (!data.containsKey("gender")) missingFields.add("gender");
            if (!data.containsKey("height_cm")) missingFields.add("height_cm");
            if (!data.containsKey("weight_kg")) missingFields.add("weight_kg");
            if (!data.containsKey("activity_level")) missingFields.add("activity_level");

            if (!missingFields.isEmpty()) {
                String errorMsg = "Missing required profile data: " + String.join(", ", missingFields);
                sendJsonResponse(exchange, 400, String.format("{\"success\":false,\"error\":\"%s\"}", escapeJson(errorMsg)));
                return;
            }

            try {
                int age = Integer.parseInt(data.get("age"));
                String gender = data.get("gender");
                double heightCm = Double.parseDouble(data.get("height_cm"));
                double weightKg = Double.parseDouble(data.get("weight_kg"));
                String activityLevel = data.get("activity_level");

                CalorieResult result = CalorieCalculator.calculate(age, gender, heightCm, weightKg, activityLevel);

                String responseJson = String.format("{\"success\":true,\"data\":%s}", result.toJson());
                sendJsonResponse(exchange, 200, responseJson);

            } catch (NumberFormatException e) {
                sendJsonResponse(exchange, 400, "{\"success\":false,\"error\":\"Invalid numeric value provided for age, height, or weight.\"}");
            } catch (IllegalArgumentException e) {
                sendJsonResponse(exchange, 400, String.format("{\"success\":false,\"error\":\"%s\"}", escapeJson(e.getMessage())));
            } catch (Exception e) {
                sendJsonResponse(exchange, 500, String.format("{\"success\":false,\"error\":\"Internal calculation engine error: %s\"}", escapeJson(e.getMessage())));
            }
        }
    }

    /**
     * Handler for GET /health
     */
    static class HealthCheckHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            addCorsHeaders(exchange);
            if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                exchange.sendResponseHeaders(204, -1);
                return;
            }

            String response = "{\"status\":\"healthy\",\"service\":\"student-life-os-java-engine\"}";
            sendJsonResponse(exchange, 200, response);
        }
    }

    private static void addCorsHeaders(HttpExchange exchange) {
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    }

    private static void sendJsonResponse(HttpExchange exchange, int statusCode, String responseJson) throws IOException {
        byte[] bytes = responseJson.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(statusCode, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String readRequestBody(InputStream is) throws IOException {
        StringBuilder sb = new StringBuilder();
        byte[] buffer = new byte[1024];
        int bytesRead;
        while ((bytesRead = is.read(buffer)) != -1) {
            sb.append(new String(buffer, 0, bytesRead, StandardCharsets.UTF_8));
        }
        return sb.toString();
    }

    /**
     * Parse flat JSON key-value pairs without third-party dependencies.
     */
    static Map<String, String> parseFlatJson(String json) {
        Map<String, String> map = new HashMap<>();
        if (json == null) return map;
        String trimmed = json.trim();
        if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
            trimmed = trimmed.substring(1, trimmed.length() - 1).trim();
        }

        Pattern pattern = Pattern.compile("\"([^\"]+)\"\\s*:\\s*(\"[^\"]*\"|[^,}]+)");
        Matcher matcher = pattern.matcher(trimmed);
        while (matcher.find()) {
            String key = matcher.group(1).trim();
            String val = matcher.group(2).trim();
            if (val.startsWith("\"") && val.endsWith("\"") && val.length() >= 2) {
                val = val.substring(1, val.length() - 1);
            }
            map.put(key, val);
        }
        return map;
    }

    private static String escapeJson(String input) {
        if (input == null) return "";
        return input.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
