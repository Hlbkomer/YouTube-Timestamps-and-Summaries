import Foundation

/// Each event source can carry the same text. Use only one representation.
nonisolated struct ProviderStreamText {
    var deltas = ""
    var completedResponse = ""
    var completedItems = ""

    var text: String {
        [deltas, completedResponse, completedItems].lazy
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .first { !$0.isEmpty } ?? ""
    }
}
