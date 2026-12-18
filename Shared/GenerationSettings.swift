//
//  GenerationSettings.swift
//  Timestamps & Summaries for YT (Shared)
//

import Foundation

nonisolated struct GenerationSettings {
    static let appGroupIdentifier = "group.Matuko.YouTube-Timestamps-and-Summaries.shared"
    static let providerIDKey = "generation.providerID"
    static let modelIDKey = "generation.modelID"
    static let summaryEngineKey = "generation.summaryEngine"
    static let summaryModelIDKey = "generation.summaryModelID"
    static let generateSummariesAutomaticallyKey = "generation.generateSummariesAutomatically"
    static let chapterPreferenceKey = "generation.chapterPreference"

    static let chatGPTProviderID = "openaiCodex"
    static let grokProviderID = "xaiOAuth"
    static let geminiProviderID = "googleGemini"
    static let geminiHeliumModelID = "gemini-helium"
    static let defaultGeminiModelID = geminiHeliumModelID
    static let geminiFlashModelID = "gemini-flash-latest"
    static let geminiNeonModelID = "gemini-4-neon"
    static let geminiThinkingLevel = "LOW"
    private static let legacyGrokBuildProviderID = "grokBuild"
    private static let legacyGrokBuildModelID = "grok-build-0.1"
    static let chatGPT62SolModelID = "gpt-6.2-sol"
    static let chatGPTTerraModelID = "gpt-6.1-terra"
    static let chatGPTLunaModelID = "gpt-6-luna"
    static let grok45ModelID = "grok-4.5"
    static let grok46ModelID = "grok-4.6"
    static let grok47ModelID = "grok-4.7"
    static let defaultProviderID = chatGPTProviderID
    static let defaultModelID = chatGPTLunaModelID
    static let defaultGrokModelID = grok47ModelID
    static let defaultSummaryEngine = "selectedModel"
    static let appleIntelligenceModelID = "appleIntelligence"
    static let appleIntelligenceLabel = "Apple Intelligence"
    static let appleSummaryStrategyAdaptiveGrounded = "adaptiveGrounded"
    static let defaultAppleSummaryStrategy = appleSummaryStrategyAdaptiveGrounded
    #if DEBUG
    static let appleSummaryStrategyBaseline = "baseline"
    static let appleSummaryStrategyHierarchical = "hierarchical"
    static let appleSummaryStrategyRollingJoined = "rollingJoined"
    static let appleSummaryStrategyRollingComposed = "rollingComposed"
    #endif
    static let preferSharedChapters = "preferShared"
    static let preferChannelChapters = "preferChannel"
    static let alwaysGenerateChapters = "alwaysGenerate"
    static let defaultChapterPreference = preferSharedChapters

    static var providerUserAgent: String {
        let version = ((Bundle.main.object(
            forInfoDictionaryKey: "CFBundleShortVersionString"
        ) as? String) ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let reportedVersion = version.isEmpty ? "unknown" : version
        return "TimestampsSummariesForYT/\(reportedVersion)"
    }

    let providerID: String
    let modelID: String
    let summaryModelID: String
    let summaryEngine: String
    let chapterPreference: String
    let generateSummariesAutomatically: Bool

    init(
        providerID: String,
        modelID: String,
        summaryEngine: String,
        summaryModelID: String? = nil,
        chapterPreference: String = defaultChapterPreference,
        generateSummariesAutomatically: Bool = true
    ) {
        let normalizedProviderID = Self.normalizedProviderID(providerID)
        let normalizedModelID = Self.normalizedModelID(modelID, providerID: normalizedProviderID)
        let requestedSummaryModelID = summaryModelID
            ?? (summaryEngine == Self.appleIntelligenceModelID ? Self.appleIntelligenceModelID : normalizedModelID)
        let appleSummaryModelID = Self.isAppleIntelligenceSummaryModelID(
            requestedSummaryModelID
        )
            ? Self.appleIntelligenceModelID
            : nil

        self.providerID = normalizedProviderID
        self.modelID = normalizedModelID
        self.summaryModelID = appleSummaryModelID
            ?? Self.normalizedModelID(
                requestedSummaryModelID,
                providerID: normalizedProviderID,
                fallback: normalizedModelID
            )
        self.summaryEngine = appleSummaryModelID == nil
            ? Self.defaultSummaryEngine
            : Self.appleIntelligenceModelID
        self.chapterPreference = Self.normalizedChapterPreference(chapterPreference)
        self.generateSummariesAutomatically = generateSummariesAutomatically
    }

    static var sharedDefaults: UserDefaults {
        UserDefaults(suiteName: appGroupIdentifier) ?? .standard
    }

    static func load() -> GenerationSettings {
        let defaults = sharedDefaults
        return GenerationSettings(
            providerID: defaults.string(forKey: providerIDKey) ?? defaultProviderID,
            modelID: defaults.string(forKey: modelIDKey) ?? "",
            summaryEngine: defaults.string(forKey: summaryEngineKey) ?? defaultSummaryEngine,
            summaryModelID: defaults.string(forKey: summaryModelIDKey),
            chapterPreference: defaults.string(forKey: chapterPreferenceKey) ?? defaultChapterPreference,
            generateSummariesAutomatically: defaults.object(forKey: generateSummariesAutomaticallyKey) as? Bool ?? true
        )
    }

    func save() {
        let defaults = Self.sharedDefaults
        defaults.set(providerID, forKey: Self.providerIDKey)
        defaults.set(modelID, forKey: Self.modelIDKey)
        defaults.set(summaryModelID, forKey: Self.summaryModelIDKey)
        defaults.set(summaryEngine, forKey: Self.summaryEngineKey)
        defaults.set(chapterPreference, forKey: Self.chapterPreferenceKey)
        defaults.set(generateSummariesAutomatically, forKey: Self.generateSummariesAutomaticallyKey)
    }

    func effectiveSummaryModelID(appleAvailable: Bool, providerConnected: Bool) -> String {
        if !providerConnected && appleAvailable { return Self.appleIntelligenceModelID }
        return summaryModelID
    }

    var payload: [String: Any] {
        [
            "providerID": providerID,
            "modelID": modelID,
            "summaryModelID": summaryModelID,
            "summaryEngine": summaryEngine,
            "chapterPreference": chapterPreference,
            "generateSummariesAutomatically": generateSummariesAutomatically,
        ]
    }

    static var appleIntelligenceSummaryModelOptions: [[String: String]] {
        [
            [
                "id": appleIntelligenceModelID,
                "label": appleIntelligenceLabel,
            ],
        ]
    }

    static var chapterPreferenceOptions: [[String: String]] {
        [
            [
                "id": preferSharedChapters,
                "label": "Shared chapters first",
            ],
            [
                "id": preferChannelChapters,
                "label": "Channel chapters first",
            ],
            [
                "id": alwaysGenerateChapters,
                "label": "Generated chapters first",
            ],
        ]
    }

    static func orderedSummaryModelOptions(
        providerModels: [[String: String]],
        appleModels: [[String: String]]
    ) -> [[String: String]] {
        // Apple Intelligence sorts alphabetically before every cloud provider.
        // providerModels contains the selected provider's models only.
        appleModels.sorted {
            ($0["label"] ?? "").localizedCaseInsensitiveCompare($1["label"] ?? "") == .orderedAscending
        } + sortedModelOptions(providerModels)
    }

    static var providerOptions: [[String: String]] {
        [
            [
                "id": chatGPTProviderID,
                "label": "ChatGPT / Codex",
            ],
            [
                "id": grokProviderID,
                "label": "Grok (SuperGrok)",
            ],
            [
                "id": geminiProviderID,
                "label": "Gemini",
            ],
        ].sorted {
            ($0["label"] ?? "").localizedCaseInsensitiveCompare($1["label"] ?? "") == .orderedAscending
        }
    }

    static func modelOptions(for providerID: String) -> [[String: String]] {
        let providerID = normalizedProviderID(providerID)
        let builtIn = builtInModelOptions(for: providerID)
        guard let catalog = ProviderModelCatalog.cached(for: providerID) else { return builtIn }

        let builtInIDs = Set(builtIn.compactMap { $0["id"] })
        let curated = catalog.models.filter { model in
            !catalog.hides(model.id) && (
                providerID == geminiProviderID || builtInIDs.contains(model.id)
                    || allowsFutureModelID(model.id, providerID: providerID)
            )
        }
        let includedIDs = Set(curated.map(\.id))
        return curated.map(\.option) + builtIn.filter { option in
            guard let id = option["id"] else { return false }
            return !includedIDs.contains(id) && !catalog.hides(id)
        }
    }

    private static func builtInModelOptions(for providerID: String) -> [[String: String]] {
        switch normalizedProviderID(providerID) {
        case geminiProviderID:
            return [
                // Descending standard API cost. Keep Helium ahead of
                // Flash latest when their token prices become equal.
                ["id": geminiNeonModelID, "label": "Gemini 4 Neon"],
                ["id": geminiHeliumModelID, "label": "Gemini Helium"],
                ["id": geminiFlashModelID, "label": "Gemini Flash (latest)"],
            ]
        case grokProviderID:
            return [
                [
                    "id": defaultGrokModelID,
                    "label": "Grok 4.7",
                ],
                [
                    "id": grok46ModelID,
                    "label": "Grok 4.6",
                ],
                [
                    "id": grok45ModelID,
                    "label": "Grok 4.5",
                ],
                [
                    "id": "grok-4.3",
                    "label": "Grok 4.3",
                ],
            ]
        default:
            return [
                [
                    "id": chatGPT62SolModelID,
                    "label": "GPT-6.2 Sol",
                ],
                [
                    "id": chatGPTTerraModelID,
                    "label": "GPT-6.1 Terra",
                ],
                [
                    "id": chatGPTLunaModelID,
                    "label": "GPT-6 Luna",
                ],
            ]
        }
    }

    static func sortedModelOptions(_ options: [[String: String]]) -> [[String: String]] {
        // Callers pass one provider's models. Curated order reflects standard
        // API cost, with newer models first when their rates are equal.
        let costOrder = (modelOptions(for: chatGPTProviderID)
            + modelOptions(for: geminiProviderID)).compactMap { $0["id"] }
        return options.enumerated()
            .sorted { lhs, rhs in
                let lhsIndex = costOrder.firstIndex(of: lhs.element["id"] ?? "")
                let rhsIndex = costOrder.firstIndex(of: rhs.element["id"] ?? "")
                if let lhsIndex, let rhsIndex {
                    return lhsIndex < rhsIndex
                }
                // Unpriced catalog additions follow the curated cost order.
                if lhsIndex != nil { return true }
                if rhsIndex != nil { return false }
                let lhsVersion = modelVersionComponents(lhs.element["id"] ?? "")
                let rhsVersion = modelVersionComponents(rhs.element["id"] ?? "")
                let componentCount = max(lhsVersion.count, rhsVersion.count)

                for index in 0..<componentCount {
                    let lhsComponent = index < lhsVersion.count ? lhsVersion[index] : -1
                    let rhsComponent = index < rhsVersion.count ? rhsVersion[index] : -1
                    if lhsComponent != rhsComponent {
                        return lhsComponent > rhsComponent
                    }
                }

                // Keep API order for uncurated variants of the same version.
                return lhs.offset < rhs.offset
            }
            .map(\.element)
    }

    static func supportedModelIDs(for providerID: String) -> Set<String> {
        let providerID = normalizedProviderID(providerID)
        let builtIn = Set(builtInModelOptions(for: providerID).compactMap { $0["id"] })
        guard let catalog = ProviderModelCatalog.cached(for: providerID) else { return builtIn }
        let additional = catalog.models.map(\.id).filter {
            providerID == geminiProviderID || allowsFutureModelID($0, providerID: providerID)
        }
        return builtIn.union(additional).subtracting(catalog.unsupportedModelIDs ?? [])
    }

    static func normalizedModelID(
        _ modelID: String,
        providerID: String,
        fallback: String? = nil
    ) -> String {
        usableModelID(modelID, providerID: providerID) ?? fallback ?? defaultModelID(for: providerID)
    }

    static func usableModelID(_ modelID: String, providerID: String) -> String? {
        let candidate = canonicalModelID(modelID, providerID: providerID)
        return isUsableModelID(candidate, providerID: providerID) ? candidate : nil
    }

    static func isUsableModelID(_ modelID: String, providerID: String) -> Bool {
        let candidate = canonicalModelID(modelID, providerID: providerID)
        let normalizedProviderID = normalizedProviderID(providerID)
        if ProviderModelCatalog.cached(for: normalizedProviderID)?.isUnsupported(candidate) == true {
            return false
        }
        if supportedModelIDs(for: normalizedProviderID).contains(candidate) {
            return true
        }
        return allowsFutureModelID(candidate, providerID: normalizedProviderID)
    }

    static func defaultModelID(for providerID: String) -> String {
        let providerID = normalizedProviderID(providerID)
        let builtInDefault = switch providerID {
        case grokProviderID: defaultGrokModelID
        case geminiProviderID: defaultGeminiModelID
        default: defaultModelID
        }
        if let configured = ProviderModelCatalog.cached(for: providerID)?.defaultModelID,
           isUsableModelID(configured, providerID: providerID) {
            return configured
        }
        if isUsableModelID(builtInDefault, providerID: providerID) { return builtInDefault }
        return modelOptions(for: providerID).first?["id"] ?? builtInDefault
    }

    static func providerLabel(for providerID: String) -> String {
        providerOptions.first { $0["id"] == providerID }?["label"] ?? "selected provider"
    }

    static func isGrok45ModelID(_ modelID: String) -> Bool {
        let candidate = canonicalModelID(modelID, providerID: grokProviderID)
            .lowercased()
        return candidate == grok45ModelID
    }

    static func isGrok46ModelID(_ modelID: String) -> Bool {
        let candidate = canonicalModelID(modelID, providerID: grokProviderID)
            .lowercased()
        return candidate == grok46ModelID
    }

    static func isGrok47ModelID(_ modelID: String) -> Bool {
        let candidate = canonicalModelID(modelID, providerID: grokProviderID)
            .lowercased()
        return candidate == grok47ModelID
    }

    static func requiresExplicitLowGrokReasoning(_ modelID: String) -> Bool {
        isGrok45ModelID(modelID)
            || isGrok46ModelID(modelID)
            || isGrok47ModelID(modelID)
    }

    /// All curated ChatGPT models use explicit low reasoning for transcript
    /// generation. Codex Responses requests never include sampling parameters.
    /// Other (catalog-added) models retain the provider default.
    static func chatGPTReasoningRequestValue(for modelID: String) -> [String: String]? {
        let normalizedModel = normalizedModelID(
            modelID,
            providerID: chatGPTProviderID
        )
        switch normalizedModel {
        case chatGPTLunaModelID, chatGPT62SolModelID, chatGPTTerraModelID:
            return ["effort": "low"]
        default:
            return catalogModel(normalizedModel, providerID: chatGPTProviderID)?.reasoningEffort.map { ["effort": $0] }
        }
    }

    /// OpenAI IDs that are no longer offered. A saved selection with one of
    /// these IDs is treated as unusable and falls back to the default Luna model.
    private static let retiredChatGPTModelIDPrefixes = [
        "gpt-3", "gpt-4", "gpt-5", "gpt-6-astra", "gpt-6.1-sol",
    ]

    private static func isRetiredChatGPTModelID(_ modelID: String) -> Bool {
        let lowercased = modelID.lowercased()
        return retiredChatGPTModelIDPrefixes.contains { lowercased.hasPrefix($0) }
    }

    /// Every curated Grok 4.5, 4.6, and 4.7 request must carry an explicit
    /// low-reasoning payload.
    /// Older and future model families retain the provider default until
    /// separately validated.
    static func grokReasoningEffort(for modelID: String) -> String? {
        requiresExplicitLowGrokReasoning(modelID)
            ? "low" : catalogModel(modelID, providerID: grokProviderID)?.reasoningEffort
    }

    static func grokReasoningRequestValue(for modelID: String) -> [String: String]? {
        guard let effort = grokReasoningEffort(for: modelID) else {
            return nil
        }
        return ["effort": effort]
    }

    static func grokProviderModelID(for modelID: String) -> String {
        canonicalModelID(modelID, providerID: grokProviderID)
    }

    static func modelLabel(for modelID: String, providerID: String = defaultProviderID) -> String {
        catalogModel(modelID, providerID: providerID)?.label ?? builtInModelOptions(for: providerID)
            .first { $0["id"] == modelID }?["label"]
            ?? generatedModelLabel(for: modelID, providerID: providerID)
    }

    static func geminiOutputTokenLimit(for modelID: String) -> Int {
        if let limit = catalogModel(modelID, providerID: geminiProviderID)?.maxOutputTokens { return limit }
        return [geminiHeliumModelID, geminiNeonModelID].contains(modelID) ? 65_536 : 16_384
    }

    private static func catalogModel(_ modelID: String, providerID: String) -> ProviderModelCatalog.Model? {
        ProviderModelCatalog.cached(for: providerID)?.models.first { $0.id == modelID }
    }

    static func normalizedProviderID(_ providerID: String) -> String {
        if providerID == legacyGrokBuildProviderID {
            return grokProviderID
        }
        return providerOptions.contains { $0["id"] == providerID }
            ? providerID
            : defaultProviderID
    }

    static func normalizedChapterPreference(_ chapterPreference: String) -> String {
        chapterPreferenceOptions.contains { $0["id"] == chapterPreference }
            ? chapterPreference
            : defaultChapterPreference
    }

    static func isAppleIntelligenceSummaryModelID(_ modelID: String) -> Bool {
        modelID == appleIntelligenceModelID
    }

    #if DEBUG
    static func normalizedAppleSummaryStrategyForTesting(_ strategy: String) -> String {
        let internalStrategies = Set([
            appleSummaryStrategyBaseline,
            appleSummaryStrategyHierarchical,
            appleSummaryStrategyRollingJoined,
            appleSummaryStrategyRollingComposed,
            appleSummaryStrategyAdaptiveGrounded,
        ])
        return internalStrategies.contains(strategy)
            ? strategy
            : defaultAppleSummaryStrategy
    }
    #endif

    private static func allowsFutureModelID(_ modelID: String, providerID: String) -> Bool {
        guard !modelID.isEmpty else { return false }
        switch normalizedProviderID(providerID) {
        case geminiProviderID:
            // Use only the curated text models. Do not accept arbitrary
            // image/audio/agent model IDs from saved settings or native messages.
            return false
        case grokProviderID:
            return modelID.hasPrefix("grok-")
                && !modelID.hasPrefix("grok-build-")
                && !modelID.hasPrefix("grok-4.20")
                && !modelID.hasPrefix("grok-4-20")
                && !modelID.hasPrefix("grok-420")
                && modelID != legacyGrokBuildModelID
                && !modelID.contains("imagine")
                && !modelID.contains("voice")
        default:
            return modelID.hasPrefix("gpt-") && !isRetiredChatGPTModelID(modelID)
        }
    }

    private static func modelVersionComponents(_ modelID: String) -> [Int] {
        modelID
            .split(whereSeparator: { !$0.isNumber })
            .compactMap { Int($0) }
    }

    private static func canonicalModelID(_ modelID: String, providerID: String) -> String {
        let candidate = modelID.trimmingCharacters(in: .whitespacesAndNewlines)
        if normalizedProviderID(providerID) == geminiProviderID {
            for curatedModelID in supportedModelIDs(for: geminiProviderID)
            where candidate.lowercased() == curatedModelID {
                return curatedModelID
            }
        }
        if normalizedProviderID(providerID) == chatGPTProviderID {
            // Matching is case-insensitive so " GPT-6-Luna " resolves to the curated ID.
            for curatedModelID in [chatGPT62SolModelID, chatGPTTerraModelID, chatGPTLunaModelID]
            where candidate.lowercased() == curatedModelID {
                return curatedModelID
            }
        }
        if normalizedProviderID(providerID) == grokProviderID {
            let lowercasedCandidate = candidate.lowercased()
            for curatedModelID in [defaultGrokModelID, grok46ModelID, grok45ModelID] {
                if lowercasedCandidate == curatedModelID
                    || lowercasedCandidate.hasPrefix("\(curatedModelID)-")
                {
                    return curatedModelID
                }
            }
        }
        return candidate
    }

    private static func generatedModelLabel(for modelID: String, providerID: String) -> String {
        if normalizedProviderID(providerID) == geminiProviderID, modelID.hasPrefix("gemini-") {
            let words = modelID.dropFirst("gemini-".count).split(separator: "-").map { word in
                switch word {
                case "flash": return "Flash"
                case "lite": return "Lite"
                case "helium": return "Helium"
                case "neon": return "Neon"
                default: return String(word)
                }
            }
            return "Gemini " + words.joined(separator: " ").replacingOccurrences(of: "Flash Lite", with: "Flash-Lite")
        }

        if normalizedProviderID(providerID) == grokProviderID, modelID.hasPrefix("grok-") {
            let version = String(modelID.dropFirst("grok-".count))
            return "Grok " + version.replacingOccurrences(of: "-", with: " ")
        }

        if modelID.hasPrefix("gpt-") {
            let version = String(modelID.dropFirst("gpt-".count))
            return "GPT-" + version.replacingOccurrences(of: "-mini", with: " mini")
        }

        return modelID
    }

}
