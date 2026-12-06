import AppKit

// Peek mark: a head peeking up over the bottom edge, two eyes looking up at you.
let accent = NSColor(srgbRed: 0xC8/255.0, green: 0xFF/255.0, blue: 0x2D/255.0, alpha: 1)
let ink = NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 1)

enum Mode { case icon, tile, foreground, mono }

func render(_ mode: Mode, size: Int, to path: String) {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
                             samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                             bytesPerRow: 0, bitsPerPixel: 0)!
  let ctx = NSGraphicsContext(bitmapImageRep: rep)!
  NSGraphicsContext.current = ctx
  let g = ctx.cgContext
  let s = CGFloat(size) / 1024.0
  // Work in a 1024 top-left coordinate space.
  g.translateBy(x: 0, y: CGFloat(size)); g.scaleBy(x: s, y: -s)

  let full = CGRect(x: 0, y: 0, width: 1024, height: 1024)
  if mode == .tile { g.addPath(CGPath(roundedRect: full, cornerWidth: 232, cornerHeight: 232, transform: nil)); g.clip() }
  if mode == .icon || mode == .tile { g.setFillColor(accent.cgColor); g.fill(full) }

  // Head: a dome rising from below the bottom edge.
  let head = CGRect(x: 512 - 452, y: 478, width: 904, height: 904)
  g.setFillColor(ink.cgColor); g.fillEllipse(in: head)

  // Eyes.
  for cx in [CGFloat(512 - 152), CGFloat(512 + 152)] {
    let eye = CGRect(x: cx - 112, y: 600, width: 224, height: 276)
    if mode == .mono { g.setBlendMode(.clear); g.fillEllipse(in: eye); g.setBlendMode(.normal); continue }
    g.setFillColor(NSColor.white.cgColor); g.fillEllipse(in: eye)
    // Pupil, looking up and to the right.
    g.setFillColor(ink.cgColor); g.fillEllipse(in: CGRect(x: cx + 24 - 62, y: 628, width: 124, height: 124))
    g.setFillColor(NSColor.white.cgColor); g.fillEllipse(in: CGRect(x: cx + 46, y: 648, width: 34, height: 34))
  }
  NSGraphicsContext.current = nil
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
}

let out = CommandLine.arguments[1]
render(.icon, size: 1024, to: "\(out)/icon.png")
render(.tile, size: 512, to: "\(out)/logo.png")
render(.tile, size: 304, to: "\(out)/splash-icon.png")
render(.tile, size: 96, to: "\(out)/favicon.png")
render(.foreground, size: 1024, to: "\(out)/android-icon-foreground.png")
render(.mono, size: 1024, to: "\(out)/android-icon-monochrome.png")
