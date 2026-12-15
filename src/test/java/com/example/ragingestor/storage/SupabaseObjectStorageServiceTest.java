package com.example.ragingestor.storage;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SupabaseObjectStorageServiceTest {

    private HttpServer server;
    private SupabaseObjectStorageService storage;
    private final Map<String, byte[]> objects = new ConcurrentHashMap<>();
    private final List<String> calls = new CopyOnWriteArrayList<>();

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/storage/v1/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();
            calls.add(method + " " + path);
            boolean authorized = "Bearer test-key".equals(exchange.getRequestHeaders().getFirst("Authorization"));
            int status = 200;
            byte[] body = new byte[0];
            if (!authorized) {
                status = 401;
            } else if (path.equals("/storage/v1/bucket")) {
                body = "{}".getBytes(StandardCharsets.UTF_8);
            } else if (method.equals("POST")) {
                objects.put(path, exchange.getRequestBody().readAllBytes());
            } else if (method.equals("GET")) {
                body = objects.get(path);
                if (body == null) {
                    status = 404;
                    body = "{\"error\":\"not_found\"}".getBytes(StandardCharsets.UTF_8);
                }
            } else if (method.equals("DELETE")) {
                objects.remove(path);
            }
            exchange.sendResponseHeaders(status, body.length == 0 ? -1 : body.length);
            if (body.length > 0) {
                exchange.getResponseBody().write(body);
            }
            exchange.close();
        });
        server.start();
        storage = new SupabaseObjectStorageService(
                "http://127.0.0.1:" + server.getAddress().getPort() + "/", "test-key", "edify-documents");
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void storesReadsAndDeletesObjectsInTheBucket() {
        byte[] content = "hello supabase".getBytes(StandardCharsets.UTF_8);
        String key = "documents/doc-1/version-1/original";

        storage.put(key, content, "text/plain");
        assertArrayEquals(content, storage.get(key));
        assertTrue(calls.contains("POST /storage/v1/object/edify-documents/" + key));

        storage.delete(key);
        assertThrows(IllegalStateException.class, () -> storage.get(key));
    }

    @Test
    void createsTheBucketOnlyOnce() {
        storage.put("a/b", new byte[]{1}, null);
        storage.put("a/c", new byte[]{2}, null);

        assertEquals(1, calls.stream().filter("POST /storage/v1/bucket"::equals).count());
    }

    @Test
    void rejectsAnInvalidServiceKey() {
        SupabaseObjectStorageService bad = new SupabaseObjectStorageService(
                "http://127.0.0.1:" + server.getAddress().getPort(), "wrong", "edify-documents");

        assertThrows(IllegalStateException.class, () -> bad.put("a/b", new byte[]{1}, "text/plain"));
    }
}
