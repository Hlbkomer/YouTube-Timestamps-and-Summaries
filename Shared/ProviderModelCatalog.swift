import Foundation

nonisolated struct ProviderModelCatalog: Decodable, Sendable {
    static let cacheKey = "generation.modelCatalog"
    // Keep this date in sync with the catalog when the built-in choices change.
    static let builtInUpdatedAt = "2026-12-18"
    private static let maximumBytes = 64 * 1024

    struct Provider: Decodable, Sendable {
        let models: [Model]
        let defaultModelID: String?
        let excludedModelIDs: [String]?
        let excludedModelIDPrefixes: [String]?
        let unsupportedModelIDs: [String]?

        func hides(_ id: String) -> Bool {
            excludes(id) || models.contains { $0.id == id && $0.enabled == false }
        }

        func excludes(_ id: String) -> Bool {
            (excludedModelIDs ?? []).contains(id)
                || (excludedModelIDPrefixes ?? []).contains { id.hasPrefix($0) }
                || isUnsupported(id)
        }

        func isUnsupported(_ id: String) -> Bool {
            (unsupportedModelIDs ?? []).contains(id)
        }
    }

    struct Model: Decodable, Sendable {
        let id: String
        let label: String
        let enabled: Bool?
        let reasoningEffort: String?
        let maxOutputTokens: Int?

        var option: [String: String] { ["id": id, "label": label] }

        func isValid(for providerID: String) -> Bool {
            let prefix: String
            switch providerID {
            case GenerationSettings.chatGPTProviderID: prefix = "gpt-"
            case GenerationSettings.geminiProviderID: prefix = "gemini-"
            case GenerationSettings.grokProviderID: prefix = "grok-"
            default: return false
            }
            guard id.hasPrefix(prefix), id.count > prefix.count, id.count <= 96,
                  id.utf8.allSatisfy({ (97...122).contains($0) || (48...57).contains($0) || $0 == 45 || $0 == 46 }),
                  !label.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  label.count <= 96, reasoningEffort == nil || reasoningEffort == "low"
            else { return false }

            if providerID == GenerationSettings.geminiProviderID {
                guard reasoningEffort == "low", let maxOutputTokens else { return false }
                return (1...1_048_576).contains(maxOutputTokens)
            }
            return maxOutputTokens == nil
        }
    }

    let version: Int
    let updatedAt: String
    let providers: [String: Provider]

    static func validated(_ data: Data) -> Self? {
        guard data.count <= maximumBytes,
              let catalog = try? JSONDecoder().decode(Self.self, from: data), catalog.version == 1,
              catalog.updatedAt.wholeMatch(of: #/[0-9]{4}-[0-9]{2}-[0-9]{2}/#) != nil,
              catalog.updatedAt >= builtInUpdatedAt,
              !catalog.providers.isEmpty else { return nil }
        for (providerID, provider) in catalog.providers {
            let ids = Set(provider.models.map(\.id))
            guard !ids.isEmpty, ids.count == provider.models.count,
                  provider.models.allSatisfy({ $0.isValid(for: providerID) }),
                  provider.models.contains(where: { !provider.hides($0.id) }),
                  (provider.excludedModelIDPrefixes ?? []).allSatisfy({ !$0.isEmpty }),
                  provider.defaultModelID.map({ ids.contains($0) && !provider.hides($0) }) ?? true
            else { return nil }
        }
        return catalog
    }

    static func cached(for providerID: String) -> Provider? {
        guard let data = GenerationSettings.sharedDefaults.data(forKey: cacheKey) else { return nil }
        return validated(data)?.providers[providerID]
    }
}

actor RemoteModelCatalogService {
    static let shared = RemoteModelCatalogService()

    private let catalogURL = URL(string: "https://raw.githubusercontent.com/Hlbkomer/YouTube-Timestamps-and-Summaries/main/docs/model-catalog.json")!
    private let refreshInterval: TimeInterval = 60 * 60
    private let retryInterval: TimeInterval = 15 * 60
    private let refreshKey = "generation.modelCatalogRefreshAt"
    private var refreshTask: Task<Void, Never>?
    private let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForResource = 6
        configuration.httpShouldSetCookies = false
        return URLSession(configuration: configuration)
    }()

    func refresh() async {
        if let refreshTask {
            await refreshTask.value
            return
        }
        let refreshAt = GenerationSettings.sharedDefaults.double(forKey: refreshKey)
        guard Date().timeIntervalSince1970 >= refreshAt else { return }
        let task = Task { await refreshCatalog() }
        refreshTask = task
        await task.value
        refreshTask = nil
    }

    private func refreshCatalog() async {
        var request = URLRequest(url: catalogURL, cachePolicy: .reloadIgnoringLocalCacheData)
        request.timeoutInterval = 5
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(GenerationSettings.providerUserAgent, forHTTPHeaderField: "User-Agent")
        let defaults = GenerationSettings.sharedDefaults
        do {
            let (data, response) = try await session.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200,
                  response.url == catalogURL, ProviderModelCatalog.validated(data) != nil
            else { throw URLError(.badServerResponse) }
            defaults.set(data, forKey: ProviderModelCatalog.cacheKey)
            defaults.set(Date().addingTimeInterval(refreshInterval).timeIntervalSince1970, forKey: refreshKey)
        } catch {
            defaults.set(Date().addingTimeInterval(retryInterval).timeIntervalSince1970, forKey: refreshKey)
        }
    }
}
