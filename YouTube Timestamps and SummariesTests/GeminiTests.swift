import Foundation
import Testing
@testable import Timestamps___Summaries_for_YT

@Suite(.serialized)
@MainActor
struct GeminiTests {
    @Test func settingsKeepGeminiSeparateFromSubscriptionProviders() {
        let settings = GenerationSettings(
            providerID: GenerationSettings.geminiProviderID, modelID: "grok-4.7",
            summaryEngine: "appleIntelligence", summaryModelID: "appleIntelligence"
        )
        #expect(settings.providerID == "googleGemini")
        #expect(settings.modelID == "gemini-4-hydrogen")
        #expect(settings.summaryModelID == "appleIntelligence")
        #expect(GenerationSettings.providerLabel(for: settings.providerID) == "Gemini")
        #expect(GenerationSettings.normalizedModelID(" GEMINI-4-HYDROGEN ", providerID: settings.providerID) == settings.modelID)
        let providerDefaults = GenerationSettings(
            providerID: settings.providerID, modelID: "", summaryEngine: ""
        )
        #expect(providerDefaults.modelID == "gemini-4-hydrogen")
        #expect(providerDefaults.summaryModelID == "gemini-4-hydrogen")
        for model in GenerationSettings.supportedModelIDs(for: settings.providerID) {
            let selected = GenerationSettings(
                providerID: settings.providerID, modelID: model,
                summaryEngine: "selectedModel", summaryModelID: model
            )
            #expect(selected.modelID == model)
            #expect(selected.summaryModelID == model)
            #expect(GenerationSettings.normalizedModelID(" \(model.uppercased()) ", providerID: settings.providerID) == model)
        }
        for model in ["gpt-6-luna", "gemini-image", "gemini-flash-latest/../../other", "gemini-future"] {
            #expect(!GenerationSettings.isUsableModelID(model, providerID: settings.providerID))
        }
    }

