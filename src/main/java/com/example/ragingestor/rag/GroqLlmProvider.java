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
@ConditionalOnProperty(name = "app.llm.provider", havingValue = "groq")
public class GroqLlmProvider implements LlmProvider {

    private static final Pattern MODEL_NAME = Pattern.compile("[A-Za-z0-9._:/-]+");

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String endpoint;
    private final String model;
    private final String apiKey;
    private final Duration timeout;
    private final int maxOutputTokens;
    private final HttpClient streamingClient;

    public GroqLlmProvider(ObjectMapper objectMapper,
                           @Value("${app.llm.url:https://api.groq.com/openai/v1/chat/completions}") String endpoint,
                           @Value("${app.llm.model:openai/gpt-oss-120b}") String model,
                           @Value("${app.llm.api-key:}") String apiKey,
                           @Value("${app.llm.timeout:PT90S}") Duration timeout,
                           @Value("${app.llm.context-window-tokens:131072}") int contextWindowTokens,
                           @Value("${app.llm.max-output-tokens:4096}") int maxOutputTokens) {
        if (model == null || !MODEL_NAME.matcher(model).matches()) {
            throw new IllegalArgumentException("Groq model name contains unsupported characters");
        }
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalArgumentException("Groq API key must be configured");
        }
        if (contextWindowTokens < 1 || maxOutputTokens < 1 || maxOutputTokens >= contextWindowTokens) {
            throw new IllegalArgumentException("Groq context window must exceed its maximum output tokens");
        }
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(timeout);
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
        this.objectMapper = objectMapper;
        this.endpoint = endpoint;
        this.model = model;
        this.apiKey = apiKey;
        this.timeout = timeout;
        this.maxOutputTokens = maxOutputTokens;
        this.streamingClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    }

    @Override
    public String complete(String systemPrompt, String userPrompt) {
        try {
            JsonNode response = restClient.post().uri(endpoint)
                    .header("Authorization", "Bearer " + apiKey)
                    .body(requestBody(systemPrompt, userPrompt, false))
                    .retrieve().body(JsonNode.class);
            JsonNode content = response == null ? null : response.at("/choices/0/message/content");
            if (content == null || !content.isTextual()) {
                throw new IllegalStateException("Groq response has no completion content");
            }
            return content.textValue();
        } catch (org.springframework.web.client.RestClientResponseException e) {
            throw new IllegalStateException("Groq LLM request failed with HTTP " + e.getStatusCode().value(), e);
        } catch (RuntimeException e) {
            throw new IllegalStateException("Groq LLM request failed", e);
        }
    }

    @Override
    public void stream(String systemPrompt, String userPrompt, Consumer<String> tokenConsumer) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(endpoint))
                    .timeout(timeout)
                    .header("Content-Type", "application/json")
                    .header("Accept", "text/event-stream")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(
                            requestBody(systemPrompt, userPrompt, true))))
                    .build();
            HttpResponse<Stream<String>> response = streamingClient.send(
                    request, HttpResponse.BodyHandlers.ofLines());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                response.body().close();
                throw new IllegalStateException("Groq LLM stream failed with HTTP " + response.statusCode());
            }
            try (Stream<String> lines = response.body()) {
                var iterator = lines.iterator();
                while (iterator.hasNext()) {
                    String line = iterator.next();
                    if (!line.startsWith("data:")) continue;
                    String data = line.substring("data:".length()).trim();
                    if (data.isEmpty() || data.equals("[DONE]")) continue;
                    JsonNode event = objectMapper.readTree(data);
                    if (event.has("error")) {
                        throw new IllegalStateException("Groq LLM stream returned an error");
                    }
                    JsonNode content = event.at("/choices/0/delta/content");
                    if (content.isTextual() && !content.textValue().isEmpty()) {
                        tokenConsumer.accept(content.textValue());
                    }
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Groq LLM stream was interrupted", e);
        } catch (IOException e) {
            throw new IllegalStateException("Groq LLM stream failed", e);
        }
    }

    private ObjectNode requestBody(String systemPrompt, String userPrompt, boolean stream) {
        ObjectNode body = objectMapper.createObjectNode()
                .put("model", model)
                .put("stream", stream)
                .put("max_completion_tokens", maxOutputTokens);
        ArrayNode messages = body.putArray("messages");
        messages.addObject().put("role", "system").put("content", systemPrompt);
        messages.addObject().put("role", "user").put("content", userPrompt);
        return body;
    }
}
