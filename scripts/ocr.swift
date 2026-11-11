// Apple Vision text recognition. Usage: swift scripts/ocr.swift <image>...
// Prints one JSON line per image: { file, lines: [{ text, conf, box: [x, y, w, h] }] }
// with box in 0–1 image coordinates, origin top-left.
import Foundation
import Vision
import AppKit

for path in CommandLine.arguments.dropFirst() {
  guard let img = NSImage(contentsOfFile: path),
        let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    FileHandle.standardError.write("can't read \(path)\n".data(using: .utf8)!)
    continue
  }
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate
  req.usesLanguageCorrection = false
  try VNImageRequestHandler(cgImage: cg).perform([req])
  let lines: [[String: Any]] = (req.results ?? []).compactMap { o in
    guard let c = o.topCandidates(1).first else { return nil }
    let b = o.boundingBox
    let box = [b.minX, 1 - b.maxY, b.width, b.height].map { ($0 * 1000).rounded() / 1000 }
    return ["text": c.string, "conf": (Double(c.confidence) * 100).rounded() / 100, "box": box]
  }
  let out = try JSONSerialization.data(withJSONObject: ["file": path, "lines": lines])
  print(String(data: out, encoding: .utf8)!)
}
