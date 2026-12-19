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

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

@Service
@ConditionalOnProperty(name = "app.embeddings.provider", havingValue = "gemini")
public class GeminiEmbeddingProvider implements EmbeddingProvider {

    private static final Pattern MODEL_NAME = Pattern.compile("[A-Za-z0-9._-]+");

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final String model;
    private final String apiKey;
    private final int dimensions;

    public GeminiEmbeddingProvider(
            ObjectMapper objectMapper,
            @Value("${app.gemini.base-url:https://generativelanguage.googleapis.com}") String baseUrl,
            @Value("${app.embeddings.model}") String model,
            @Value("${app.gemini.api-key}") String apiKey,
            @Value("${app.embeddings.dimension:1024}") int dimensions,
            @Value("${app.embeddings.timeout:PT60S}") Duration timeout) {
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
        if (dimensions < 1) {
            throw new IllegalArgumentException("Gemini embedding dimensions must be positive");
        }
        this.dimensions = dimensions;
    }

    @Override
    public float[] embed(String text) {
        return embedWithTask(text, "RETRIEVAL_DOCUMENT");
    }

    @Override
    public float[] embedQuery(String text) {
        return embedWithTask(text, "RETRIEVAL_QUERY");
    }

    @Override
    public List<float[]> embedBatch(List<String> texts) {
        if (texts.isEmpty()) {
            return List.of();
        }
        ObjectNode payload = objectMapper.createObjectNode();
        ArrayNode requests = payload.putArray("requests");
        for (String text : texts) {
            requests.add(embedRequest(text, "RETRIEVAL_DOCUMENT"));
        }
        try {
            JsonNode response = restClient.post()
                    .uri(baseUrl + "/v1beta/models/" + model + ":batchEmbedContents")
                    .header("x-goog-api-key", apiKey)
                    .body(payload)
                    .retrieve()
                    .body(JsonNode.class);
            JsonNode embeddings = response == null ? null : response.get("embeddings");
            if (embeddings == null || !embeddings.isArray() || embeddings.size() != texts.size()) {
                throw new IllegalStateException("Gemini returned an unexpected number of embeddings");
            }
            List<float[]> vectors = new ArrayList<>(embeddings.size());
            for (JsonNode embedding : embeddings) {
                vectors.add(parseVector(embedding.get("values")));
            }
            return List.copyOf(vectors);
        } catch (org.springframework.web.client.RestClientResponseException e) {
            throw new IllegalStateException("Gemini embedding request failed with HTTP "
                    + e.getStatusCode().value(), e);
        } catch (RuntimeException e) {
            throw new IllegalStateException("Gemini embedding request failed", e);
        }
    }

    @Override
    public String modelId() {
        return model + ":" + dimensions;
    }

    private float[] embedWithTask(String text, String taskType) {
        ObjectNode payload = embedRequest(text, taskType);
        try {
            JsonNode response = restClient.post()
                    .uri(baseUrl + "/v1beta/models/" + model + ":embedContent")
                    .header("x-goog-api-key", apiKey)
                    .body(payload)
                    .retrieve()
                    .body(JsonNode.class);
            JsonNode embedding = response == null ? null : response.get("embedding");
            return parseVector(embedding == null ? null : embedding.get("values"));
        } catch (org.springframework.web.client.RestClientResponseException e) {
            throw new IllegalStateException("Gemini embedding request failed with HTTP "
                    + e.getStatusCode().value(), e);
        } catch (RuntimeException e) {
            throw new IllegalStateException("Gemini embedding request failed", e);
        }
    }

    private ObjectNode embedRequest(String text, String taskType) {
        ObjectNode request = objectMapper.createObjectNode()
                .put("model", "models/" + model)
                .put("taskType", taskType)
                .put("outputDimensionality", dimensions);
        request.putObject("content").putArray("parts").addObject().put("text", text);
        return request;
    }

    private float[] parseVector(JsonNode values) {
        if (values == null || !values.isArray() || values.size() != dimensions) {
            throw new IllegalStateException("Gemini embedding dimension does not match configured database dimension");
        }
        float[] vector = new float[values.size()];
        for (int i = 0; i < vector.length; i++) {
            JsonNode value = values.get(i);
            if (!value.isNumber() || !Float.isFinite(value.floatValue())) {
                throw new IllegalStateException("Gemini returned an invalid embedding value");
            }
            vector[i] = value.floatValue();
        }
        return vector;
    }

    private static String requireModelName(String model) {
        if (model == null || !MODEL_NAME.matcher(model).matches()) {
            throw new IllegalArgumentException("Gemini embedding model name contains unsupported characters");
        }
        return model;
    }
}
