package com.example.ragingestor.storage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicBoolean;

/** Stores originals in a private Supabase Storage bucket through its REST API. */
@Service
@ConditionalOnProperty(name = "app.storage.provider", havingValue = "supabase")
public class SupabaseObjectStorageService implements ObjectStorageService {

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final String baseUrl;
    private final String serviceKey;
    private final String bucket;
    private final AtomicBoolean bucketReady = new AtomicBoolean(false);

    public SupabaseObjectStorageService(
            @Value("${app.storage.supabase.url}") String url,
            @Value("${app.storage.supabase.service-key}") String serviceKey,
            @Value("${app.storage.bucket}") String bucket) {
        this.baseUrl = url.replaceAll("/+$", "") + "/storage/v1";
        this.serviceKey = serviceKey;
        this.bucket = bucket;
    }

    @Override
    public void put(String storageKey, byte[] content, String contentType) {
        ensureBucket();
        HttpRequest request = request(objectUri(storageKey))
                .header("Content-Type", contentType == null ? "application/octet-stream" : contentType)
                .header("x-upsert", "true")
                .POST(HttpRequest.BodyPublishers.ofByteArray(content))
                .build();
        HttpResponse<String> response = send(request, HttpResponse.BodyHandlers.ofString());
        requireSuccess(response.statusCode(), response.body(), "store");
    }

    @Override
    public byte[] get(String storageKey) {
        HttpResponse<byte[]> response = send(request(objectUri(storageKey)).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
        requireSuccess(response.statusCode(), new String(response.body(), StandardCharsets.UTF_8), "read");
        return response.body();
    }

    @Override
    public void delete(String storageKey) {
        HttpResponse<String> response = send(request(objectUri(storageKey)).DELETE().build(),
                HttpResponse.BodyHandlers.ofString());
        requireSuccess(response.statusCode(), response.body(), "remove");
    }

    private void ensureBucket() {
        if (bucketReady.get()) {
            return;
        }
        String body = "{\"id\":\"" + bucket + "\",\"name\":\"" + bucket + "\",\"public\":false}";
        HttpRequest request = request(URI.create(baseUrl + "/bucket"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        HttpResponse<String> response = send(request, HttpResponse.BodyHandlers.ofString());
        // An already-existing bucket is reported as a 400/409 "Duplicate" error.
        boolean exists = response.body() != null && response.body().contains("Duplicate");
        if (!exists) {
            requireSuccess(response.statusCode(), response.body(), "create bucket for");
        }
        bucketReady.set(true);
    }

    private HttpRequest.Builder request(URI uri) {
        return HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(60))
                .header("Authorization", "Bearer " + serviceKey)
                .header("apikey", serviceKey);
    }

    private URI objectUri(String storageKey) {
        StringBuilder path = new StringBuilder(baseUrl).append("/object/").append(encode(bucket));
        for (String segment : storageKey.split("/")) {
            path.append('/').append(encode(segment));
        }
        return URI.create(path.toString());
    }

    private static String encode(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private <T> HttpResponse<T> send(HttpRequest request, HttpResponse.BodyHandler<T> handler) {
        try {
            return http.send(request, handler);
        } catch (IOException e) {
            throw new IllegalStateException("Supabase Storage request failed", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Supabase Storage request interrupted", e);
        }
    }

    private static void requireSuccess(int status, String body, String action) {
        if (status < 200 || status >= 300) {
            throw new IllegalStateException(
                    "Could not " + action + " document object (Supabase HTTP " + status + "): " + body);
        }
    }
}
