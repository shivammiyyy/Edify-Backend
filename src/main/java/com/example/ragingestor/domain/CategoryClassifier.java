package com.example.ragingestor.domain;

import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

@Component
public class CategoryClassifier {

    private static final double REVIEW_THRESHOLD = 0.60;
    private static final Map<String, String[]> KEYWORDS = new LinkedHashMap<>();

    static {
        KEYWORDS.put("hr", new String[]{"human resources", "employee", "leave", "benefit", "payroll", "onboarding", "hr"});
        KEYWORDS.put("engineering", new String[]{"engineering", "code", "api", "architecture", "deploy", "technical", "software", "runbook"});
        KEYWORDS.put("legal", new String[]{"legal", "contract", "compliance", "privacy", "terms", "regulation"});
        KEYWORDS.put("finance", new String[]{"finance", "invoice", "budget", "expense", "revenue", "accounting"});
        KEYWORDS.put("it", new String[]{"it support", "device", "network", "infrastructure", "laptop", "helpdesk"});
        KEYWORDS.put("security", new String[]{"security", "incident", "threat", "vulnerability", "access control"});
        KEYWORDS.put("sales", new String[]{"sales", "pipeline", "proposal", "pricing", "crm"});
        KEYWORDS.put("support", new String[]{"customer", "ticket", "support", "service", "faq"});
    }

    public record Classification(String slug, double confidence, boolean needsReview, String source) {}

    public Classification classify(String text) {
        String normalized = text == null ? "" : text.toLowerCase(Locale.ROOT);
        Map<String, Integer> scores = new LinkedHashMap<>();
        KEYWORDS.forEach((slug, keywords) -> {
            int score = 0;
            for (String keyword : keywords) {
                if (containsTerm(normalized, keyword)) score++;
            }
            scores.put(slug, score);
        });

        var ranked = scores.entrySet().stream()
                .filter(entry -> entry.getValue() > 0)
                .sorted(Map.Entry.<String, Integer>comparingByValue(Comparator.reverseOrder()))
                .toList();
        if (ranked.isEmpty()) return new Classification("general", 0.0, true, "RULE");

        int top = ranked.get(0).getValue();
        int second = ranked.size() > 1 ? ranked.get(1).getValue() : 0;
        double confidence = Math.min(0.98, 0.55 + 0.4 * (top - second) / top);
        return new Classification(ranked.get(0).getKey(), confidence,
                confidence < REVIEW_THRESHOLD, "RULE");
    }

    public static double reviewThreshold() {
        return REVIEW_THRESHOLD;
    }

    public static boolean supports(String slug) {
        return "general".equals(slug) || KEYWORDS.containsKey(slug);
    }

    private static boolean containsTerm(String text, String term) {
        return Pattern.compile("(?<![a-z0-9])" + Pattern.quote(term) + "(?![a-z0-9])").matcher(text).find();
    }
}
