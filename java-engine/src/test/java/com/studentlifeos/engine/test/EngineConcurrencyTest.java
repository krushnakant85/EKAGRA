package com.studentlifeos.engine.test;

import com.studentlifeos.engine.EngineServer;
import com.sun.net.httpserver.HttpServer;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Hardened concurrency and runtime resilience test for EngineServer.
 * Starts an isolated ephemeral server instance, dispatches simultaneous valid and malformed requests,
 * and asserts that the engine remains alive, responsive, and deterministic without thread exhaustion or crashes.
 */
public class EngineConcurrencyTest {

    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) {
        System.out.println("=================================================");
        System.out.println(" EngineServer Concurrency & Resilience Test Suite");
        System.out.println("=================================================");

        HttpServer server = null;
        try {
            // Start server on ephemeral port (port 0 selects an available free port)
            server = EngineServer.startServer(0);
            int port = server.getAddress().getPort();
            String baseUrl = "http://localhost:" + port;
            System.out.println("[INFO] Ephemeral test server running at " + baseUrl);

            testHealthEndpoint(baseUrl);
            testConcurrentValidRequests(baseUrl);
            testConcurrentMalformedRequests(baseUrl);
            testPostFailureResilience(baseUrl);

        } catch (Throwable t) {
            System.err.println("[FATAL] Concurrency test encountered unhandled exception: " + t.getMessage());
            t.printStackTrace();
            failed++;
        } finally {
            if (server != null) {
                System.out.println("[INFO] Stopping ephemeral test server...");
                server.stop(0);
            }
        }

        System.out.println("=================================================");
        System.out.printf(" RESULTS: %d Passed | %d Failed%n", passed, failed);
        System.out.println("=================================================");

        if (failed > 0) {
            System.err.println("Some Concurrency/Resilience tests failed.");
            System.exit(1);
        } else {
            System.out.println("All Concurrency/Resilience tests passed successfully!");
            System.exit(0);
        }
    }

    private static void assertTrue(String testName, boolean condition) {
        if (condition) {
            System.out.println("  [PASS] " + testName);
            passed++;
        } else {
            System.err.println("  [FAIL] " + testName);
            failed++;
        }
    }

    private static void testHealthEndpoint(String baseUrl) throws Exception {
        HttpResponse res = request(baseUrl + "/health", "GET", null);
        assertTrue("GET /health returns 200", res.statusCode == 200);
        assertTrue("GET /health contains healthy status", res.body.contains("\"status\":\"healthy\""));

        HttpResponse postHealth = request(baseUrl + "/health", "POST", "{}");
        assertTrue("POST /health returns 405 Method Not Allowed", postHealth.statusCode == 405);
    }

    private static void testConcurrentValidRequests(String baseUrl) throws Exception {
        int concurrency = 20;
        ExecutorService pool = Executors.newFixedThreadPool(10);
        List<Callable<HttpResponse>> tasks = new ArrayList<>();

        for (int i = 0; i < concurrency; i++) {
            final int age = 18 + (i % 30);
            final String payload = String.format(
                "{\"age\":%d,\"gender\":\"male\",\"height_cm\":175,\"weight_kg\":70,\"activity_level\":\"moderate\"}",
                age
            );
            tasks.add(() -> request(baseUrl + "/calculate/calories", "POST", payload));
        }

        List<Future<HttpResponse>> results = pool.invokeAll(tasks, 10, TimeUnit.SECONDS);
        pool.shutdown();

        boolean all200 = true;
        boolean allValidJson = true;
        for (Future<HttpResponse> fut : results) {
            HttpResponse res = fut.get();
            if (res.statusCode != 200) all200 = false;
            if (!res.body.contains("\"success\":true") || !res.body.contains("\"bmr\"")) allValidJson = false;
        }

        assertTrue("All " + concurrency + " concurrent valid requests returned 200 OK", all200);
        assertTrue("All concurrent valid requests returned correct JSON structure", allValidJson);
    }

    private static void testConcurrentMalformedRequests(String baseUrl) throws Exception {
        int concurrency = 15;
        ExecutorService pool = Executors.newFixedThreadPool(5);
        List<Callable<HttpResponse>> tasks = new ArrayList<>();

        String[] badPayloads = new String[] {
            "{ invalid json syntax ",
            "{\"age\":\"abc\",\"gender\":\"male\",\"height_cm\":175,\"weight_kg\":70,\"activity_level\":\"moderate\"}",
            "{\"gender\":\"male\",\"height_cm\":175,\"weight_kg\":70,\"activity_level\":\"moderate\"}", // missing age
            "{\"age\":10,\"gender\":\"male\",\"height_cm\":175,\"weight_kg\":70,\"activity_level\":\"moderate\"}", // age < 13
            "{\"age\":25,\"gender\":\"invalid_gender\",\"height_cm\":175,\"weight_kg\":70,\"activity_level\":\"moderate\"}",
            "{\"age\":25,\"gender\":\"male\",\"height_cm\":350,\"weight_kg\":70,\"activity_level\":\"moderate\"}", // height > 250
            "{\"age\":25,\"gender\":\"male\",\"height_cm\":175,\"weight_kg\":70,\"activity_level\":\"unknown_level\"}",
            "" // empty body
        };

        for (int i = 0; i < concurrency; i++) {
            final String payload = badPayloads[i % badPayloads.length];
            tasks.add(() -> request(baseUrl + "/calculate/calories", "POST", payload));
        }

        List<Future<HttpResponse>> results = pool.invokeAll(tasks, 10, TimeUnit.SECONDS);
        pool.shutdown();

        boolean all400 = true;
        for (Future<HttpResponse> fut : results) {
            HttpResponse res = fut.get();
            if (res.statusCode != 400) {
                all400 = false;
            }
        }

        assertTrue("All concurrent malformed requests safely returned 400 Bad Request", all400);
    }

    private static void testPostFailureResilience(String baseUrl) throws Exception {
        // Assert that the server is completely intact and healthy after barrage of malformed requests
        HttpResponse health = request(baseUrl + "/health", "GET", null);
        assertTrue("Server remains healthy after malformed request barrage (200 OK)", health.statusCode == 200);

        String validPayload = "{\"age\":24,\"gender\":\"female\",\"height_cm\":165,\"weight_kg\":58,\"activity_level\":\"moderate\"}";
        HttpResponse valid = request(baseUrl + "/calculate/calories", "POST", validPayload);
        assertTrue("Server continues processing valid requests normally after error barrage (200 OK)", valid.statusCode == 200);
        assertTrue("Response contains valid data", valid.body.contains("\"success\":true"));

        HttpResponse getOnCalc = request(baseUrl + "/calculate/calories", "GET", null);
        assertTrue("GET on /calculate/calories correctly returns 405 Method Not Allowed", getOnCalc.statusCode == 405);
    }

    private static HttpResponse request(String urlStr, String method, String payload) throws Exception {
        URL url = java.net.URI.create(urlStr).toURL();
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestMethod(method);
        conn.setConnectTimeout(3000);
        conn.setReadTimeout(3000);

        if (payload != null) {
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
            conn.setRequestProperty("Content-Length", String.valueOf(bytes.length));
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
                os.flush();
            }
        }

        int statusCode = conn.getResponseCode();
        InputStream is = (statusCode >= 200 && statusCode < 400) ? conn.getInputStream() : conn.getErrorStream();
        StringBuilder sb = new StringBuilder();
        if (is != null) {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
            }
        }

        return new HttpResponse(statusCode, sb.toString());
    }

    private static class HttpResponse {
        final int statusCode;
        final String body;

        HttpResponse(int statusCode, String body) {
            this.statusCode = statusCode;
            this.body = body;
        }
    }
}
