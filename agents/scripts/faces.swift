// Prints the largest face in each image as JSON, using macOS Vision:
//   swift scripts/faces.swift a.png b.png   ->   {"file":"a.png","x":0.41,"y":0.08,"w":0.18,"h":0.10}
// x, y are the face's top-left as fractions of the image width and height (y from the top); null if none.
import Foundation
import Vision

for path in CommandLine.arguments.dropFirst() {
    let request = VNDetectFaceRectanglesRequest()
    try? VNImageRequestHandler(url: URL(fileURLWithPath: path)).perform([request])
    let largest = (request.results ?? []).max { $0.boundingBox.width * $0.boundingBox.height < $1.boundingBox.width * $1.boundingBox.height }
    var out: [String: Any] = ["file": path]
    if let b = largest?.boundingBox {
        out["x"] = b.minX; out["y"] = 1 - b.maxY; out["w"] = b.width; out["h"] = b.height
    }
    let data = try JSONSerialization.data(withJSONObject: out)
    print(String(data: data, encoding: .utf8)!)
}
