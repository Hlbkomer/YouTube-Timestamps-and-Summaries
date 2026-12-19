//
//  CodexGenerationService.swift
//  Timestamps & Summaries for YT Extension
//
//  Created by Codex on 26/04/2026.
//

import Foundation
import os.log

enum CodexGenerationError: LocalizedError {
    case missingAccessToken
    case missingTranscript
    case invalidResponse(String)
    case generationFailed(String)

    var errorDescription: String? {
        switch self {
        case .missingAccessToken:
            return "ChatGPT is not connected."
        case .missingTranscript:
            return "This video does not have an available transcript."
        case .invalidResponse(let message), .generationFailed(let message):
            return message
        }
    }
}

final class CodexGenerationService {
    private let logger = Logger(subsystem: "Matuko.YouTube-Timestamps-and-Summaries", category: "CodexGeneration")
    private let endpoint = URL(string: "https://chatgpt.com/backend-api/codex/responses")!
    private let authService = CodexAuthService()
    private let summaryPromptVersion = ProviderSummaryPromptVersion.production

    private struct TextResponse {
        let text: String
        let diagnostics: [String: Any]
    }

    private struct LanguageContext {
        let code: String
        let label: String

        init(code: String, label: String) {
            self.code = code
                .trimmingCharacters(in: .whitespacesAndNewlines)
                .lowercased()
            self.label = label.trimmingCharacters(in: .whitespacesAndNewlines)
        }


    }

    func generateTimestamps(
        transcript: String,
        model: String,
        languageCode: String = "",
        languageLabel: String = "",
        durationSeconds: Double = 0
    ) async -> [String: Any] {
        let startedAt = Date()
        let transcriptText = transcript.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let safeModel = GenerationSettings.usableModelID(model, providerID: GenerationSettings.chatGPTProviderID) else {
            return ["ok": false, "error": "The selected ChatGPT model is unavailable. Choose a model in Settings."]
        }
        let languageContext = LanguageContext(code: languageCode, label: languageLabel)
        var requestAccessToken: String?

        do {
            guard !transcriptText.isEmpty else {
                throw CodexGenerationError.missingTranscript
            }

            let accessToken = try await authService.accessToken()
            requestAccessToken = accessToken
            logger.log("Starting Codex timestamp generation. model=\(safeModel, privacy: .public) transcriptLength=\(transcriptText.count, privacy: .public)")
            let response = try await requestTimestamps(
                transcript: transcriptText,
                accessToken: accessToken,
                model: safeModel,
                languageContext: languageContext
            )
            let cleanedText = try ProviderTimestampText.parsed(response.text, durationSeconds: durationSeconds)
            guard !cleanedText.isEmpty else {
                throw CodexGenerationError.generationFailed("ChatGPT did not return usable timestamps.")
            }

            logger.log("Codex timestamp generation succeeded. model=\(safeModel, privacy: .public) textLength=\(cleanedText.count, privacy: .public)")
            return [
                "ok": true,
                "text": cleanedText,
                "debug": [
                    "layer": "native",
                    "kind": "codexTimestamps",
                    "model": safeModel,
                    "inputMode": "transcript",
                    "languageCode": languageContext.code,
                    "languageLabel": languageContext.label,
                    "durationMs": Int(Date().timeIntervalSince(startedAt) * 1000),
                    "textLength": cleanedText.count,
                ].merging(response.diagnostics) { _, reported in reported },
            ]
        } catch {
            let rawMessage = error.localizedDescription.isEmpty ? String(describing: error) : error.localizedDescription
            let message = error is ProviderTimestampError
                ? rawMessage
                : userFacingErrorMessage(rawMessage, requestAccessToken: requestAccessToken)
            logger.error("Codex timestamp generation failed. model=\(safeModel, privacy: .public) message=\(message, privacy: .private(mask: .hash))")
            return [
                "ok": false,
                "error": message,
                "debug": [
                    "layer": "native",
                    "kind": "codexTimestamps",
                    "model": safeModel,
                    "languageCode": languageContext.code,
                    "languageLabel": languageContext.label,
                    "durationMs": Int(Date().timeIntervalSince(startedAt) * 1000),
                    "detail": message,
                    "invalidChapters": error is ProviderTimestampError,
                ],
            ]
        }
    }

