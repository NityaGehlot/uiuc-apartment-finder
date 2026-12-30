// Makes Home's looping video (public/media/campus.mp4) from still campus photos: slow glides, cross-fades,
// leaves in fall, and snow in winter. Runs on a Mac:
//   swiftc -O scripts/makeCampusVideo.swift -o /tmp/makeCampusVideo
//   /tmp/makeCampusVideo <folder with union.jpg, quad-wide.jpg, altgeld.jpg, quad.jpg> public/media/campus.mp4
// The photos and their licenses are listed in public/media/CREDITS.md.
import AVFoundation
import CoreGraphics
import ImageIO

let folder = CommandLine.arguments[1], output = URL(fileURLWithPath: CommandLine.arguments[2])
let width = 1600, height = 900, fps = 30
func photo(_ name: String) -> CGImage {
  let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: "\(folder)/\(name).jpg") as CFURL, nil)!
  return CGImageSourceCreateImageAtIndex(source, 0, nil)!
}
/// A crop of the photo: its center (0 to 1, from the top left) and its height as a share of the photo's.
struct Shot { let x, y, size: Double }
struct Scene { let image: CGImage; let from, to: Shot; let seconds: Double; let falling: String? }
let scenes = [
  Scene(image: photo("union"), from: Shot(x: 0.34, y: 0.5, size: 0.98), to: Shot(x: 0.60, y: 0.47, size: 0.86), seconds: 7, falling: "leaves"),
  Scene(image: photo("quad-wide"), from: Shot(x: 0.24, y: 0.5, size: 0.99), to: Shot(x: 0.56, y: 0.5, size: 0.99), seconds: 6, falling: nil),
  Scene(image: photo("altgeld"), from: Shot(x: 0.5, y: 0.55, size: 0.75), to: Shot(x: 0.42, y: 0.52, size: 0.70), seconds: 6, falling: "snow"),
  Scene(image: photo("quad"), from: Shot(x: 0.76, y: 0.42, size: 0.44), to: Shot(x: 0.72, y: 0.42, size: 0.50), seconds: 5, falling: nil),
]
let fade = 1.2
let total = scenes.reduce(0) { $0 + $1.seconds }

var seed: UInt64 = 7
func random() -> Double { seed = seed &* 6364136223846793005 &+ 1442695040888963407; return Double(seed >> 33) / Double(1 << 31) }
let bits = (0..<70).map { _ in (x: random(), y: random(), speed: 0.5 + random(), size: random(), turn: random()) }

func draw(_ scene: Scene, at time: Double, alpha: Double, in context: CGContext) {
  let share = min(max((time + fade) / (scene.seconds + fade), 0), 1)
  let mix = { (a: Double, b: Double) in a + (b - a) * share }
  let imageWidth = Double(scene.image.width), imageHeight = Double(scene.image.height)
  let scale = Double(height) / (mix(scene.from.size, scene.to.size) * imageHeight)
  let w = imageWidth * scale, h = imageHeight * scale
  let left = min(0, max(Double(width) - w, Double(width) / 2 - mix(scene.from.x, scene.to.x) * w))
  let bottom = min(0, max(Double(height) - h, Double(height) / 2 - (1 - mix(scene.from.y, scene.to.y)) * h))
  context.saveGState()
  context.setAlpha(alpha)
  context.draw(scene.image, in: CGRect(x: left, y: bottom, width: w, height: h))
  if let falling = scene.falling {
    let leaves = falling == "leaves"
    for (index, bit) in bits.enumerated() where !leaves || index < 22 {
      let fall = (bit.y + (time + 3) * bit.speed * (leaves ? 0.07 : 0.05)).truncatingRemainder(dividingBy: 1)
      let sway = sin((time + bit.turn * 6) * (1 + bit.speed)) * 0.02
      let drift = (bit.x + time * (leaves ? 0.03 : 0.008) + sway).truncatingRemainder(dividingBy: 1)
      context.saveGState()
      context.translateBy(x: drift * Double(width), y: (1 - fall) * Double(height))
      context.setAlpha(alpha * (leaves ? 0.9 : 0.75))
      if leaves {
        context.rotate(by: bit.turn * 6 + time * bit.speed * 1.6)
        context.scaleBy(x: 1, y: 0.35 + 0.65 * abs(sin(time * bit.speed * 2 + bit.turn * 6)))
        context.setFillColor([CGColor(red: 0.78, green: 0.22, blue: 0.10, alpha: 1), CGColor(red: 0.90, green: 0.45, blue: 0.10, alpha: 1), CGColor(red: 0.80, green: 0.58, blue: 0.16, alpha: 1)][index % 3])
        let r = 5 + bit.size * 6
        let leaf = CGMutablePath()
        leaf.move(to: CGPoint(x: -r, y: 0))
        leaf.addQuadCurve(to: CGPoint(x: r, y: 0), control: CGPoint(x: 0, y: r * 1.1))
        leaf.addQuadCurve(to: CGPoint(x: -r, y: 0), control: CGPoint(x: 0, y: -r * 1.1))
        context.addPath(leaf); context.fillPath()
      } else {
        let r = 1.2 + bit.size * 2.6
        context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        context.fillEllipse(in: CGRect(x: -r, y: -r, width: r * 2, height: r * 2))
      }
      context.restoreGState()
    }
  }
  context.restoreGState()
}

try? FileManager.default.removeItem(at: output)
let writer = try! AVAssetWriter(outputURL: output, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 1_900_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel],
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
])
writer.add(input); writer.startWriting(); writer.startSession(atSourceTime: .zero)
for frame in 0..<Int(total * Double(fps)) {
  autoreleasepool {
    while !input.isReadyForMoreMediaData { usleep(2000) }
    var buffer: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
    CVPixelBufferLockBaseAddress(buffer!, [])
    let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer!), width: width, height: height, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer!), space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
    context.interpolationQuality = .high
    var time = Double(frame) / Double(fps), index = 0
    while time >= scenes[index].seconds { time -= scenes[index].seconds; index += 1 }
    draw(scenes[index], at: time, alpha: 1, in: context)
    // The next scene fades in over the end of this one; the last fades into the first, so the loop has no jump.
    let untilNext = scenes[index].seconds - time
    if untilNext < fade {
      let share = 1 - untilNext / fade
      draw(scenes[(index + 1) % scenes.count], at: -untilNext, alpha: share * share * (3 - 2 * share), in: context)
    }
    CVPixelBufferUnlockBaseAddress(buffer!, [])
    adaptor.append(buffer!, withPresentationTime: CMTime(value: CMTimeValue(frame), timescale: CMTimeScale(fps)))
  }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
print(writer.status == .completed ? "done" : "failed: \(String(describing: writer.error))")
