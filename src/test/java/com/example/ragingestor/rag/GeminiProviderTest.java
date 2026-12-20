package com.example.ragingestor.rag;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

class GeminiProviderTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final List<CapturedRequest> requests = new CopyOnWriteArrayList<>();
    private HttpServer server;
    private String baseUrl;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            requests.add(new CapturedRequest(exchange.getRequestURI().getPath(),
                    exchange.getRequestURI().getRawQuery(),
                    exchange.getRequestHeaders().getFirst("x-goog-api-key"),
                    objectMapper.readTree(body)));
            if (exchange.getRequestURI().getPath().endsWith(":streamGenerateContent")) {
                respond(exchange, "text/event-stream",
                        "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"hello \"}]}}]}\n\n"
                                + "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Gemini\"}]}}]}\n\n");
            } else if (exchange.getRequestURI().getPath().endsWith(":generateContent")) {
                respond(exchange, "application/json",
                        "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Hello \"},{\"text\":\"Gemini\"}]}}]}");
            } else if (exchange.getRequestURI().getPath().endsWith(":batchEmbedContents")) {
                respond(exchange, "application/json",
                        "{\"embeddings\":[{\"values\":[0.1,0.2]},{\"values\":[0.3,0.4]}]}");
            } else {
                respond(exchange, "application/json", "{\"embedding\":{\"values\":[0.5,0.6]}}");
            }
        });
        server.start();
        baseUrl = "http://localhost:" + server.getAddress().getPort();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    @Test
    void generatesAndStreamsGeminiContentUsingGoogleApiFormat() {
        GeminiLlmProvider provider = new GeminiLlmProvider(objectMapper, baseUrl,
                "gemini-test", "test-api-key", Duration.ofSeconds(5));

        assertEquals("Hello Gemini", provider.complete("system rules", "question"));

        List<String> tokens = new ArrayList<>();
        provider.stream("system rules", "question", tokens::add);
        assertEquals(List.of("hello ", "Gemini"), tokens);

        CapturedRequest generate = requests.get(0);
        assertEquals("/v1beta/models/gemini-test:generateContent", generate.path());
        assertEquals("test-api-key", generate.apiKey());
        assertEquals("system rules", generate.body().at("/systemInstruction/parts/0/text").asText());
        assertEquals("question", generate.body().at("/contents/0/parts/0/text").asText());
        assertEquals("/v1beta/models/gemini-test:streamGenerateContent", requests.get(1).path());
        assertEquals("alt=sse", requests.get(1).query());
    }

    @Test
    void embedsDocumentBatchesAndQueriesAtConfiguredVectorDimension() {
        GeminiEmbeddingProvider provider = new GeminiEmbeddingProvider(objectMapper, baseUrl,
                "gemini-embedding-test", "test-api-key", 2, Duration.ofSeconds(5));

        List<float[]> batch = provider.embedBatch(List.of("first", "second"));
        assertEquals(2, batch.size());
        assertArrayEquals(new float[]{0.1f, 0.2f}, batch.get(0));
        assertArrayEquals(new float[]{0.3f, 0.4f}, batch.get(1));
        assertArrayEquals(new float[]{0.5f, 0.6f}, provider.embedQuery("search query"));

        CapturedRequest batchRequest = requests.get(0);
        assertEquals("/v1beta/models/gemini-embedding-test:batchEmbedContents", batchRequest.path());
        assertEquals("test-api-key", batchRequest.apiKey());
        JsonNode documentRequest = batchRequest.body().at("/requests/0");
        assertEquals("models/gemini-embedding-test", documentRequest.path("model").asText());
        assertEquals("RETRIEVAL_DOCUMENT", documentRequest.path("taskType").asText());
        assertEquals(2, documentRequest.path("outputDimensionality").asInt());
        assertEquals("first", documentRequest.at("/content/parts/0/text").asText());

        CapturedRequest queryRequest = requests.get(1);
        assertEquals("/v1beta/models/gemini-embedding-test:embedContent", queryRequest.path());
        assertEquals("RETRIEVAL_QUERY", queryRequest.body().path("taskType").asText());
        assertEquals("search query", queryRequest.body().at("/content/parts/0/text").asText());
    }

    private static void respond(com.sun.net.httpserver.HttpExchange exchange, String contentType, String body)
            throws IOException {
        byte[] response = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.sendResponseHeaders(200, response.length);
        exchange.getResponseBody().write(response);
        exchange.close();
    }

    private record CapturedRequest(String path, String query, String apiKey, JsonNode body) {}
}
