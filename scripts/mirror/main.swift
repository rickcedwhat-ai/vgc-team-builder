import AppKit
import ScreenCaptureKit
import CoreImage

// Offline diagnostic. No permissions, capture, or input events.
if CommandLine.arguments.dropFirst().first == "--check" {
    for path in CommandLine.arguments.dropFirst(2) {
        guard let img = NSBitmapImageRep(data: try Data(contentsOf: URL(fileURLWithPath: path)))?.cgImage else { exit(2) }
        let points = centers(img) ?? []
        print(String(data: try JSONEncoder().encode(points), encoding: .utf8)!)
    }
    exit(0)
}

let mirrorID = "com.apple.ScreenContinuity"

func qrCode(_ address: String) -> NSImage {
    let qr = CIFilter(name: "CIQRCodeGenerator", parameters: ["inputMessage": Data(address.utf8)])!
    let ink = qr.outputImage!.transformed(by: .init(scaleX: 7, y: 7))
    let paper = CIImage(color: .white).cropped(to: ink.extent.insetBy(dx: -28, dy: -28))
    let code = CIContext().createCGImage(ink.composited(over: paper), from: paper.extent)!
    return NSImage(cgImage: code, size: NSSize(width: 164, height: 164))
}

// A local key handler only. No global keyboard hook, background input or replay.
final class PadWindow: NSWindow {
    var input: ((Int?) -> Void)?
    var cancel: (() -> Void)?
    override func sendEvent(_ event: NSEvent) {
        if event.type == .keyDown && event.keyCode == 53 { cancel?(); return }
        if event.type == .keyDown, event.modifierFlags.intersection([.command,.control,.option]).isEmpty,
           let index = padIndex(event.keyCode, shifted: event.modifierFlags.contains(.shift)) {
            if !event.isARepeat { input?(index) }
            return
        }
        super.sendEvent(event)
    }
}

