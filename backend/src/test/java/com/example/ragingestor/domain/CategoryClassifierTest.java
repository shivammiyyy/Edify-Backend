package com.example.ragingestor.domain;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CategoryClassifierTest {

    private final CategoryClassifier classifier = new CategoryClassifier();

    @Test
    void matchesGoldenCategoryQueries() {
        List<GoldenQuery> goldenQueries = List.of(
                new GoldenQuery("How do I request employee leave?", "hr"),
                new GoldenQuery("What are our payroll and benefits policies?", "hr"),
                new GoldenQuery("Who manages employee onboarding?", "hr"),
                new GoldenQuery("How should engineers deploy the API?", "engineering"),
                new GoldenQuery("Where is the software architecture runbook?", "engineering"),
                new GoldenQuery("How do I deploy code to the software service?", "engineering"),
                new GoldenQuery("What do privacy terms require in this contract?", "legal"),
                new GoldenQuery("Which regulations apply to legal compliance?", "legal"),
                new GoldenQuery("Does this contract satisfy privacy rules?", "legal"),
                new GoldenQuery("How do we submit an invoice for expenses?", "finance"),
                new GoldenQuery("Where is the budget and accounting report?", "finance"),
                new GoldenQuery("What is the revenue expense process?", "finance"),
                new GoldenQuery("How do I configure a laptop on the network?", "it"),
                new GoldenQuery("Where is the infrastructure helpdesk guide?", "it"),
                new GoldenQuery("How do I set up an infrastructure device?", "it"),
                new GoldenQuery("What is the security incident response process?", "security"),
                new GoldenQuery("How do we handle vulnerability and threat reports?", "security"),
                new GoldenQuery("Where do we report a security vulnerability?", "security"),
                new GoldenQuery("How should we update the sales pipeline?", "sales"),
                new GoldenQuery("Where is the CRM pricing proposal?", "sales"),
                new GoldenQuery("What is the CRM sales pricing guide?", "sales"),
                new GoldenQuery("How do I respond to a customer support ticket?", "support"),
                new GoldenQuery("Where is the service FAQ?", "support"),
                new GoldenQuery("How do I open a customer service ticket?", "support")
        );

        for (GoldenQuery golden : goldenQueries) {
            CategoryClassifier.Classification result = classifier.classify(golden.question());
            assertEquals(golden.expectedSlug(), result.slug(), golden.question());
            assertTrue(result.confidence() >= CategoryClassifier.reviewThreshold(), golden.question());
            assertTrue(!result.needsReview(), golden.question());
        }
    }

    @Test
    void marksUnmatchedAndAmbiguousQueriesForReview() {
        assertTrue(classifier.classify("What is the weather today?").needsReview());
        assertTrue(classifier.classify("Should the security team provide support?").needsReview());
    }

    private record GoldenQuery(String question, String expectedSlug) {}
}
