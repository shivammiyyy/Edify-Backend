package com.example.ragingestor.rag;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.function.Consumer;
import java.util.regex.Pattern;
import java.util.stream.Stream;

@Service
@ConditionalOnProperty(name = "app.llm.provider", havingValue = "gemini")
public class GeminiLlmProvider implements LlmProvider {

    private static final Pattern MODEL_NAME = Pattern.compile("[A-Za-z0-9._-]+");

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final String model;
    private final String apiKey;
    private final Duration timeout;
    private final HttpClient streamingClient;

    public GeminiLlmProvider(
            ObjectMapper objectMapper,
            @Value("${app.gemini.base-url:https://generativelanguage.googleapis.com}") String baseUrl,
            @Value("${app.llm.model}") String model,
            @Value("${app.gemini.api-key}") String apiKey,
            @Value("${app.llm.timeout:PT90S}") Duration timeout) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(timeout);
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
        this.objectMapper = objectMapper;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.model = requireModelName(model);
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalArgumentException("Gemini API key must be configured");
        }
        this.apiKey = apiKey;
        this.timeout = timeout;
        this.streamingClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    }

    @Override
    public String complete(String systemPrompt, String userPrompt) {
        try {
            JsonNode response = restClient.post()
                    .uri(baseUrl + "/v1beta/models/" + model + ":generateContent")
                    .header("x-goog-api-key", apiKey)
                    .body(requestBody(systemPrompt, userPrompt))
                    .retrieve()
                    .body(JsonNode.class);
            return extractText(response);
        } catch (org.springframework.web.client.RestClientResponseException e) {
            throw new IllegalStateException("Gemini LLM request failed with HTTP " + e.getStatusCode().value(), e);
        } catch (RuntimeException e) {
            throw new IllegalStateException("Gemini LLM request failed", e);
        }
    }

    @Override
    public void stream(String systemPrompt, String userPrompt, Consumer<String> tokenConsumer) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(
                            baseUrl + "/v1beta/models/" + model + ":streamGenerateContent?alt=sse"))
                    .timeout(timeout)
                    .header("Content-Type", "application/json")
                    .header("Accept", "text/event-stream")
                    .header("x-goog-api-key", apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(
                            objectMapper.writeValueAsString(requestBody(systemPrompt, userPrompt))))
                    .build();
            HttpResponse<Stream<String>> response = streamingClient.send(
                    request, HttpResponse.BodyHandlers.ofLines());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                response.body().close();
                throw new IllegalStateException("Gemini LLM stream failed with HTTP " + response.statusCode());
            }
            try (Stream<String> lines = response.body()) {
                var iterator = lines.iterator();
                while (iterator.hasNext()) {
                    String line = iterator.next();
                    if (!line.startsWith("data:")) {
                        continue;
                    }
                    String data = line.substring("data:".length()).trim();
                    if (data.isEmpty() || data.equals("[DONE]")) {
                        continue;
                    }
                    JsonNode event = objectMapper.readTree(data);
                    if (event.has("error")) {
                        throw new IllegalStateException("Gemini LLM stream returned an error");
                    }
                    String text = extractText(event);
                    if (!text.isEmpty()) {
                        tokenConsumer.accept(text);
                    }
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Gemini LLM stream was interrupted", e);
        } catch (IOException e) {
            throw new IllegalStateException("Gemini LLM stream failed", e);
        }
    }

    private ObjectNode requestBody(String systemPrompt, String userPrompt) {
        ObjectNode body = objectMapper.createObjectNode();
        body.putObject("systemInstruction").putArray("parts")
                .addObject().put("text", systemPrompt);
        ArrayNode contents = body.putArray("contents");
        contents.addObject().put("role", "user").putArray("parts")
                .addObject().put("text", userPrompt);
        return body;
    }

    private static String extractText(JsonNode response) {
        JsonNode parts = response == null ? null : response.at("/candidates/0/content/parts");
        if (parts == null || !parts.isArray()) {
            throw new IllegalStateException("Gemini response has no completion content");
        }
        StringBuilder text = new StringBuilder();
        for (JsonNode part : parts) {
            JsonNode partText = part.get("text");
            if (partText != null && partText.isTextual()) {
                text.append(partText.textValue());
            }
        }
        if (text.isEmpty()) {
            throw new IllegalStateException("Gemini response has no completion content");
        }
        return text.toString();
    }

    private static String requireModelName(String model) {
        if (model == null || !MODEL_NAME.matcher(model).matches()) {
            throw new IllegalArgumentException("Gemini model name contains unsupported characters");
        }
        return model;
    }
}
