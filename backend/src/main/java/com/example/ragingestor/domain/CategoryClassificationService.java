package com.example.ragingestor.domain;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class CategoryClassificationService {

    private final JdbcTemplate jdbcTemplate;
    private final CategoryClassifier classifier;
    private final CategoryLlmClassifier llmClassifier;

    public CategoryClassificationService(JdbcTemplate jdbcTemplate, CategoryClassifier classifier,
                                         CategoryLlmClassifier llmClassifier) {
        this.jdbcTemplate = jdbcTemplate;
        this.classifier = classifier;
        this.llmClassifier = llmClassifier;
    }

    @Transactional
    public void classify(UUID documentId, String filename, String extractedText) {
        DocumentCategory current = jdbcTemplate.query("""
                select d.category_id,
                       exists (select 1 from document_category dc
                               where dc.document_id = d.id and dc.source = 'MANUAL') as manually_assigned,
                       exists (select 1 from document_category dc
                               where dc.document_id = d.id) as has_association,
                       d.tags
                from document_meta d
                where d.id = ?
                """, (rs, rowNum) -> new DocumentCategory(
                (UUID) rs.getObject("category_id"),
                rs.getBoolean("manually_assigned"),
                rs.getBoolean("has_association"),
                rs.getString("tags")), documentId).stream().findFirst()
                .orElseThrow(() -> new IllegalStateException(
                        "Document not found while assigning an ingestion category"));

        if (current.categoryId() != null && current.manuallyAssigned()) return;
        if (current.categoryId() != null && !current.hasAssociation()) {
            jdbcTemplate.update("""
                    insert into document_category (document_id, category_id, confidence, source, is_primary)
                    values (?, ?, 1.0, 'MANUAL', true)
                    """, documentId, current.categoryId());
            return;
        }

        String tags = current.tags() == null ? "" : current.tags().replace(',', ' ');
        String text = ((filename == null ? "" : filename) + " " + tags + " "
                + (extractedText == null ? "" : extractedText.substring(0, Math.min(20_000, extractedText.length()))));
        CategoryClassifier.Classification ruleClassification = classifier.classify(text);
        CategoryClassifier.Classification classification = ruleClassification.needsReview()
                ? llmClassifier.classify(filename, text).orElse(ruleClassification)
                : ruleClassification;
        UUID categoryId = jdbcTemplate.query(
                "select id from category where slug = ?", (rs, rowNum) -> (UUID) rs.getObject("id"),
                classification.slug()).stream().findFirst()
                .orElseThrow(() -> new IllegalStateException("Missing seeded category: " + classification.slug()));

        jdbcTemplate.update("update document_meta set category_id = ? where id = ?", categoryId, documentId);
        jdbcTemplate.update("delete from document_category where document_id = ? and source <> 'MANUAL'", documentId);
        jdbcTemplate.update("""
                insert into document_category
                    (document_id, category_id, confidence, source, is_primary)
                values (?, ?, ?, ?, true)
                on conflict (document_id, category_id) do update
                set confidence = excluded.confidence, source = excluded.source, is_primary = true
                """, documentId, categoryId, classification.confidence(), classification.source());
    }

    private record DocumentCategory(UUID categoryId, boolean manuallyAssigned,
                                    boolean hasAssociation, String tags) {}
}