    func generateSummary(
        transcript: String,
        model: String,
        languageCode: String = "",
        languageLabel: String = "",
        videoContext: ProviderVideoContext = ProviderVideoContext()
    ) async -> [String: Any] {
        let startedAt = Date()
        let transcriptText = transcript.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let safeModel = GenerationSettings.usableModelID(model, providerID: GenerationSettings.chatGPTProviderID) else {
            return ["ok": false, "error": "The selected ChatGPT model is unavailable. Choose a model in Settings."]
        }
        let languageContext = LanguageContext(code: languageCode, label: languageLabel)
        var requestAccessToken: String?

        do {
            guard !transcriptText.isEmpty else {
                throw CodexGenerationError.missingTranscript
            }

            let accessToken = try await authService.accessToken()
            requestAccessToken = accessToken
            let summaryRequest = ProviderSummaryPromptBuilder.makeRequest(
                version: summaryPromptVersion,
                transcript: transcriptText,
                languageCode: languageContext.code,
                languageLabel: languageContext.label,
                videoContext: videoContext
            )
            logger.log("Starting Codex summary generation. model=\(safeModel, privacy: .public) transcriptLength=\(transcriptText.count, privacy: .public)")
            let response = try await requestCodexText(
                instructions: summaryRequest.instructions,
                prompt: summaryRequest.prompt,
                accessToken: accessToken,
                model: safeModel,
                emptyResponseMessage: "ChatGPT returned an empty summary response."
            )
            let text = response.text
            guard !text.isEmpty else {
                throw CodexGenerationError.generationFailed("ChatGPT did not return a usable summary.")
            }

            logger.log("Codex summary generation succeeded. model=\(safeModel, privacy: .public) textLength=\(text.count, privacy: .public)")
            return [
                "ok": true,
                "text": text,
                "debug": [
                    "layer": "native",
                    "kind": "codexSummary",
                    "model": safeModel,
                    "inputMode": "transcript",
                    "promptVersion": summaryRequest.version.rawValue,
                    "languageCode": languageContext.code,
                    "languageLabel": languageContext.label,
                    "durationMs": Int(Date().timeIntervalSince(startedAt) * 1000),
                    "textLength": text.count,
                ].merging(response.diagnostics) { _, reported in reported },
            ]
        } catch {
            let rawMessage = error.localizedDescription.isEmpty ? String(describing: error) : error.localizedDescription
            let message = userFacingErrorMessage(rawMessage, requestAccessToken: requestAccessToken)
            logger.error("Codex summary generation failed. model=\(safeModel, privacy: .public) message=\(message, privacy: .private(mask: .hash))")
            return [
                "ok": false,
                "error": message,
                "debug": [
                    "layer": "native",
                    "kind": "codexSummary",
                    "model": safeModel,
                    "languageCode": languageContext.code,
                    "languageLabel": languageContext.label,
                    "durationMs": Int(Date().timeIntervalSince(startedAt) * 1000),
                    "detail": message,
                ],
            ]
        }
    }

    private func requestTimestamps(
        transcript: String,
        accessToken: String,
        model: String,
        languageContext: LanguageContext
    ) async throws -> TextResponse {
        return try await requestCodexText(
            instructions: ProviderChapterPrompt.instructions,
            prompt: ProviderChapterPrompt.prompt(
                transcript: transcript, languageCode: languageContext.code, languageLabel: languageContext.label
            ),
            accessToken: accessToken,
            model: model,
            emptyResponseMessage: "ChatGPT returned an empty timestamp response."
        )
    }

    private func userFacingErrorMessage(_ message: String, requestAccessToken: String?) -> String {
        guard isAuthenticationInvalidationMessage(message) else {
            return message
        }

        if let requestAccessToken, !authService.signOut(ifUsing: requestAccessToken) {
            return "ChatGPT could not authorize this request. Try again."
        }
        return "ChatGPT sign-in expired. Open the companion app and sign in again."
    }

    private func isAuthenticationInvalidationMessage(_ message: String) -> Bool {
        let lowercasedMessage = message.lowercased()
        return (
            lowercasedMessage.contains("authentication token")
            && lowercasedMessage.contains("invalidated")
        ) || (
            lowercasedMessage.contains("invalid_grant")
            || (
                lowercasedMessage.contains("refresh token")
                && lowercasedMessage.contains("invalid")
            )
        )
    }