@MainActor
final class PadApp: NSObject, NSApplicationDelegate {
    let window = PadWindow(contentRect: NSRect(x: 0, y: 0, width: 440, height: 465),
                           styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
    let status = NSTextField(wrappingLabelWithString: "")
    var worker: Task<Void, Never>?
    var queue = InputQueue()
    var switchingToMirror = false
    var sent: [String] = []
    var received = 0
    var posted = 0
    var now: TimeInterval { ProcessInfo.processInfo.systemUptime }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let url = CommandLine.arguments.dropFirst().first, url.hasPrefix("http://") else { NSApp.terminate(nil); return }
        window.title = "Mirror Pad"
        let view = window.contentView!
        func label(_ text: String, _ y: Int, size: CGFloat = 14, bold: Bool = false) {
            let field = NSTextField(wrappingLabelWithString: text)
            field.frame = NSRect(x: 20, y: y, width: 400, height: 25)
            field.font = .systemFont(ofSize: size, weight: bold ? .semibold : .regular)
            field.alignment = .center
            view.addSubview(field)
        }
        label("1   Scan with your iPhone on the same Wi-Fi", 416, size: 16, bold: true)
        let image = NSImageView(image: qrCode(url))
        image.frame = NSRect(x: 138, y: 241, width: 164, height: 164)
        view.addSubview(image)
        label(url, 208, size: 13)
        label("2   Leave the pad open in Safari and lock your phone.", 179)
        label("3   Connect iPhone Mirroring, then return here.", 155)
        let check = NSButton(title: "Check mirrored pad", target: self, action: #selector(checkPad))
        check.frame = NSRect(x: 110, y: 116, width: 220, height: 34)
        view.addSubview(check)
        label("← ↑ ↓ →       1  2  3  4       ⇧1  ⇧2  ⇧3  ⇧4", 82, size: 16, bold: true)
        status.frame = NSRect(x: 20, y: 10, width: 400, height: 66)
        status.alignment = .center
        status.textColor = .secondaryLabelColor
        status.stringValue = "Keep this window focused to test. A matching yellow tile on the phone confirms the tap."
        view.addSubview(status)
        window.input = { [weak self] key in self?.test(key) }
        window.cancel = { [weak self] in self?.cancelPending() }
        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(focusChanged(_:)),
                                                         name: NSWorkspace.didActivateApplicationNotification, object: nil)
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    @objc func checkPad() { test(nil) }

    @objc func focusChanged(_ notification: Notification) {
        guard let active = notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication,
              active.processIdentifier != ProcessInfo.processInfo.processIdentifier else { return }
        if switchingToMirror && active.bundleIdentifier == mirrorID { return }
        cancelPending()
    }

    func cancelPending() {
        guard let worker else { return }
        queue.cancel()
        worker.cancel()
        status.stringValue = "Stopped. Pending keys cleared."
    }

    func test(_ key: Int?) {
        guard window.isKeyWindow, NSApp.isActive else { return }
        guard !queue.cancelling else {
            status.stringValue = "Still stopping. Input ignored. Try again in a moment."
            return
        }
        guard CGPreflightScreenCaptureAccess() else {
            status.stringValue = "Allow Mirror Pad in Screen & System Audio Recording, then reopen it if macOS asks. Only the mirror window is read."
            CGRequestScreenCaptureAccess()
            return
        }
        if let key {
            received += 1
            guard queue.append(key, at: now) else {
                cancelPending()
                status.stringValue = "Input too fast. Queue cleared. Check Safari before continuing."
                return
            }
        }
        guard worker == nil else { return }
        status.stringValue = "Looking for all 12 targets…"
        worker = Task {
            defer { queue.finish(); worker = nil }
            do {
                if key == nil { _ = try await inspect(nil) }
                while let press = queue.next() {
                    for _ in 0..<12 {
                        if window.isKeyWindow && NSApp.isActive { break }
                        try await Task.sleep(for: .milliseconds(10))
                    }
                    try Task.checkCancellation()
                    guard window.isKeyWindow, NSApp.isActive, press.fresh(at: now) else {
                        status.stringValue = "Focus lost or key expired. Pending keys cleared."
                        return
                    }
                    guard try await inspect(press) else { return }
                }
            } catch is CancellationError {
                // Escape, overflow or an unrelated application took focus.
            } catch { status.stringValue = "No tap sent. " + error.localizedDescription }
        }
    }

    func inspect(_ press: InputQueue.Press?) async throws -> Bool {
        let list = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
        let candidates = list.windows.filter {
            $0.owningApplication?.bundleIdentifier == mirrorID && $0.windowLayer == 0 && $0.frame.width > 150 && $0.frame.height > 150
        }
        guard candidates.count == 1, let win = candidates.first, let pid = win.owningApplication?.processID,
              let mirror = NSRunningApplication(processIdentifier: pid) else {
            status.stringValue = "Show one iPhone Mirroring window with Safari displaying the test pad."
            return false
        }
        let config = SCStreamConfiguration()
        config.width = Int(win.frame.width)
        config.height = Int(win.frame.height)
        config.ignoreShadowsSingleWindow = true
        config.showsCursor = false
        let filter = SCContentFilter(desktopIndependentWindow: win)
        let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        guard let targets = centers(image), window.isKeyWindow else {
            status.stringValue = "Pad not recognized. Keep all 12 colored tiles visible in iPhone Mirroring. No tap sent."
            return false
        }
        guard let press else {
            status.stringValue = "12 targets found. Press an arrow or number here. macOS may ask for Accessibility permission on the first key."
            return false
        }
        let key = press.key
        try Task.checkCancellation()
        guard AXIsProcessTrusted() else {
            status.stringValue = "Enable Mirror Pad in Privacy & Security → Accessibility for clicks, then return here and press the key again."
            _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
            return false
        }
        // Activation is asynchronous. Only switch to the already verified pad.
        switchingToMirror = true
        defer { switchingToMirror = false }
        if !mirror.isActive && !mirror.activate() {
            bringForward(mirror)
        }
        for _ in 0..<20 {
            if mirror.isActive { break }
            try await Task.sleep(for: .milliseconds(25))
        }
        guard mirror.isActive else {
            status.stringValue = "Mirroring did not become active. No tap sent."
            return false
        }
        defer {
            if mirror.isActive {
                NSApp.activate()
                if !NSApp.isActive { bringForward(.current) }
                window.makeKeyAndOrderFront(nil)
            }
        }
        // Re-read after activation. Safari or the Mirroring toolbar could have moved.
        let current = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        guard let fresh = centers(current), fresh.count == targets.count else {
            status.stringValue = "The test grid disappeared after switching windows. No tap sent."
            return false
        }
        let unit = fresh[key]
        guard let frame = bounds(win.windowID), abs(frame.width-win.frame.width) <= 1,
              abs(frame.height-win.frame.height) <= 1, let mainScreen = NSScreen.screens.first else {
            status.stringValue = "Mirror resized or hidden. Try again when it is stable."
            return false
        }
        let point = CGPoint(x: frame.minX + unit.x * frame.width, y: frame.minY + unit.y * frame.height)
        // Ask AppKit which window would actually receive a mouse down. The first
        // visual layer in CGWindowList may be a click-through overlay.
        let appPoint = CGPoint(x: point.x, y: mainScreen.frame.maxY - point.y)
        guard mirror.isActive else { status.stringValue = "Mirror lost focus. No tap sent."; return false }
        let hit = NSWindow.windowNumber(at: appPoint, belowWindowWithWindowNumber: 0)
        guard hit == Int(win.windowID) else {
            status.stringValue = "Target covered. Hit window \(hit), expected \(win.windowID). No tap sent."
            return false
        }
        guard let down = CGEvent(mouseEventSource: nil, mouseType: .leftMouseDown, mouseCursorPosition: point, mouseButton: .left),
              let up = CGEvent(mouseEventSource: nil, mouseType: .leftMouseUp, mouseCursorPosition: point, mouseButton: .left)
        else { status.stringValue = "macOS could not create the click."; return false }
        for event in [down, up] {
            event.flags = []
            event.setIntegerValueField(.mouseEventClickState, value: 1)
        }
        try Task.checkCancellation()
        guard press.fresh(at: now) else {
            status.stringValue = "Key expired during verification. No tap sent."
            return false
        }
        down.post(tap: .cghidEventTap)
        try? await Task.sleep(for: .milliseconds(45))
        up.post(tap: .cghidEventTap)
        posted += 1
        sent = Array((sent + [labels[key]]).suffix(12))
        try Task.checkCancellation()
        status.stringValue = "Helper received \(received) · sent \(posted) · Esc clears queue\n" + sent.joined(separator: " ")
        try await Task.sleep(for: .milliseconds(100))
        return true
    }

    func bringForward(_ app: NSRunningApplication) {
        let element = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetAttributeValue(element, kAXFrontmostAttribute as CFString, kCFBooleanTrue)
    }

    func bounds(_ id: CGWindowID) -> CGRect? {
        let list = CGWindowListCopyWindowInfo(.optionIncludingWindow, id) as? [[String: Any]]
        guard let dict = list?.first?[kCGWindowBounds as String] as? NSDictionary else { return nil }
        return CGRect(dictionaryRepresentation: dict)
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = PadApp()
    app.delegate = delegate
    app.setActivationPolicy(.regular)
    withExtendedLifetime(delegate) { app.run() }
}
