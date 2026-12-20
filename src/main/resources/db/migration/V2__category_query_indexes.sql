create index if not exists idx_document_meta_category_id
    on document_meta(category_id);

create index if not exists idx_document_category_rule_confidence
    on document_category(confidence)
    where source = 'RULE';
