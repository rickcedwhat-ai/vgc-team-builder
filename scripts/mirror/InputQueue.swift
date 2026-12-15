import Foundation

// Only physical presses received by the focused helper enter this queue.
// Use monotonic time so changing the clock cannot make old presses valid.
struct InputQueue {
    struct Press {
        let key: Int
        let timestamp: TimeInterval
        func fresh(at now: TimeInterval) -> Bool { now >= timestamp && now - timestamp <= 0.5 }
    }
    private var pending: [Press] = []

    private(set) var cancelling = false

    mutating func append(_ key: Int, at time: TimeInterval) -> Bool {
        guard !cancelling, pending.count < 3 else { return false }
        pending.append(Press(key: key, timestamp: time))
        return true
    }
    mutating func next() -> Press? { pending.isEmpty ? nil : pending.removeFirst() }
    // The worker owns this queue until its deferred cleanup runs.
    mutating func cancel() {
        pending.removeAll()
        cancelling = true
    }
    mutating func finish() {
        pending.removeAll()
        cancelling = false
    }
}
