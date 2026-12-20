package com.example.ragingestor.integration;

import com.example.ragingestor.domain.ChunkVectorRepository;
import com.example.ragingestor.domain.CategoryClassificationService;
import com.example.ragingestor.domain.CategoryClassifier;
import com.example.ragingestor.domain.CategoryLlmClassifier;
import com.example.ragingestor.rag.RetrievalFilters;
import com.example.ragingestor.security.Role;
import io.lettuce.core.RedisClient;
import org.apache.kafka.clients.admin.AdminClient;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.clients.producer.KafkaProducer;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.apache.kafka.common.serialization.StringSerializer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeAll;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.KafkaContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.time.Duration;
import java.util.TimeZone;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@Testcontainers(disabledWithoutDocker = true)
class InfrastructureIntegrationTest {

    @BeforeAll
    static void usePostgresCompatibleTimeZone() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }

    @Container
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres"));

    @Container
    private static final GenericContainer<?> REDIS = new GenericContainer<>(
            DockerImageName.parse("redis:7.4-alpine")).withExposedPorts(6379);

    @Container
    private static final KafkaContainer KAFKA = new KafkaContainer(
            DockerImageName.parse("confluentinc/cp-kafka:7.6.1"));

    @Test
    void persistsVectorsCachesValuesAndDeliversKafkaEvents() throws Exception {
        verifyPostgresRetrievalAuthorization();

        RedisClient redis = RedisClient.create("redis://" + REDIS.getHost() + ":" + REDIS.getMappedPort(6379));
        try (var connection = redis.connect()) {
            String key = "edify:integration:" + UUID.randomUUID();
            connection.sync().set(key, "cached");
            assertEquals("cached", connection.sync().get(key));
        } finally {
            redis.shutdown();
        }

        String topic = "edify.integration." + UUID.randomUUID();
        try (AdminClient admin = AdminClient.create(Map.of("bootstrap.servers", KAFKA.getBootstrapServers()))) {
            admin.createTopics(List.of(new NewTopic(topic, 1, (short) 1))).all().get();
        }

        Properties consumerConfig = new Properties();
        consumerConfig.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA.getBootstrapServers());
        consumerConfig.put(ConsumerConfig.GROUP_ID_CONFIG, "edify-integration-" + UUID.randomUUID());
        consumerConfig.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class.getName());
        consumerConfig.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class.getName());
        consumerConfig.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");

        Properties producerConfig = new Properties();
        producerConfig.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA.getBootstrapServers());
        producerConfig.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
        producerConfig.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());

        try (KafkaConsumer<String, String> consumer = new KafkaConsumer<>(consumerConfig);
             KafkaProducer<String, String> producer = new KafkaProducer<>(producerConfig)) {
            TopicPartition partition = new TopicPartition(topic, 0);
            consumer.assign(List.of(partition));
            consumer.seekToBeginning(List.of(partition));
            producer.send(new ProducerRecord<>(topic, "document-1", "uploaded")).get();

            long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
            boolean received = false;
            while (!received && System.nanoTime() < deadline) {
                for (ConsumerRecord<String, String> record : consumer.poll(Duration.ofMillis(250))) {
                    if ("uploaded".equals(record.value())) {
                        received = true;
                        break;
                    }
                }
            }
            assertTrue(received, "Kafka should deliver the published event");
        }
    }

    private void verifyPostgresRetrievalAuthorization() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway flyway = Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .load();
        assertEquals(2, flyway.migrate().migrationsExecuted);
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        assertEquals(9, jdbc.queryForObject("select count(*) from category", Integer.class));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from pg_indexes where indexname = 'idx_chunk_embedding_hnsw'",
                Integer.class));
        verifyExistingDatabaseBaseline();
        ChunkVectorRepository repository = new ChunkVectorRepository(jdbc);

        UUID ownerId = UUID.randomUUID();
        UUID folderId = UUID.randomUUID();
        UUID documentId = UUID.randomUUID();
        UUID chunkId = UUID.randomUUID();
        jdbc.update("insert into app_user (id, email, role) values (?, ?, 'READ')",
                ownerId, ownerId + "@integration.test");
        jdbc.update("insert into folder (id, name, created_by, min_role_required) values (?, ?, ?, 'CUSTODIAN')",
                folderId, "Restricted", ownerId);
        jdbc.update("""
                insert into document_meta
                    (id, filename, uploaded_by, folder_id, min_role_required, status)
                values (?, 'restricted.txt', ?, ?, 'READ', 'READY')
                """, documentId, ownerId, folderId);
        jdbc.update("""
                insert into document_chunk
                    (id, document_id, chunk_index, content, min_role_required, created_by)
                values (?, ?, 0, 'confidential operations procedure', 'READ', ?)
                """, chunkId, documentId, ownerId);
        float[] embedding = new float[1024];
        embedding[0] = 1f;
        repository.upsertEmbedding(chunkId, embedding);

        CategoryLlmClassifier llmClassifier = mock(CategoryLlmClassifier.class);
        when(llmClassifier.classify(anyString(), anyString())).thenReturn(Optional.empty());
        CategoryClassificationService classifier = new CategoryClassificationService(
                jdbc, new CategoryClassifier(), llmClassifier);
        classifier.classify(documentId, "engineering-runbook.txt", "Use the deployment API and software architecture.");
        UUID engineeringCategory = jdbc.queryForObject(
                "select id from category where slug = 'engineering'", UUID.class);
        assertEquals(engineeringCategory, jdbc.queryForObject(
                "select category_id from document_meta where id = ?", UUID.class, documentId));
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from document_category
                where document_id = ? and category_id = ? and source = 'RULE' and confidence >= 0.6
                """, Integer.class, documentId, engineeringCategory));

        UUID legalCategory = jdbc.queryForObject("select id from category where slug = 'legal'", UUID.class);
        jdbc.update("update document_meta set category_id = ? where id = ?", legalCategory, documentId);
        jdbc.update("delete from document_category where document_id = ?", documentId);
        jdbc.update("""
                insert into document_category (document_id, category_id, confidence, source, is_primary)
                values (?, ?, 1.0, 'MANUAL', true)
                """, documentId, legalCategory);
        classifier.classify(documentId, "security-incident.txt", "Security incident response and threat analysis.");
        assertEquals(legalCategory, jdbc.queryForObject(
                "select category_id from document_meta where id = ?", UUID.class, documentId));

        UUID reviewDocumentId = UUID.randomUUID();
        jdbc.update("""
                insert into document_meta (id, filename, uploaded_by, min_role_required, status)
                values (?, 'misc.txt', ?, 'READ', 'READY')
                """, reviewDocumentId, ownerId);
        classifier.classify(reviewDocumentId, "misc.txt", "An uncategorized note.");
        assertEquals(1, jdbc.queryForObject("""
                select count(*) from document_category
                where document_id = ? and source = 'RULE' and confidence < 0.6
                """, Integer.class, reviewDocumentId));

        assertTrue(repository.vectorTopK(embedding, Role.READ, RetrievalFilters.empty(), 6).isEmpty());
        assertTrue(repository.keywordTopK("confidential operations", Role.READ,
                RetrievalFilters.empty(), 6).isEmpty());
        assertEquals(1, repository.vectorTopK(embedding, Role.CUSTODIAN, RetrievalFilters.empty(), 6).size());
        assertEquals(1, repository.keywordTopK("confidential operations", Role.CUSTODIAN,
                RetrievalFilters.empty(), 6).size());
        assertEquals(1, repository.vectorTopK(embedding, Role.CUSTODIAN,
                new RetrievalFilters(null, null, List.of(), null, legalCategory), 6).size());
        assertTrue(repository.vectorTopK(embedding, Role.CUSTODIAN,
                new RetrievalFilters(null, null, List.of(), null, engineeringCategory), 6).isEmpty());
    }

    private void verifyExistingDatabaseBaseline() {
        JdbcTemplate adminJdbc = new JdbcTemplate(new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
        adminJdbc.execute("create database phase0_existing");
        String baseUrl = POSTGRES.getJdbcUrl();
        String existingUrl = baseUrl.substring(0, baseUrl.lastIndexOf('/') + 1) + "phase0_existing";
        DriverManagerDataSource existingDataSource = new DriverManagerDataSource(
                existingUrl, POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure()
                .dataSource(existingDataSource)
                .locations("classpath:db/migration")
                .load()
                .migrate();
        new JdbcTemplate(existingDataSource).execute("drop table flyway_schema_history");

        Flyway existingFlyway = Flyway.configure()
                .dataSource(existingDataSource)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .baselineVersion(MigrationVersion.fromVersion("0"))
                .load();
        assertEquals(2, existingFlyway.migrate().migrationsExecuted);
        assertEquals("1", new JdbcTemplate(existingDataSource).queryForObject(
                "select version from flyway_schema_history where success = true and version = '1'",
                String.class));
        assertEquals("2", new JdbcTemplate(existingDataSource).queryForObject(
                "select version from flyway_schema_history where success = true and version = '2'",
                String.class));
    }
}
