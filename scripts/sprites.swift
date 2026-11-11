// Apple Vision image matching for team preview. Reads one JSON command per line on stdin, prints one JSON line each:
//   { cmd: "refs", set, dir, bg: [r, g, b], framed }   load every <name>.png in dir into a named set (default "sprites"),
//                                              flattened onto bg (framed: cut from frames, background left in) -> { refs: n }
//   { cmd: "match", set, file, boxes, top }    each box's closest refs -> { matches: [[[name, shape, colors], ...], ...] }
//   { cmd: "color", file, boxes }              each box's mean color 0-255 -> { colors: [[r, g, b], ...] }
//   { cmd: "crop", file, boxes, out }          writes out/<i>.png (learned sprites, checking box positions)
// Boxes are [x, y, w, h] in 0-1 image coordinates, origin top-left. shape is the Vision feature print distance;
// colors compares the colors of the Pokémon itself (the reference's opaque pixels, the box's pixels unlike its edges),
// 0 (same) to 1, since the game's sprites are posed differently from the references.
import Foundation
import Vision
import AppKit

struct Ref { let name: String; let print: VNFeaturePrintObservation; let hist: [Float] }
var refs: [String: [Ref]] = [:]

func load(_ path: String) -> CGImage? {
  NSImage(contentsOfFile: path)?.cgImage(forProposedRect: nil, context: nil, hints: nil)
}

func crop(_ img: CGImage, _ b: [Double]) -> CGImage? {
  let w = Double(img.width), h = Double(img.height)
  let r = CGRect(x: b[0] * w, y: b[1] * h, width: b[2] * w, height: b[3] * h).integral
  return img.cropping(to: r.intersection(CGRect(x: 0, y: 0, width: w, height: h)))
}

