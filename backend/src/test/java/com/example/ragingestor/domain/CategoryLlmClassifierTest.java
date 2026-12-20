package com.example.ragingestor.domain;

import com.example.ragingestor.rag.LlmProvider;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CategoryLlmClassifierTest {

    @Test
    void acceptsOnlyKnownLabelsWithFiniteConfidence() {
        LlmProvider llm = mock(LlmProvider.class);
        when(llm.complete(anyString(), anyString())).thenReturn("{\"slug\":\"security\",\"confidence\":0.91}");
        CategoryLlmClassifier classifier = new CategoryLlmClassifier(llm, new ObjectMapper());

        var result = classifier.classify("incident.txt", "Details about an incident.");

        assertTrue(result.isPresent());
        assertEquals("security", result.get().slug());
        assertEquals("LLM", result.get().source());
        assertFalse(result.get().needsReview());
        verify(llm).complete(anyString(), contains("Details about an incident."));
    }

    @Test
    void rejectsUnknownLabelsAndOutOfRangeConfidenceForReviewFallback() {
        LlmProvider llm = mock(LlmProvider.class);
        when(llm.complete(anyString(), anyString()))
                .thenReturn("{\"slug\":\"unknown\",\"confidence\":0.99}");
        CategoryLlmClassifier classifier = new CategoryLlmClassifier(llm, new ObjectMapper());

        assertTrue(classifier.classify("notes.txt", "miscellaneous").isEmpty());

        when(llm.complete(anyString(), anyString()))
                .thenReturn("{\"slug\":\"engineering\",\"confidence\":1.5}");
        assertTrue(classifier.classify("notes.txt", "miscellaneous").isEmpty());
    }
}
