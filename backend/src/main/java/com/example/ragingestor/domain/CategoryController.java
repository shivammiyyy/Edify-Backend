package com.example.ragingestor.domain;

import com.example.ragingestor.ingestion.DocumentNotFoundException;
import com.example.ragingestor.security.AppPrincipal;
import com.example.ragingestor.security.AuthorizationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/categories")
@Tag(name = "Categories", description = "Workspace category taxonomy")
public class CategoryController {

    public record CategoryView(UUID id, String name, String slug, String description, String color,
                               long documentCount) {}
    public record CategoryReviewView(UUID documentId, String filename, UUID categoryId,
                                     String categoryName, double confidence, Instant createdAt) {}
    public record CategoryUpdateRequest(@NotBlank @Size(max = 80) String name,
                                        @NotBlank @Size(max = 255) String description,
                                        @NotBlank @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color) {}

    private final JdbcTemplate jdbcTemplate;
    private final DocumentMetaRepository documentMetaRepository;
    private final AuthorizationService authorizationService;

    public CategoryController(JdbcTemplate jdbcTemplate,
                              DocumentMetaRepository documentMetaRepository,
                              AuthorizationService authorizationService) {
        this.jdbcTemplate = jdbcTemplate;
        this.documentMetaRepository = documentMetaRepository;
        this.authorizationService = authorizationService;
    }

    @GetMapping
    @PreAuthorize("hasRole('READ')")
    @Operation(summary = "List categories and visible document counts")
    public List<CategoryView> list(@AuthenticationPrincipal AppPrincipal principal) {
        List<CategoryView> categories = jdbcTemplate.query("""
                select id, name, slug, description, color
                from category
                order by name
                """, (rs, rowNum) -> new CategoryView(
                        (UUID) rs.getObject("id"),
                        rs.getString("name"),
                        rs.getString("slug"),
                        rs.getString("description"),
                        rs.getString("color"),
                        0L));
        List<DocumentMeta> documents = documentMetaRepository.findAll().stream()
                .filter(document -> authorizationService.canReadDocument(document, principal.getRole()))
                .toList();
        var documentCategories = jdbcTemplate.query(
                "select document_id, category_id from document_category",
                (rs, rowNum) -> java.util.Map.entry(
                        (UUID) rs.getObject("document_id"), (UUID) rs.getObject("category_id")))
                .stream()
                .collect(java.util.stream.Collectors.groupingBy(
                        java.util.Map.Entry::getKey,
                        java.util.stream.Collectors.mapping(java.util.Map.Entry::getValue,
                                java.util.stream.Collectors.toSet())));
        return categories.stream().map(category -> {
            long count = documents.stream().filter(document ->
                    category.id().equals(document.getCategoryId())
                            || documentCategories.getOrDefault(document.getId(), java.util.Set.of())
                                    .contains(category.id())
            ).count();
            return new CategoryView(category.id(), category.name(), category.slug(),
                    category.description(), category.color(), count);
        }).toList();
    }

    @GetMapping("/review")
    @PreAuthorize("hasRole('READ')")
    @Operation(summary = "List visible documents with low-confidence automatic categories")
    public List<CategoryReviewView> review(@AuthenticationPrincipal AppPrincipal principal) {
        var readableDocumentIds = documentMetaRepository.findAll().stream()
                .filter(document -> authorizationService.canReadDocument(document, principal.getRole()))
                .map(DocumentMeta::getId)
                .collect(java.util.stream.Collectors.toSet());
        return jdbcTemplate.query("""
                select d.id as document_id, d.filename, dc.category_id, c.name as category_name,
                       dc.confidence, d.created_at
                from document_category dc
                join document_meta d on d.id = dc.document_id
                join category c on c.id = dc.category_id
                where dc.source in ('RULE', 'LLM') and dc.confidence < ?
                  and d.status <> 'DELETED'
                order by d.created_at desc
                """, (rs, rowNum) -> new CategoryReviewView(
                (UUID) rs.getObject("document_id"), rs.getString("filename"),
                (UUID) rs.getObject("category_id"), rs.getString("category_name"),
                rs.getDouble("confidence"), rs.getTimestamp("created_at").toInstant()),
                CategoryClassifier.reviewThreshold()).stream()
                .filter(item -> readableDocumentIds.contains(item.documentId()))
                .toList();
    }

    @PutMapping("/{categoryId}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Update category display metadata")
    @SecurityRequirement(name = "csrfToken")
    @Transactional
    public void update(@PathVariable UUID categoryId, @Valid @RequestBody CategoryUpdateRequest request) {
        Integer duplicate = jdbcTemplate.queryForObject("""
                select count(*) from category
                where lower(name) = lower(?) and id <> ?
                """, Integer.class, request.name().trim(), categoryId);
        if (duplicate != null && duplicate > 0) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT, "A category with this name already exists");
        }
        int changed = jdbcTemplate.update("""
                update category set name = ?, description = ?, color = ?
                where id = ?
                """, request.name().trim(), request.description().trim(), request.color(), categoryId);
        if (changed == 0) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.NOT_FOUND, "Category not found");
        }
    }

    @PutMapping("/documents/{documentId}")
    @PreAuthorize("hasRole('WRITE')")
    @Operation(summary = "Assign a category to a document")
    @SecurityRequirement(name = "csrfToken")
    @Transactional
    public void assign(@PathVariable UUID documentId, @RequestBody AssignRequest request,
                       @AuthenticationPrincipal AppPrincipal principal) {
        DocumentMeta document = documentMetaRepository.findById(documentId)
                .orElseThrow(() -> new DocumentNotFoundException("document not found: " + documentId));
        authorizationService.requireWriteDocument(document, principal.getRole());
        Integer categoryExists = jdbcTemplate.queryForObject(
                "select count(*) from category where id = ?", Integer.class, request.categoryId());
        if (categoryExists == null || categoryExists == 0) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "Unknown category");
        }
        document.setCategoryId(request.categoryId());
        documentMetaRepository.save(document);
        jdbcTemplate.update("delete from document_category where document_id = ?", documentId);
        jdbcTemplate.update("""
                insert into document_category
                    (document_id, category_id, confidence, source, is_primary)
                values (?, ?, 1.0, 'MANUAL', true)
                """, documentId, request.categoryId());
    }

    public record AssignRequest(UUID categoryId) {}
}