    @Test func bothPickersFollowDescendingCosts() {
        let expected = ["gemini-4-neon", "gemini-4-hydrogen", "gemini-flash-latest"]
        let options = GenerationSettings.modelOptions(for: GenerationSettings.geminiProviderID)
        #expect(options.compactMap { $0["id"] } == expected)
        let shuffled = Array(options.reversed())
        #expect(GenerationSettings.sortedModelOptions(shuffled).compactMap { $0["id"] } == expected)
        #expect(GenerationSettings.orderedSummaryModelOptions(
            providerModels: shuffled,
            appleModels: GenerationSettings.appleIntelligenceSummaryModelOptions
        ).compactMap { $0["id"] } == ["appleIntelligence"] + expected)
    }

    @Test(arguments: ["gemini-flash-latest", "gemini-4-hydrogen", "gemini-4-neon"])
    func requestUsesNativeHeaderAuthenticationAndExplicitLowThinking(model: String) throws {
        let request = try GeminiAPIClient.generationRequest(
            apiKey: " fake-key ", model: model,
            instructions: "System instruction", prompt: "Transcript"
        )
        #expect(request.url?.absoluteString == "https://generativelanguage.googleapis.com/v1beta/models/\(model):generateContent")
        #expect(request.url?.query == nil)
        #expect(request.value(forHTTPHeaderField: "x-goog-api-key") == "fake-key")
        #expect(request.httpMethod == "POST")
        let requestData = try #require(request.httpBody)
        let body = try #require(JSONSerialization.jsonObject(with: requestData) as? [String: Any])
        let config = try #require(body["generationConfig"] as? [String: Any])
        let thinking = try #require(config["thinkingConfig"] as? [String: Any])
        #expect(thinking["thinkingLevel"] as? String == "LOW")
        #expect(thinking["includeThoughts"] as? Bool == false)
        #expect(config["candidateCount"] == nil)
        let expectedOutputTokens: Int
        switch model {
        case "gemini-4-hydrogen", "gemini-4-neon": expectedOutputTokens = 65_536
        default: expectedOutputTokens = 16_384
        }
        #expect(config["maxOutputTokens"] as? Int == expectedOutputTokens)
        for key in ["temperature", "topP", "topK"] {
            #expect(config[key] == nil)
        }
        #expect(body["tools"] == nil)
        #expect(body["temperature"] == nil)
        #expect(throws: GeminiAPIError.self) { try GeminiAPIClient.normalizedKey("fake\r\nInjected: header") }
        #expect(throws: GeminiAPIError.self) {
            try GeminiAPIClient.generationRequest(apiKey: "fake", model: "../other", instructions: "", prompt: "")
        }
    }

    @Test func parserExcludesThoughtsAndAccountsForThinkingTokens() throws {
        var json = Self.response(text: "Reader-facing summary")
        json["candidates"] = [[
            "finishReason": "STOP",
            "content": ["parts": [
                ["text": "Hidden reasoning", "thought": true],
                ["text": "Reader-facing summary"],
            ]],
        ]]
        json["modelVersion"] = "gemini-3.8-flash"
        json["usageMetadata"] = [
            "promptTokenCount": 100, "cachedContentTokenCount": 20,
            "candidatesTokenCount": 30, "thoughtsTokenCount": 40, "totalTokenCount": 170,
        ]
        let result = try GeminiAPIClient.parseResponse(json)
        #expect(result.text == "Reader-facing summary")
        #expect(result.modelVersion == "gemini-3.8-flash")
        #expect(result.metrics == [
            "inputTokens": 100, "cachedInputTokens": 20, "outputTokens": 70,
            "reasoningTokens": 40, "totalTokens": 170,
        ])
    }

    @Test func parserRejectsBlockedTruncatedMissingAndThoughtOnlyResponses() {
        for reason in ["MAX_TOKENS", "SAFETY", "RECITATION", "OTHER", "FINISH_REASON_UNSPECIFIED"] {
            #expect(throws: GeminiAPIError.self) {
                try GeminiAPIClient.parseResponse([
                    "candidates": [["finishReason": reason, "content": ["parts": [["text": "Partial text"]]]]],
                ])
            }
        }
        for json: [String: Any] in [
            [:], ["promptFeedback": ["blockReason": "SAFETY"]],
            ["candidates": [["finishReason": "STOP", "content": ["parts": [["text": "Thought", "thought": true]]]]]],
            ["candidates": [["content": ["parts": [["text": "Unfinished"]]]]]],
        ] {
            #expect(throws: GeminiAPIError.self) { try GeminiAPIClient.parseResponse(json) }
        }
    }

    @Test func providerErrorsNeverEchoRawMessagesOrKeys() {
        for status in [400, 401, 402, 403, 404, 429, 500, 302] {
            let error = GeminiAPIClient.responseError(statusCode: status, json: ["error": ["message": "secret-key-echo"]])
            #expect(!error.localizedDescription.contains("secret-key-echo"))
        }
        #expect(GeminiAPIClient.responseError(statusCode: 429, json: [:]).localizedDescription.contains("quota"))
        #expect(GeminiAPIClient.responseError(statusCode: 402, json: [:]).localizedDescription.contains("billing"))
        let invalid = GeminiAPIClient.responseError(statusCode: 400, json: [
            "error": ["details": [["reason": "API_KEY_INVALID"]]],
        ])
        #expect(invalid.localizedDescription == GeminiAPIError.invalidKey.localizedDescription)
    }

    @Test func connectValidatesAndRequiresRemovalBeforeChangingKey() async throws {
        let (client, store) = Self.testClient()
        defer { try? store.remove("gemini.apiKey") }
        #expect(client.statusPayload()["connected"] as? Bool == false)
        GeminiMockProtocol.fixture.configure(status: 403, json: ["error": ["message": "fake-first-key"]])
        await #expect(throws: GeminiAPIError.self) { try await client.connect(apiKey: "fake-first-key") }
        #expect(try client.savedKey() == nil)
        GeminiMockProtocol.fixture.configure(status: 200, json: ["models": [[
            "name": "models/gemini-4-neon", "supportedGenerationMethods": ["embedContent"],
        ], ["name": "models/unexpected", "supportedGenerationMethods": ["generateContent"]]]])
        await #expect(throws: GeminiAPIError.self) { try await client.connect(apiKey: "fake-first-key") }
        #expect(try client.savedKey() == nil)
        let compatibleList = ["models": [[
            "name": "models/gemini-4-neon", "supportedGenerationMethods": ["generateContent"],
        ]]]
        GeminiMockProtocol.fixture.configure(status: 200, json: compatibleList)
        try await client.connect(apiKey: "fake-first-key")
        #expect(try client.savedKey() == "fake-first-key")
        #expect(client.statusPayload()["connected"] as? Bool == true)
        #expect(!String(describing: client.statusPayload()).contains("fake-first-key"))
        #expect(GeminiMockProtocol.fixture.lastRequest?.httpMethod == "GET")
        #expect(GeminiMockProtocol.fixture.lastRequest?.url?.path == "/v1beta/models")
        #expect(GeminiMockProtocol.fixture.lastRequest?.value(forHTTPHeaderField: "x-goog-api-key") == "fake-first-key")

        GeminiMockProtocol.fixture.configure(status: 200, json: compatibleList)
        await #expect(throws: GeminiAPIError.self) { try await client.connect(apiKey: "fake-second-key") }
        #expect(try client.savedKey() == "fake-first-key")
        #expect(GeminiMockProtocol.fixture.lastRequest == nil)
        try client.disconnect()
        #expect(client.statusPayload()["connected"] as? Bool == false)
        try await client.connect(apiKey: "fake-second-key")
        #expect(try client.savedKey() == "fake-second-key")
    }

    @Test(arguments: ["gemini-flash-latest", "gemini-4-hydrogen", "gemini-4-neon"])
    func productionGenerationUsesSharedPromptsAndPreservesKeyAfterQuotaFailure(model: String) async throws {
        let (client, store) = Self.testClient()
        defer { try? store.remove("gemini.apiKey") }
        try store.set("fake-test-key", for: "gemini.apiKey")
        let service = GeminiGenerationService(client: client)
        var chapterResponse = Self.response(text: "- **[0:00]** Start\n- [02:31] Topic\n- [01:00] Too far from a cue")
        if model == "gemini-flash-latest" { chapterResponse["modelVersion"] = "gemini-3.8-flash" }
        GeminiMockProtocol.fixture.configure(status: 200, json: chapterResponse)
        let chapters = await service.generateTimestamps(
            transcript: "[00:00] Start\n[02:30] Topic", model: model, durationSeconds: 180
        )
        #expect(chapters["ok"] as? Bool == true)
        #expect(chapters["text"] as? String == "00:00 Start\n02:31 Topic\n01:00 Too far from a cue")
        #expect(chapters["engineLabel"] as? String == (model == "gemini-flash-latest" ? "Gemini 3.8 Flash" : GenerationSettings.modelLabel(for: model, providerID: GenerationSettings.geminiProviderID)))
        #expect((chapters["debug"] as? [String: Any])?["acceptedChapterCount"] as? Int == 3)
        #expect((chapters["debug"] as? [String: Any])?["reasoningEffort"] as? String == "low")
        #expect(GeminiMockProtocol.fixture.lastRequest?.url?.lastPathComponent == "\(model):generateContent")
        let chapterRequest = try #require(GeminiMockProtocol.fixture.lastRequest?.httpBody)
        let chapterBody = try #require(JSONSerialization.jsonObject(with: chapterRequest) as? [String: Any])
        let chapterInstructions = try #require(chapterBody["systemInstruction"] as? [String: Any])
        #expect((chapterInstructions["parts"] as? [[String: String]])?.first?["text"] == ProviderChapterPrompt.instructions)
        let chapterContents = try #require(chapterBody["contents"] as? [[String: Any]])
        #expect((chapterContents.first?["parts"] as? [[String: String]])?.first?["text"] == ProviderChapterPrompt.prompt(
            transcript: "[00:00] Start\n[02:30] Topic"
        ))


        var summaryResponse = Self.response(text: "Summary text")
        let resolvedModel = model == "gemini-flash-latest" ? "gemini-3.8-flash" : model
        summaryResponse["modelVersion"] = resolvedModel
        GeminiMockProtocol.fixture.configure(status: 200, json: summaryResponse)
        let summary = await service.generateSummary(transcript: "Transcript", model: model, languageCode: "sk", languageLabel: "Slovak")
        #expect(summary["ok"] as? Bool == true)
        #expect((summary["debug"] as? [String: Any])?["model"] as? String == model)
        #expect((summary["debug"] as? [String: Any])?["providerModel"] as? String == resolvedModel)
        #expect(summary["engineLabel"] as? String == (model == "gemini-flash-latest" ? "Gemini 3.8 Flash" : GenerationSettings.modelLabel(for: model, providerID: GenerationSettings.geminiProviderID)))
        #expect((summary["debug"] as? [String: Any])?["reasoningEffort"] as? String == "low")
        let request = try #require(GeminiMockProtocol.fixture.lastRequest)
        #expect(request.url?.lastPathComponent == "\(model):generateContent")
        let requestData = try #require(request.httpBody)
        let body = try #require(JSONSerialization.jsonObject(with: requestData) as? [String: Any])
        let expected = ProviderSummaryPromptBuilder.makeRequest(version: .production, transcript: "Transcript", languageCode: "sk", languageLabel: "Slovak", videoContext: ProviderVideoContext())
        let instructions = try #require(body["systemInstruction"] as? [String: Any])
        #expect((instructions["parts"] as? [[String: String]])?.first?["text"] == expected.instructions)
        let contents = try #require(body["contents"] as? [[String: Any]])
        #expect((contents.first?["parts"] as? [[String: String]])?.first?["text"] == expected.prompt)

        var invalidChapters = Self.response(text: "00:00 Valid chapter\n[03:01] Beyond video")
        invalidChapters["modelVersion"] = resolvedModel
        GeminiMockProtocol.fixture.configure(status: 200, json: invalidChapters)
        let rejected = await service.generateTimestamps(transcript: "[00:00] Start", model: model, durationSeconds: 180)
        #expect(rejected["ok"] as? Bool == false)
        #expect(rejected["text"] == nil)
        #expect((rejected["error"] as? String)?.contains("[03:01] Beyond video") == true)
        #expect((rejected["error"] as? String)?.contains("No chapters were saved.") == true)
        let rejectedDebug = try #require(rejected["debug"] as? [String: Any])
        #expect(rejectedDebug["acceptedChapterCount"] as? Int == 0)
        #expect(rejectedDebug["invalidChapters"] as? Bool == true)
        #expect(rejectedDebug["providerModel"] as? String == resolvedModel)
        #expect(rejectedDebug["responseTextLength"] as? Int == "00:00 Valid chapter\n[03:01] Beyond video".count)

        GeminiMockProtocol.fixture.configure(status: 429, json: ["error": ["message": "fake-test-key"]])
        let failed = await service.generateSummary(transcript: "Transcript", model: model)
        #expect(failed["ok"] as? Bool == false)
        #expect((failed["error"] as? String)?.contains("quota") == true)
        #expect(!String(describing: failed).contains("fake-test-key"))
        #expect(try client.savedKey() == "fake-test-key")
    }

    @Test func unknownVideoDurationAllowsGeminiGeneration() async throws {
        let (client, store) = Self.testClient()
        defer { try? store.remove("gemini.apiKey") }
        try store.set("fake-test-key", for: "gemini.apiKey")
        GeminiMockProtocol.fixture.configure(status: 200, json: Self.response(text: "00:00 Start"))
        let result = await GeminiGenerationService(client: client).generateTimestamps(
            transcript: "[00:00] Start", model: "gemini-flash-latest"
        )
        #expect(result["ok"] as? Bool == true)
        #expect(result["text"] as? String == "00:00 Start")
        #expect(GeminiMockProtocol.fixture.lastRequest?.url?.lastPathComponent == "gemini-flash-latest:generateContent")
        #expect(try client.savedKey() == "fake-test-key")
    }

    @Test func resultLabelsFollowReturnedVersionAndFallBackWhenMissing() async throws {
        let (client, store) = Self.testClient()
        defer { try? store.remove("gemini.apiKey") }
        try store.set("fake-test-key", for: "gemini.apiKey")
        let service = GeminiGenerationService(client: client)
        let versions: [(String?, String)] = [
            ("gemini-9.2-flash", "Gemini 9.2 Flash"),
            ("gemini-4-hydrogen", "Gemini 4 Hydrogen"),
            ("gemini-4-hydrogen-001", "Gemini 4 Hydrogen 001"),
            ("gemini-4-neon", "Gemini 4 Neon"),
            ("gemini-4-neon-001", "Gemini 4 Neon 001"),
            (nil, "Gemini Flash (latest)"),
            ("  ", "Gemini Flash (latest)"),
        ]
        for (version, expectedLabel) in versions {
            var response = Self.response(text: "Summary text")
            response["modelVersion"] = version
            GeminiMockProtocol.fixture.configure(status: 200, json: response)
            let result = await service.generateSummary(transcript: "Transcript", model: "gemini-flash-latest")
            #expect(result["ok"] as? Bool == true)
            #expect(result["engineLabel"] as? String == expectedLabel)
            #expect((result["debug"] as? [String: Any])?["model"] as? String == "gemini-flash-latest")
        }
    }

    @Test func liveGeminiChaptersAndSummarySmoke() async throws {
        guard ProcessInfo.processInfo.environment["YTS_GEMINI_SMOKE"] == "1" else { return }
        let client = GeminiAPIClient()
        #expect(client.statusPayload()["connected"] as? Bool == true)
        let service = GeminiGenerationService(client: client)
        let transcript = """
        [00:00] Today we explain how solar panels generate electricity from sunlight.
        [00:20] Photovoltaic cells convert incoming light to direct current electricity.
        [01:00] An inverter converts direct current to alternating current for home appliances.
        [02:00] Batteries store excess electricity for use after sunset.
        [03:00] Installing panels requires evaluating roof orientation and shading.
        [04:00] To conclude, panels, inverters, and batteries work together to supply a home.
        """
        let chapters = await service.generateTimestamps(transcript: transcript, model: "gemini-flash-latest", languageCode: "en", languageLabel: "English", durationSeconds: 270)
        #expect(chapters["ok"] as? Bool == true, "\(chapters["error"] ?? "")")
        #expect(!(chapters["text"] as? String ?? "").isEmpty)
        let summary = await service.generateSummary(transcript: transcript.replacingOccurrences(of: #"\[\d{2}:\d{2}\] "#, with: "", options: .regularExpression), model: "gemini-flash-latest", languageCode: "en", languageLabel: "English")
        #expect(summary["ok"] as? Bool == true, "\(summary["error"] ?? "")")
        #expect((summary["text"] as? String ?? "").lowercased().contains("solar"))
        for result in [chapters, summary] {
            let json = try JSONSerialization.data(withJSONObject: result, options: [.prettyPrinted, .sortedKeys])
            Attachment.record(json, named: "gemini-smoke.json")
        }
    }

    private static func response(text: String) -> [String: Any] {
        ["candidates": [["finishReason": "STOP", "content": ["parts": [["text": text]]]]]]
    }

    private static func testClient() -> (GeminiAPIClient, SharedCredentialStore) {
        let store = SharedCredentialStore(service: "Matuko.YouTube-Timestamps-and-Summaries.gemini.tests.\(UUID().uuidString)")
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [GeminiMockProtocol.self]
        return (GeminiAPIClient(session: URLSession(configuration: config), credentials: store), store)
    }
}

private nonisolated final class GeminiHTTPFixture: @unchecked Sendable {
    private let lock = NSLock()
    private var status = 200
    private var body = Data()
    private var request: URLRequest?

    func configure(status: Int, json: [String: Any]) {
        lock.lock()
        defer { lock.unlock() }
        self.status = status
        self.body = try! JSONSerialization.data(withJSONObject: json)
        self.request = nil
    }

    func response(to request: URLRequest) -> (Int, Data) {
        var recordedRequest = request
        if recordedRequest.httpBody == nil, let stream = request.httpBodyStream {
            stream.open()
            defer { stream.close() }
            var data = Data()
            var buffer = [UInt8](repeating: 0, count: 4_096)
            while stream.hasBytesAvailable {
                let count = stream.read(&buffer, maxLength: buffer.count)
                guard count > 0 else { break }
                data.append(contentsOf: buffer.prefix(count))
            }
            recordedRequest.httpBody = data
        }
        lock.lock()
        defer { lock.unlock() }
        self.request = recordedRequest
        return (status, body)
    }

    var lastRequest: URLRequest? {
        lock.lock()
        defer { lock.unlock() }
        return request
    }
}

private nonisolated final class GeminiMockProtocol: URLProtocol, @unchecked Sendable {
    static let fixture = GeminiHTTPFixture()
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let (status, data) = Self.fixture.response(to: request)
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
