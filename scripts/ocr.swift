// Apple Vision text recognition. Usage: swift scripts/ocr.swift <image>...
// With no arguments it reads image paths from stdin, one per line (the server keeps it running that way).
// Prints one JSON line per image: { file, lines: [{ text, conf, box: [x, y, w, h] }], people: [[x, y, w, h, conf]] }
// with boxes in 0–1 image coordinates, origin top-left; people are whoever stands between the camera and the TV.
import Foundation
import Vision
import AppKit

func recognize(_ path: String) -> String {
  guard let img = NSImage(contentsOfFile: path),
        let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    return #"{"file":"\#(path)","lines":[],"error":"unreadable"}"#
  }
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate
  req.usesLanguageCorrection = false
  let humans = VNDetectHumanRectanglesRequest()
  try? VNImageRequestHandler(cgImage: cg).perform([req, humans])
  let people: [[Double]] = (humans.results ?? []).map { o in
    let b = o.boundingBox
    return [b.minX, 1 - b.maxY, b.width, b.height, Double(o.confidence)].map { ($0 * 1000).rounded() / 1000 }
  }
  let lines: [[String: Any]] = (req.results ?? []).compactMap { o in
    guard let c = o.topCandidates(1).first else { return nil }
    let b = o.boundingBox
    let box = [b.minX, 1 - b.maxY, b.width, b.height].map { ($0 * 1000).rounded() / 1000 }
    return ["text": c.string, "conf": (Double(c.confidence) * 100).rounded() / 100, "box": box]
  }
  let out = try! JSONSerialization.data(withJSONObject: ["file": path, "lines": lines, "people": people])
  return String(data: out, encoding: .utf8)!
}

let args = CommandLine.arguments.dropFirst()
if args.isEmpty {
  setvbuf(stdout, nil, _IOLBF, 0)
  while let line = readLine() {
    let path = line.trimmingCharacters(in: .whitespaces)
    if !path.isEmpty { print(recognize(path)) }
  }
} else {
  for path in args { print(recognize(path)) }
}
