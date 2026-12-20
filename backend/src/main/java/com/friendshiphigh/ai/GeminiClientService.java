package com.friendshiphigh.ai;

import com.friendshiphigh.common.BadRequestException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Lightweight HTTP client for Google's Gemini REST API
 * ({@code /v1beta/models/{model}:generateContent}) using Spring's {@link RestClient}.
 * Starts cleanly even when {@code GEMINI_API_KEY} is blank.
 */
@Slf4j
@Service
public class GeminiClientService {

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String model;

    public GeminiClientService(
            ObjectMapper objectMapper,
            @Value("${gemini.api.key:}") String apiKey,
            @Value("${gemini.api.model:gemini-2.5-flash}") String model,
            @Value("${gemini.api.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl) {
        this.objectMapper = objectMapper;
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.model = (model != null && !model.isBlank()) ? model.trim() : "gemini-2.5-flash";
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .build();

        if (!isConfigured()) {
            log.warn("GEMINI_API_KEY is not configured. AI endpoints will return safe fallback responses.");
        }
    }

    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    public String getModel() {
        return model;
    }

    public String generateText(String systemInstruction, String userPrompt) {
        if (!isConfigured()) {
            throw new IllegalStateException("Gemini API key is not configured");
        }

        Map<String, Object> body = new LinkedHashMap<>();
        if (systemInstruction != null && !systemInstruction.isBlank()) {
            body.put("system_instruction", Map.of(
                    "parts", List.of(Map.of("text", systemInstruction))
            ));
        }
        body.put("contents", List.of(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", userPrompt))
        )));
        body.put("generationConfig", Map.of("temperature", 0.2));

        String rawResponse = invokeGenerateContent(body);
        return extractTextFromResponse(rawResponse);
    }

    public JsonNode generateJsonFromImage(
            String systemInstruction,
            String userPrompt,
            byte[] imageBytes,
            String mimeType) {
        if (!isConfigured()) {
            throw new IllegalStateException("Gemini API key is not configured");
        }

        String base64Data = Base64.getEncoder().encodeToString(imageBytes);

        Map<String, Object> body = new LinkedHashMap<>();
        if (systemInstruction != null && !systemInstruction.isBlank()) {
            body.put("system_instruction", Map.of(
                    "parts", List.of(Map.of("text", systemInstruction))
            ));
        }
        body.put("contents", List.of(Map.of(
                "role", "user",
                "parts", List.of(
                        Map.of("text", userPrompt),
                        Map.of("inline_data", Map.of(
                                "mime_type", mimeType,
                                "data", base64Data
                        ))
                )
        )));
        body.put("generationConfig", Map.of(
                "responseMimeType", "application/json",
                "temperature", 0.1
        ));

        String rawResponse = invokeGenerateContent(body);
        String jsonText = stripCodeFences(extractTextFromResponse(rawResponse));
        try {
            return objectMapper.readTree(jsonText);
        } catch (Exception ex) {
            log.warn("Failed to parse Gemini structured JSON output: {}", ex.getMessage());
            throw new BadRequestException("Gemini returned an unreadable structured response. Please retry with a clearer image.");
        }
    }

    private String invokeGenerateContent(Map<String, Object> requestBody) {
        try {
            String response = restClient.post()
                    .uri("/models/{model}:generateContent", model)
                    .header("x-goog-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(requestBody)
                    .retrieve()
                    .body(String.class);
            if (response == null || response.isBlank()) {
                throw new BadRequestException("Empty response received from Gemini API");
            }
            return response;
        } catch (RestClientException ex) {
            log.warn("Gemini API call failed: {}", ex.getMessage());
            throw new BadRequestException("Unable to reach Gemini AI service right now. Please try again later.");
        }
    }

    private String extractTextFromResponse(String rawJson) {
        try {
            JsonNode root = objectMapper.readTree(rawJson);
            JsonNode candidates = root.path("candidates");
            if (!candidates.isArray() || candidates.isEmpty()) {
                throw new BadRequestException("Gemini did not return any response candidates");
            }
            JsonNode parts = candidates.get(0).path("content").path("parts");
            if (!parts.isArray() || parts.isEmpty()) {
                throw new BadRequestException("Gemini returned an empty response");
            }
            StringBuilder sb = new StringBuilder();
            for (JsonNode part : parts) {
                JsonNode textNode = part.get("text");
                if (textNode != null && !textNode.isNull()) {
                    sb.append(textNode.asText());
                }
            }
            String result = sb.toString().trim();
            if (result.isEmpty()) {
                throw new BadRequestException("Gemini returned blank content");
            }
            return result;
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Failed to parse Gemini API envelope: {}", ex.getMessage());
            throw new BadRequestException("Failed to parse response from Gemini AI service");
        }
    }

    private static String stripCodeFences(String text) {
        String trimmed = text.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
        }
        return trimmed.trim();
    }
}
