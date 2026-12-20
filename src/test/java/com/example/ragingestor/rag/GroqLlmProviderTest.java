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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GroqLlmProviderTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final List<CapturedRequest> requests = new CopyOnWriteArrayList<>();
    private HttpServer server;
    private String endpoint;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/openai/v1/chat/completions", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            requests.add(new CapturedRequest(exchange.getRequestHeaders().getFirst("Authorization"),
                    objectMapper.readTree(body)));
            if ("text/event-stream".equals(exchange.getRequestHeaders().getFirst("Accept"))) {
                respond(exchange, "text/event-stream",
                        "data: {\"choices\":[{\"delta\":{\"content\":\"Hello \"}}]}\n\n"
                                + "data: {\"choices\":[{\"delta\":{\"content\":\"Groq\"}}]}\n\n"
                                + "data: [DONE]\n\n");
            } else {
                respond(exchange, "application/json",
                        "{\"choices\":[{\"message\":{\"content\":\"Hello Groq\"}}]}");
            }
        });
        server.start();
        endpoint = "http://localhost:" + server.getAddress().getPort() + "/openai/v1/chat/completions";
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    @Test
    void usesGroqOpenAiCompatibleChatAndStreamingProtocolWithTokenLimit() {
        GroqLlmProvider provider = new GroqLlmProvider(objectMapper, endpoint, "openai/gpt-oss-120b",
                "test-groq-key", Duration.ofSeconds(5), 131072, 4096);

        assertEquals("Hello Groq", provider.complete("system rules", "question"));
        List<String> tokens = new ArrayList<>();
        provider.stream("system rules", "question", tokens::add);

        assertEquals(List.of("Hello ", "Groq"), tokens);
        assertEquals("Bearer test-groq-key", requests.get(0).authorization());
        assertEquals("openai/gpt-oss-120b", requests.get(0).body().path("model").asText());
        assertEquals(4096, requests.get(0).body().path("max_completion_tokens").asInt());
        assertEquals("system rules", requests.get(0).body().at("/messages/0/content").asText());
        assertTrue(requests.get(1).body().path("stream").asBoolean());
    }

    @Test
    void rejectsOutputLimitThatExceedsModelContextWindow() {
        assertThrows(IllegalArgumentException.class, () -> new GroqLlmProvider(objectMapper, endpoint,
                "openai/gpt-oss-120b", "test-groq-key", Duration.ofSeconds(5), 4096, 4096));
    }

    private static void respond(com.sun.net.httpserver.HttpExchange exchange, String contentType, String body)
            throws IOException {
        byte[] response = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.sendResponseHeaders(200, response.length);
        exchange.getResponseBody().write(response);
        exchange.close();
    }

    private record CapturedRequest(String authorization, JsonNode body) {}
}
