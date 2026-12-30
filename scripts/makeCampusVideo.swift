// Makes Home's looping video (public/media/campus.mp4) from five still photos of Champaign and Urbana's
// buildings and streets: slow glides and cross-fades. Runs on a Mac:
//   swiftc -O scripts/makeCampusVideo.swift -o /tmp/makeCampusVideo
//   /tmp/makeCampusVideo <folder with the photos named below> public/media/campus.mp4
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
/// `warmth` (0 to 1) lays soft orange light over a daytime photo, so it sits beside the sunsets.
struct Scene { let image: CGImage; let from, to: Shot; let seconds: Double; let warmth: Double }
let scenes = [
  Scene(image: photo("green-street"), from: Shot(x: 0.5, y: 0.5, size: 0.84), to: Shot(x: 0.48, y: 0.55, size: 0.64), seconds: 6, warmth: 0),
  Scene(image: photo("champaign-from-above"), from: Shot(x: 0.40, y: 0.68, size: 0.62), to: Shot(x: 0.56, y: 0.69, size: 0.60), seconds: 6, warmth: 0),
  Scene(image: photo("scott-park"), from: Shot(x: 0.40, y: 0.42, size: 0.72), to: Shot(x: 0.56, y: 0.42, size: 0.72), seconds: 6, warmth: 0.5),
  // Framed low so the theatre's lit sign stays above Home's headline instead of behind it.
  Scene(image: photo("virginia-theatre"), from: Shot(x: 0.5, y: 0.57, size: 0.86), to: Shot(x: 0.5, y: 0.57, size: 0.74), seconds: 5, warmth: 0),
  Scene(image: photo("main-street-urbana"), from: Shot(x: 0.50, y: 0.56, size: 0.86), to: Shot(x: 0.42, y: 0.60, size: 0.72), seconds: 6, warmth: 0),
]
let fade = 1.2
let total = scenes.reduce(0) { $0 + $1.seconds }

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
  if scene.warmth > 0 {
    context.setAlpha(alpha * scene.warmth)
    context.setBlendMode(.softLight)
    context.setFillColor(CGColor(red: 1, green: 0.55, blue: 0.2, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  }
  context.restoreGState()
}

try? FileManager.default.removeItem(at: output)
let writer = try! AVAssetWriter(outputURL: output, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 1_700_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel],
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
