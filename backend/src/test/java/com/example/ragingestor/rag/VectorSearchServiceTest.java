package com.example.ragingestor.rag;

import com.example.ragingestor.domain.CategoryClassifier;
import com.example.ragingestor.domain.ChunkVectorRepository;
import com.example.ragingestor.domain.ChunkVectorRepository.ScoredChunk;
import com.example.ragingestor.observability.EdifyMetrics;
import com.example.ragingestor.security.Role;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class VectorSearchServiceTest {

    @Test
    void softlyBoostsPredictedCategoryWithoutRemovingOtherCandidates() {
        EmbeddingProvider embeddings = mock(EmbeddingProvider.class);
        EmbeddingCache cache = mock(EmbeddingCache.class);
        ChunkVectorRepository repository = mock(ChunkVectorRepository.class);
        Reranker reranker = mock(Reranker.class);
        String query = "How do I deploy the engineering API?";
        float[] embedding = {0.1f};
        ScoredChunk finance = chunk("finance", 0.70);
        ScoredChunk engineering = chunk("engineering", 0.69);
        when(cache.embedQuery(embeddings, query)).thenReturn(embedding);
        when(repository.vectorTopK(embedding, Role.READ, RetrievalFilters.empty(), 20))
                .thenReturn(List.of(finance, engineering));
        when(repository.keywordTopK(query, Role.READ, RetrievalFilters.empty(), 20)).thenReturn(List.of());
        when(reranker.rerank(anyList(), anyList(), eq(20))).thenReturn(List.of(finance, engineering));

        VectorSearchService service = new VectorSearchService(embeddings, cache, repository, reranker,
                new EdifyMetrics(new SimpleMeterRegistry()), new CategoryClassifier());

        List<ScoredChunk> result = service.search(query, Role.READ, RetrievalFilters.empty());

        assertEquals(List.of(engineering.chunkId(), finance.chunkId()),
                result.stream().map(ScoredChunk::chunkId).toList());
        assertEquals(2, result.size(), "A predicted category is a ranking boost, not a hard filter");
    }

    private static ScoredChunk chunk(String slug, double score) {
        return new ScoredChunk(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                slug + ".txt", "content", Role.READ, score, slug, null, null);
    }
}
