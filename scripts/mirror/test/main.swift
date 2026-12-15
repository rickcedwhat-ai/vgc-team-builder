import Foundation

let shuffled = [3, 10, 7, 0, 4, 8, 9, 1, 5, 11, 2, 6]
var queue = InputQueue()
var sent: [Int] = []
for (i, key) in shuffled.enumerated() {
    let code = keyCodes[key >= 8 ? key - 4 : key]
    precondition(padIndex(code, shifted: key >= 8) == key)
    precondition(queue.append(key, at: Double(i)))
    if i % 3 == 2 {
        precondition(!queue.append(0, at: Double(i)))
        while let press = queue.next() {
            precondition(press.fresh(at: press.timestamp + 0.4))
            precondition(!press.fresh(at: press.timestamp + 0.6))
            sent.append(press.key)
        }
    }
}
precondition(sent == shuffled)
precondition(queue.append(1, at: 0))
queue.cancel()
precondition(queue.cancelling)
precondition(!queue.append(2, at: 0.1))
precondition(queue.next() == nil)
queue.finish()
precondition(!queue.cancelling)
precondition(queue.append(3, at: 0.2))
precondition(queue.next()?.key == 3)
precondition(queue.next() == nil)
print("OK: 12 mappings, FIFO order, overflow, expiration and cancellation")