func flatten(_ img: CGImage, _ bg: [Double]) -> CGImage? {
  let ctx = CGContext(data: nil, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
  ctx?.setFillColor(CGColor(red: bg[0] / 255, green: bg[1] / 255, blue: bg[2] / 255, alpha: 1))
  ctx?.fill(CGRect(x: 0, y: 0, width: img.width, height: img.height))
  ctx?.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
  return ctx?.makeImage()
}

func featurePrint(_ img: CGImage) -> VNFeaturePrintObservation? {
  let req = VNGenerateImageFeaturePrintRequest()
  try? VNImageRequestHandler(cgImage: img).perform([req])
  return req.results?.first
}

func pixels(_ img: CGImage, _ n: Int) -> [UInt8] {
  var px = [UInt8](repeating: 0, count: n * n * 4)
  let ctx = CGContext(data: &px, width: n, height: n, bitsPerComponent: 8, bytesPerRow: n * 4,
                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
  ctx?.interpolationQuality = .medium
  ctx?.draw(img, in: CGRect(x: 0, y: 0, width: n, height: n))
  return px
}

func meanColor(_ img: CGImage) -> [Int] {
  let n = 16
  let px = pixels(img, n)
  var sum = [0, 0, 0]
  for i in 0..<(n * n) { for c in 0..<3 { sum[c] += Int(px[i * 4 + c]) } }
  return sum.map { $0 / (n * n) }
}

// 28 bins: 4 greys by brightness, then 12 hues × dark/bright. Normalized to sum 1.
func bin(_ r: Float, _ g: Float, _ b: Float) -> Int {
  let mx = max(r, g, b), mn = min(r, g, b)
  let s = mx > 0 ? (mx - mn) / mx : 0
  if s < 0.25 || mx < 0.15 { return mx < 0.15 ? 0 : mx < 0.45 ? 1 : mx < 0.75 ? 2 : 3 }
  var h: Float = mx == r ? (g - b) / (mx - mn) : mx == g ? 2 + (b - r) / (mx - mn) : 4 + (r - g) / (mx - mn)
  h = (h < 0 ? h + 6 : h) / 6
  return 4 + min(11, Int(h * 12)) * 2 + (mx < 0.6 ? 0 : 1)
}

func hist(_ img: CGImage, opaque: Bool) -> [Float] {
  let n = 48
  let px = pixels(img, n)
  let at = { (i: Int) -> (Float, Float, Float, Float) in
    (Float(px[i * 4]) / 255, Float(px[i * 4 + 1]) / 255, Float(px[i * 4 + 2]) / 255, Float(px[i * 4 + 3]) / 255)
  }
  // A box's background: the median of its edge pixels; pixels close to it aren't the Pokémon.
  var edge: [(Float, Float, Float)] = []
  if !opaque {
    for k in 0..<n {
      for i in [k, (n - 1) * n + k, k * n, k * n + n - 1] { let p = at(i); edge.append((p.0, p.1, p.2)) }
    }
  }
  let med = { (f: ((Float, Float, Float)) -> Float) -> Float in let v = edge.map(f).sorted(); return v.isEmpty ? 0 : v[v.count / 2] }
  let bg = (med { $0.0 }, med { $0.1 }, med { $0.2 })
  var out = [Float](repeating: 0, count: 28)
  var total: Float = 0
  for i in 0..<(n * n) {
    var (r, g, b, a) = at(i)
    if opaque {
      if a < 0.5 { continue }
      r /= a; g /= a; b /= a
    } else if abs(r - bg.0) + abs(g - bg.1) + abs(b - bg.2) < 0.3 {
      continue
    }
    out[bin(r, g, b)] += 1
    total += 1
  }
  return total > 0 ? out.map { $0 / total } : out
}

// Hellinger distance between two histograms.
func histDist(_ p: [Float], _ q: [Float]) -> Float {
  var bc: Float = 0
  for i in 0..<min(p.count, q.count) { bc += (p[i] * q[i]).squareRoot() }
  return max(0, 1 - bc).squareRoot()
}

func run(_ cmd: [String: Any]) -> [String: Any] {
  let name = cmd["cmd"] as? String ?? ""
  let set = cmd["set"] as? String ?? "sprites"
  if name == "refs" {
    let dir = cmd["dir"] as? String ?? ""
    let bg = cmd["bg"] as? [Double] ?? [128, 128, 128]
    let framed = cmd["framed"] as? Bool ?? false
    refs[set] = []
    for f in (try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? [] where f.hasSuffix(".png") {
      if let img = load("\(dir)/\(f)"), let flat = flatten(img, bg), let p = featurePrint(flat) {
        refs[set]!.append(Ref(name: String(f.dropLast(4)), print: p, hist: hist(img, opaque: !framed)))
      }
    }
    return ["refs": refs[set]!.count]
  }
  guard let file = cmd["file"] as? String, let img = load(file) else { return ["error": "unreadable"] }
  let boxes = (cmd["boxes"] as? [[Double]]) ?? []
  let crops = boxes.map { crop(img, $0) }
  switch name {
  case "match":
    let top = cmd["top"] as? Int ?? 5
    let matches: [[[Any]]] = crops.map { c in
      guard let c = c, let p = featurePrint(c) else { return [] }
      let h = hist(c, opaque: false)
      var d: [(String, Float, Float)] = []
      for r in refs[set] ?? [] {
        var dist: Float = 0
        if (try? p.computeDistance(&dist, to: r.print)) != nil { d.append((r.name, dist, histDist(h, r.hist))) }
      }
      let round = { (v: Float) in (Double(v) * 1000).rounded() / 1000 }
      return d.sorted { $0.1 < $1.1 }.prefix(top).map { [$0.0, round($0.1), round($0.2)] }
    }
    return ["matches": matches]
  case "color":
    return ["colors": crops.map { $0.map(meanColor) ?? [0, 0, 0] }]
  case "crop":
    let out = cmd["out"] as? String ?? "/tmp"
    for (i, c) in crops.enumerated() {
      guard let c = c else { continue }
      let rep = NSBitmapImageRep(cgImage: c)
      try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: "\(out)/\(i).png"))
    }
    return ["crops": crops.count]
  default:
    return ["error": "unknown command"]
  }
}

setvbuf(stdout, nil, _IOLBF, 0)
while let line = readLine() {
  guard let data = line.data(using: .utf8), let cmd = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
    print(#"{"error":"bad json"}"#)
    continue
  }
  let out = try! JSONSerialization.data(withJSONObject: run(cmd))
  print(String(data: out, encoding: .utf8)!)
}
