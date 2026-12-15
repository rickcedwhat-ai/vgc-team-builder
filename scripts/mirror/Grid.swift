import CoreGraphics
import Foundation

// Physical number keys work even when Shift changes the typed character.
let keyCodes: [UInt16] = [123, 126, 125, 124, 18, 19, 20, 21]
let labels = ["←", "↑", "↓", "→", "1", "2", "3", "4", "⇧1", "⇧2", "⇧3", "⇧4"]
func padIndex(_ key: UInt16, shifted: Bool) -> Int? {
    guard let i = keyCodes.firstIndex(of: key) else { return nil }
    return shifted && i >= 4 ? i + 4 : i
}

// Require 3 rows of 4 pink/cyan pairs. Fail closed on a partial, extra or uneven grid.
func centers(_ image: CGImage) -> [CGPoint]? {
    let w = image.width, h = image.height
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w*4,
                              space: CGColorSpace(name: CGColorSpace.sRGB)!,
                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue),
          let bytes = ctx.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    func stripe(_ x: Int, _ y: Int) -> Int {
        let p = bytes.advanced(by: 4*(y*w+x))
        if p[0] > 195 && p[1] < 75 && p[2] > 120 { return 1 }
        if p[0] < 65 && p[1] > 175 && p[2] > 205 { return 2 }
        return 0
    }
    var bands: [(top: Int, bottom: Int, marks: [Int])] = []
    for y in 0..<h {
        var marks: [Int] = []
        var x = 0
        while x < w {
            let kind = stripe(x, y)
            if kind == 0 { x += 1; continue }
            let start = x
            while x < w && stripe(x, y) == kind { x += 1 }
            if x-start < 2 { continue }
            if kind != marks.count % 2 + 1 { marks.removeAll(); break }
            marks.append((start+x)/2)
        }
        guard marks.count == 8 else { continue }
        if let prev = bands.last, y == prev.bottom+1 {
            guard zip(prev.marks, marks).allSatisfy({ abs($0-$1) <= 3 }) else { return nil }
            bands[bands.count-1].bottom = y
        } else {
            bands.append((y, y, marks))
        }
    }
    guard bands.count == 3 else { return nil }
    let first = bands[0], spacing = bands[1].top-first.top
    let width = first.marks[1]-first.marks[0]
    guard width > w/10, spacing > h/10, abs(bands[2].top-bands[1].top-spacing) <= 4 else { return nil }
    var points = [CGPoint]()
    for band in bands {
        guard abs((band.bottom-band.top+1)*2-spacing) < max(6, spacing/5),
              zip(band.marks, first.marks).allSatisfy({ abs($0-$1) <= 3 }) else { return nil }
        for i in stride(from: 0, to: 8, by: 2) {
            let left = band.marks[i], right = band.marks[i+1]
            guard abs(right-left-width) <= 4 else { return nil }
            points.append(CGPoint(x: CGFloat(left+right)/CGFloat(2*w), y: CGFloat(band.top+band.bottom)/CGFloat(2*h)))
        }
    }
    return points
}