    private func requestCodexText(
        instructions: String,
        prompt: String,
        accessToken: String,
        model: String,
        emptyResponseMessage: String
    ) async throws -> TextResponse {
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.timeoutInterval = 10 * 60
        CodexRequestHeaders.apply(to: &request)
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")

        if let accountID = chatGPTAccountID(from: accessToken) {
            request.setValue(accountID, forHTTPHeaderField: "ChatGPT-Account-ID")
        }

        var body: [String: Any] = [
            "model": model,
            "instructions": instructions,
            "input": [
                [
                    "role": "user",
                    "content": [
                        [
                            "type": "input_text",
                            "text": prompt,
                        ],
                    ],
                ],
            ],
            "stream": true,
            "store": false,
        ]
        let reasoning = GenerationSettings.chatGPTReasoningRequestValue(for: model)
        if let reasoning {
            body["reasoning"] = reasoning
        }
        request.httpBody = try JSONSerialization.data(withJSONObject: body, options: [])

        let (bytes, response) = try await URLSession.shared.bytes(for: request)
        guard let httpResponse = response as? HTTPURLResponse else {
            throw CodexGenerationError.invalidResponse("ChatGPT returned an invalid network response.")
        }

        var streamText = ProviderStreamText()
        var errorBody = ""
        var receivedTerminalEvent = false
        var diagnostics: [String: Any] = [:]
        if let effort = reasoning?["effort"] { diagnostics["reasoningEffort"] = effort }

        for try await line in bytes.lines {
            if httpResponse.statusCode != 200 {
                if errorBody.count < 4_000 {
                    if !errorBody.isEmpty {
                        errorBody += "\n"
                    }
                    errorBody += line
                }
                continue
            }

            guard line.hasPrefix("data:") else {
                continue
            }

            let jsonText = String(line.dropFirst("data:".count))
                .trimmingCharacters(in: .whitespacesAndNewlines)
            guard !jsonText.isEmpty else {
                continue
            }
            if jsonText == "[DONE]" {
                receivedTerminalEvent = true
                continue
            }

            guard
                let data = jsonText.data(using: .utf8),
                let event = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            else {
                continue
            }

            let eventType = event["type"] as? String ?? ""
            if eventType.contains("output_text.delta"), let delta = event["delta"] as? String {
                streamText.deltas += delta
            } else if eventType == "response.output_item.done", let item = event["item"] as? [String: Any] {
                streamText.completedItems += outputText(from: item)
            } else if eventType == "response.completed", let response = event["response"] as? [String: Any] {
                receivedTerminalEvent = true
                streamText.completedResponse = outputText(fromResponse: response)
                if let reportedModel = response["model"] as? String, !reportedModel.isEmpty {
                    diagnostics["providerModel"] = reportedModel
                }
                diagnostics.merge(XAIResponseMetrics.parse(response).debugPayload) { _, reported in reported }
            } else if eventType == "response.failed" || eventType == "response.incomplete" {
                throw CodexGenerationError.generationFailed(errorMessage(from: event) ?? "ChatGPT failed to generate a response.")
            }
        }

        if httpResponse.statusCode != 200 {
            throw CodexGenerationError.generationFailed(errorMessage(from: errorBody) ?? "ChatGPT request failed with status \(httpResponse.statusCode).")
        }
        guard receivedTerminalEvent else {
            throw CodexGenerationError.invalidResponse(
                "ChatGPT's response stream ended before generation completed."
            )
        }

        let text = streamText.text
        guard !text.isEmpty else {
            throw CodexGenerationError.generationFailed(emptyResponseMessage)
        }
        return TextResponse(text: text, diagnostics: diagnostics)
    }

    private func outputText(fromResponse response: [String: Any]) -> String {
        guard let outputItems = response["output"] as? [[String: Any]] else {
            return ""
        }
        return outputItems.map(outputText(from:)).joined()
    }

    private func outputText(from item: [String: Any]) -> String {
        guard let content = item["content"] as? [[String: Any]] else {
            return ""
        }

        return content.compactMap { part in
            (part["text"] as? String) ?? (part["content"] as? String)
        }.joined()
    }

    private func chatGPTAccountID(from accessToken: String) -> String? {
        let parts = accessToken.split(separator: ".")
        guard parts.count >= 2 else {
            return nil
        }

        var payload = String(parts[1])
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        while payload.count % 4 != 0 {
            payload.append("=")
        }

        guard
            let data = Data(base64Encoded: payload),
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            let auth = json["https://api.openai.com/auth"] as? [String: Any],
            let accountID = auth["chatgpt_account_id"] as? String,
            !accountID.isEmpty
        else {
            return nil
        }

        return accountID
    }

    private func errorMessage(from text: String) -> String? {
        if let data = text.data(using: .utf8), let message = errorMessage(from: data) {
            return message
        }

        for rawLine in text.split(whereSeparator: \.isNewline) {
            var line = String(rawLine).trimmingCharacters(in: .whitespacesAndNewlines)
            if line.hasPrefix("data:") {
                line = String(line.dropFirst("data:".count))
                    .trimmingCharacters(in: .whitespacesAndNewlines)
            }
            guard
                !line.isEmpty,
                line != "[DONE]",
                let data = line.data(using: .utf8),
                let message = errorMessage(from: data)
            else {
                continue
            }
            return message
        }

        return nil
    }

    private func errorMessage(from event: [String: Any]) -> String? {
        if let error = event["error"] as? [String: Any] {
            return (error["message"] as? String)
                ?? (error["error_description"] as? String)
                ?? (error["code"] as? String)
        }
        if let response = event["response"] as? [String: Any], let message = errorMessage(from: response) {
            return message
        }
        return (event["error_description"] as? String)
            ?? (event["message"] as? String)
            ?? (event["detail"] as? String)
            ?? (event["error"] as? String)
    }

    private func errorMessage(from data: Data) -> String? {
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        return errorMessage(from: json)
    }
}
