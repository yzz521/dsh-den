import Cocoa
import WebKit

/// 不用单独的 Electron。系统自带的透明置顶小窗，加载工作台已经在本机提供的桌宠页面。
final class PetHost: NSObject, NSApplicationDelegate, WKScriptMessageHandler {
  private var window: NSWindow!
  private var web: WKWebView!
  private var cursor: Timer?

  func applicationDidFinishLaunching(_ notification: Notification) {
    let page = CommandLine.arguments.dropFirst().first ?? "about:blank"
    let size = NSSize(width: 230, height: 320)
    let frame = savedFrame() ?? defaultFrame(size)
    window = NSWindow(
      contentRect: frame,
      styleMask: [.borderless],
      backing: .buffered,
      defer: false
    )
    window.isOpaque = false
    window.backgroundColor = .clear
    window.hasShadow = false
    window.level = .floating
    window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    window.hidesOnDeactivate = false
    window.ignoresMouseEvents = true

    let controller = WKUserContentController()
    controller.add(self, name: "pet")
    let config = WKWebViewConfiguration()
    config.userContentController = controller
    web = WKWebView(frame: NSRect(origin: .zero, size: window.contentView!.bounds.size), configuration: config)
    web.autoresizingMask = [.width, .height]
    web.setValue(false, forKey: "drawsBackground")
    window.contentView = web
    window.orderFrontRegardless()
    if let url = URL(string: page) {
      web.load(URLRequest(url: url))
    }

    let term = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
    signal(SIGTERM, SIG_IGN)
    term.setEventHandler { NSApp.terminate(nil) }
    term.resume()

    cursor = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in
      self?.pushCursor()
    }
  }

  func applicationWillTerminate(_ notification: Notification) {
    saveFrame()
  }

  func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let body = message.body as? [String: Any], let channel = body["channel"] as? String else { return }
    let payload = body["payload"]
    switch channel {
    case "layout":
      let open = (payload as? String) == "open"
      resize(to: open ? NSSize(width: 640, height: 480) : NSSize(width: 230, height: 320))
    case "drag-by":
      let map = payload as? [String: Any] ?? [:]
      let dx = CGFloat((map["dx"] as? NSNumber)?.doubleValue ?? 0)
      let dy = CGFloat((map["dy"] as? NSNumber)?.doubleValue ?? 0)
      var origin = window.frame.origin
      origin.x += dx
      origin.y -= dy
      window.setFrameOrigin(origin)
    case "drag-end":
      saveFrame()
    case "passthrough":
      let ignore = payload as? Bool ?? ((payload as? NSNumber)?.boolValue ?? true)
      window.ignoresMouseEvents = ignore
    case "focus-harness":
      NSWorkspace.shared.open(URL(fileURLWithPath: "/Applications/DeepSeek Harness.app"))
    case "quit":
      NSApp.terminate(nil)
    default:
      break
    }
  }

  private func resize(to size: NSSize) {
    var frame = window.frame
    frame.origin.y += frame.size.height - size.height
    frame.size = size
    window.setFrame(frame, display: true)
  }

  private func pushCursor() {
    let screenPoint = NSEvent.mouseLocation
    let local = window.convertPoint(fromScreen: screenPoint)
    let x = local.x
    let y = window.frame.height - local.y
    let js = "window.__petCursor && window.__petCursor(\(x), \(y))"
    web.evaluateJavaScript(js, completionHandler: nil)
  }

  private func stateFile() -> String {
    NSString(string: "~/.dsh/workbench/pet-host.json").expandingTildeInPath
  }

  private func savedFrame() -> NSRect? {
    guard let data = try? Data(contentsOf: URL(fileURLWithPath: stateFile())),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let x = json["x"] as? NSNumber, let y = json["y"] as? NSNumber,
          let w = json["w"] as? NSNumber, let h = json["h"] as? NSNumber else { return nil }
    return NSRect(x: x.doubleValue, y: y.doubleValue, width: w.doubleValue, height: h.doubleValue)
  }

  private func defaultFrame(_ size: NSSize) -> NSRect {
    let area = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
    return NSRect(x: area.maxX - size.width - 24, y: area.minY + 24, width: size.width, height: size.height)
  }

  private func saveFrame() {
    let frame = window.frame
    let json: [String: Double] = ["x": frame.origin.x, "y": frame.origin.y, "w": frame.width, "h": frame.height]
    guard let data = try? JSONSerialization.data(withJSONObject: json) else { return }
    let url = URL(fileURLWithPath: stateFile())
    try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try? data.write(to: url)
  }
}

let app = NSApplication.shared
let host = PetHost()
app.setActivationPolicy(.accessory)
app.delegate = host
app.run()
