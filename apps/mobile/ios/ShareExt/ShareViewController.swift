import UIKit
import UniformTypeIdentifiers

/// The iPhone Share sheet entry: takes the photos, voice notes and text shared from WhatsApp (or any app), saves them in the
/// App Group folder the app reads, and opens the app. Nothing is sent anywhere from here.
class ShareViewController: UIViewController {
  private let groupId = "group.com.wehdathub"
  private let maxItems = 30
  private let maxZipBytes = 1024 * 1024 * 1024
  private let maxPhotoBytes = 25 * 1024 * 1024
  private let maxVoiceBytes = 3 * 1024 * 1024
  private var files: [[String: String]] = []
  private var text: String?
  private var tooBig = false

  private func maxBytes(mime: String, ext: String) -> Int {
    if ext == "zip" || mime.contains("zip") { return maxZipBytes }
    if mime.hasPrefix("audio/") || ["opus", "ogg", "m4a", "mp3", "wav", "aac"].contains(ext) { return maxVoiceBytes }
    return maxPhotoBytes
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    let spinner = UIActivityIndicatorView(style: .large)
    spinner.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(spinner)
    NSLayoutConstraint.activate([spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor), spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor)])
    spinner.startAnimating()
    collect()
  }

  private func folder() -> URL? {
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupId) else { return nil }
    let dir = base.appendingPathComponent("shared", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  private func collect() {
    guard let dir = folder() else { return finish() }
    // A new share replaces the old one.
    (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil))?.forEach { try? FileManager.default.removeItem(at: $0) }
    let providers = Array((extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }.prefix(maxItems))
    processNext(0, providers: providers, dir: dir)
  }

  /// Processes one attachment at a time so peak memory stays flat even for in-memory images and order is preserved.
  private func processNext(_ i: Int, providers: [NSItemProvider], dir: URL) {
    guard i < providers.count else {
      save(dir)
      return
    }
    let p = providers[i]
    let types: [(String, String)] = [(UTType.image.identifier, "image/jpeg"), (UTType.audio.identifier, "audio/mp4"), (UTType.fileURL.identifier, "application/octet-stream"), (UTType.plainText.identifier, "text/plain")]
    guard let match = types.first(where: { p.hasItemConformingToTypeIdentifier($0.0) }) else {
      processNext(i + 1, providers: providers, dir: dir)
      return
    }
    let advance = { DispatchQueue.main.async { self.processNext(i + 1, providers: providers, dir: dir) } }
    p.loadItem(forTypeIdentifier: match.0, options: nil) { item, _ in
      defer { advance() }
      if match.1 == "text/plain" {
        if let s = item as? String {
          self.text = ((self.text ?? "") + "\n" + s).trimmingCharacters(in: .whitespacesAndNewlines)
        }
        return
      }
      var data: Data?
      var name = "shared_\(i)"
      var mime = match.1
      if let url = item as? URL {
        name = url.lastPathComponent
        let ext = url.pathExtension.lowercased()
        if let t = UTType(filenameExtension: ext), let m = t.preferredMIMEType { mime = m }
        if ext == "opus" || ext == "ogg" { mime = "audio/ogg" }
        // A file is copied, never read into memory: a WhatsApp chat export (a zip with photos) can be hundreds of MB, far more than a share extension may hold.
        let copy = dir.appendingPathComponent("\(i)_\(name.replacingOccurrences(of: "/", with: "_"))")
        let bytes = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        if bytes > self.maxBytes(mime: mime, ext: ext) {
          self.tooBig = true
          return
        }
        if (try? FileManager.default.copyItem(at: url, to: copy)) != nil {
          self.files.append(["path": copy.path, "mimeType": ext == "zip" ? "application/zip" : mime, "name": name])
        }
        return
      } else if let img = item as? UIImage {
        data = img.jpegData(compressionQuality: 0.85)
        name = "shared_\(i).jpg"
      } else if let d = item as? Data {
        data = d
      }
      guard let bytes = data else { return }
      let ext = (name as NSString).pathExtension.lowercased()
      if bytes.count > self.maxBytes(mime: mime, ext: ext) {
        self.tooBig = true
        return
      }
      let target = dir.appendingPathComponent("\(i)_\(name.replacingOccurrences(of: "/", with: "_"))")
      do {
        try bytes.write(to: target)
        self.files.append(["path": target.path, "mimeType": mime, "name": name])
      } catch {}
    }
  }

  private func save(_ dir: URL) {
    var payload: [String: Any] = ["files": files, "tooBig": tooBig]
    if let t = text { payload["text"] = t }
    if let json = try? JSONSerialization.data(withJSONObject: payload) {
      try? json.write(to: dir.appendingPathComponent("pending.json"))
    }
    finish(open: true)
  }

  /// Opens the app through its own link (an extension has no direct way to), then closes the sheet.
  private func finish(open: Bool = false) {
    if open, let url = URL(string: "wehdathub://share") {
      let selector = NSSelectorFromString("openURL:options:completionHandler:")
      var responder: UIResponder? = self
      while let r = responder {
        if !(r is UIViewController), r.responds(to: selector),
           let cls = object_getClass(r),
           let method = class_getInstanceMethod(cls, selector) {
          typealias OpenURLFunc = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, (@convention(block) (Bool) -> Void)?) -> Void
          let openURL = unsafeBitCast(method_getImplementation(method), to: OpenURLFunc.self)
          let done: @convention(block) (Bool) -> Void = { _ in
            DispatchQueue.main.async {
              self.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
            }
          }
          openURL(r, selector, url as NSURL, [:], done)
          return
        }
        responder = r.next
      }
    }
    extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
  }
}
