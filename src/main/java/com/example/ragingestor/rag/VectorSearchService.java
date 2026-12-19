package com.example.ragingestor.rag;

import com.example.ragingestor.domain.ChunkVectorRepository;
import com.example.ragingestor.domain.ChunkVectorRepository.ScoredChunk;
import com.example.ragingestor.domain.CategoryClassifier;
import com.example.ragingestor.security.Role;
import com.example.ragingestor.observability.EdifyMetrics;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class VectorSearchService {

    private static final int CANDIDATE_K = 20;
    private static final int TOP_K = 6;

    private final EmbeddingProvider embeddingProvider;
    private final EmbeddingCache embeddingCache;
    private final ChunkVectorRepository chunkVectorRepository;
    private final Reranker reranker;
    private final EdifyMetrics metrics;
    private final CategoryClassifier categoryClassifier;

    public VectorSearchService(EmbeddingProvider embeddingProvider, EmbeddingCache embeddingCache,
                               ChunkVectorRepository chunkVectorRepository, Reranker reranker,
                               EdifyMetrics metrics, CategoryClassifier categoryClassifier) {
        this.embeddingProvider = embeddingProvider;
        this.embeddingCache = embeddingCache;
        this.chunkVectorRepository = chunkVectorRepository;
        this.reranker = reranker;
        this.metrics = metrics;
        this.categoryClassifier = categoryClassifier;
    }

    public List<ScoredChunk> search(String query, Role callerRole, RetrievalFilters filters) {
        float[] queryEmbedding = metrics.time("edify.embedding.duration",
                () -> embeddingCache.embedQuery(embeddingProvider, query));
        return metrics.time("edify.retrieval.duration", () -> retrieve(query, callerRole, filters, queryEmbedding));
    }

    private List<ScoredChunk> retrieve(String query, Role callerRole, RetrievalFilters filters,
                                       float[] queryEmbedding) {
        List<ScoredChunk> vectorResults = chunkVectorRepository.vectorTopK(
                queryEmbedding, callerRole, filters, CANDIDATE_K);
        List<ScoredChunk> keywordResults = chunkVectorRepository.keywordTopK(
                query, callerRole, filters, CANDIDATE_K);
        List<ScoredChunk> ranked = reranker.rerank(vectorResults, keywordResults, CANDIDATE_K);
        CategoryClassifier.Classification predicted = categoryClassifier.classify(query);
        if (predicted.needsReview()) {
            return ranked.stream().limit(TOP_K).toList();
        }
        return ranked.stream()
                .map(chunk -> chunk.categorySlug() != null && chunk.categorySlug().equals(predicted.slug())
                        ? new ScoredChunk(chunk.chunkId(), chunk.documentId(), chunk.documentVersionId(),
                                chunk.documentName(), chunk.content(), chunk.minRoleRequired(),
                                Math.min(1.0, chunk.score() + 0.03), chunk.categorySlug(),
                                chunk.page(), chunk.section())
                        : chunk)
                .sorted(java.util.Comparator.comparingDouble(ScoredChunk::score).reversed())
                .limit(TOP_K)
                .toList();
    }
}
