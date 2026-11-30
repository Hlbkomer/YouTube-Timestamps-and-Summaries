import Foundation

/// One transcript-only call per result, using the same production Summary
/// prompt and timestamp validation as the existing providers.
final class GeminiGenerationService {
    private let client: GeminiAPIClient

    init(client: GeminiAPIClient = GeminiAPIClient()) {
        self.client = client
    }

    func generateTimestamps(
        transcript: String, model: String,
        languageCode: String = "", languageLabel: String = "",
        durationSeconds: Double = 0
    ) async -> [String: Any] {
        return await generate(
            kind: "geminiTimestamps", transcript: transcript, model: model,
            languageCode: languageCode, languageLabel: languageLabel, durationSeconds: durationSeconds,
            instructions: ProviderChapterPrompt.instructions,
            prompt: ProviderChapterPrompt.prompt(
                transcript: transcript, languageCode: languageCode, languageLabel: languageLabel
            )
        )
    }

    func generateSummary(
        transcript: String, model: String,
        languageCode: String = "", languageLabel: String = "",
        videoContext: ProviderVideoContext? = nil
    ) async -> [String: Any] {
        let request = ProviderSummaryPromptBuilder.makeRequest(
            version: .production, transcript: transcript.trimmingCharacters(in: .whitespacesAndNewlines),
            languageCode: languageCode, languageLabel: languageLabel, videoContext: videoContext ?? ProviderVideoContext()
        )
        return await generate(
            kind: "geminiSummary", transcript: transcript, model: model,
            languageCode: languageCode, languageLabel: languageLabel,
            instructions: request.instructions, prompt: request.prompt
        )
    }

    private func generate(
        kind: String, transcript: String, model: String,
        languageCode: String, languageLabel: String, durationSeconds: Double = 0, instructions: String, prompt: String
    ) async -> [String: Any] {
        let started = Date()
        let requestedModel = model.trimmingCharacters(in: .whitespacesAndNewlines)
        let safeModel = requestedModel.isEmpty ? GenerationSettings.defaultGeminiModelID : requestedModel
        var debug: [String: Any] = [
            "layer": "native", "kind": kind, "provider": GenerationSettings.geminiProviderID,
            "model": safeModel, "providerModel": safeModel, "inputMode": "transcript",
            "languageCode": languageCode, "languageLabel": languageLabel,
            "reasoningEffort": GenerationSettings.geminiThinkingLevel.lowercased(),
        ]
        do {
            guard !transcript.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                throw GeminiAPIError.requestFailed("This video does not have an available transcript.")
            }
            if kind == "geminiTimestamps" { try ProviderTimestampText.requireDuration(durationSeconds) }
            let response = try await client.generate(instructions: instructions, prompt: prompt, model: safeModel)
            let returnedModel = response.modelVersion?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let resolvedModel = returnedModel.isEmpty ? safeModel : returnedModel
            let engineLabel = GenerationSettings.modelLabel(for: resolvedModel, providerID: GenerationSettings.geminiProviderID)
            debug["providerModel"] = resolvedModel
            debug["engineLabel"] = engineLabel
            debug["responseTextLength"] = response.text.count
            for (key, value) in response.metrics { debug[key] = value }
            let text: String
            if kind == "geminiTimestamps" {
                debug["acceptedChapterCount"] = 0
                text = try ProviderTimestampText.parsed(response.text, durationSeconds: durationSeconds)
            } else {
                text = response.text
            }
            if kind == "geminiTimestamps" {
                debug["acceptedChapterCount"] = text.split(whereSeparator: \.isNewline).count
            }
            guard !text.isEmpty else {
                throw GeminiAPIError.requestFailed("Gemini did not return usable \(kind == "geminiTimestamps" ? "timestamps" : "summary text").")
            }
            debug["durationMs"] = Int(Date().timeIntervalSince(started) * 1_000)
            debug["textLength"] = text.count
            return ["ok": true, "text": text, "engineLabel": engineLabel, "debug": debug]
        } catch {
            debug["durationMs"] = Int(Date().timeIntervalSince(started) * 1_000)
            // Transport errors are mapped to fixed messages before reaching here.
            let message = error is GeminiAPIError || error is ProviderTimestampError
                ? error.localizedDescription
                : "The Gemini request could not be completed. Check your connection and API key."
            debug["detail"] = message
            return ["ok": false, "error": message, "debug": debug]
        }
    }
}
