package com.example.ragingestor.storage;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectResponse;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectResponse;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class S3ObjectStorageServiceTest {

    @Test
    void storesObjectsWithBucketKeyAndContentType() {
        S3Client s3Client = mock(S3Client.class);
        S3ObjectStorageService storage = new S3ObjectStorageService(s3Client, "documents");
        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class)))
                .thenReturn(PutObjectResponse.builder().build());

        storage.put("user/file.pdf", new byte[]{1, 2, 3}, "application/pdf");

        ArgumentCaptor<PutObjectRequest> request = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3Client).putObject(request.capture(), any(RequestBody.class));
        assertEquals("documents", request.getValue().bucket());
        assertEquals("user/file.pdf", request.getValue().key());
        assertEquals("application/pdf", request.getValue().contentType());
    }

    @Test
    void readsObjectBytesFromConfiguredBucket() {
        S3Client s3Client = mock(S3Client.class);
        S3ObjectStorageService storage = new S3ObjectStorageService(s3Client, "documents");
        byte[] content = new byte[]{4, 5, 6};
        when(s3Client.getObjectAsBytes(any(GetObjectRequest.class)))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), content));

        assertArrayEquals(content, storage.get("user/file.pdf"));

        ArgumentCaptor<GetObjectRequest> request = ArgumentCaptor.forClass(GetObjectRequest.class);
        verify(s3Client).getObjectAsBytes(request.capture());
        assertEquals("documents", request.getValue().bucket());
        assertEquals("user/file.pdf", request.getValue().key());
    }

    @Test
    void deletesObjectFromConfiguredBucket() {
        S3Client s3Client = mock(S3Client.class);
        S3ObjectStorageService storage = new S3ObjectStorageService(s3Client, "documents");
        when(s3Client.deleteObject(any(DeleteObjectRequest.class)))
                .thenReturn(DeleteObjectResponse.builder().build());

        storage.delete("user/file.pdf");

        ArgumentCaptor<DeleteObjectRequest> request = ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3Client).deleteObject(request.capture());
        assertEquals("documents", request.getValue().bucket());
        assertEquals("user/file.pdf", request.getValue().key());
    }
}
