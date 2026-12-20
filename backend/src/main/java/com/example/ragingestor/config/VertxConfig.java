package com.example.ragingestor.config;

import com.example.ragingestor.ingestion.IngestionVerticle;
import com.example.ragingestor.ingestion.dto.IngestionDtos.*;
import io.vertx.core.Vertx;
import io.vertx.ext.web.client.WebClient;
import jakarta.annotation.PreDestroy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.context.event.EventListener;


@Configuration
public class VertxConfig {

    private Vertx vertx;

    @Bean
    public Vertx vertx() {
        this.vertx = Vertx.vertx();
        registerCodecs(this.vertx);
        return this.vertx;
    }

    private void registerCodecs(Vertx vertx) {
        vertx.eventBus().registerDefaultCodec(DeleteDocumentCommand.class,
                new JavaSerializationCodec<>(DeleteDocumentCommand.class));
        vertx.eventBus().registerDefaultCodec(IngestionResult.class,
                new JavaSerializationCodec<>(IngestionResult.class));
    }

    @Bean
    public WebClient webClient(Vertx vertx) {
        return WebClient.create(vertx);
    }

    @EventListener(ContextRefreshedEvent.class)
    public void deployVerticles(ContextRefreshedEvent event) {
        IngestionVerticle verticle = event.getApplicationContext().getBean(IngestionVerticle.class);
        vertx.deployVerticle(verticle);
    }

    @PreDestroy
    public void shutdown() {
        if (vertx != null) {
            vertx.close();
        }
    }
}
