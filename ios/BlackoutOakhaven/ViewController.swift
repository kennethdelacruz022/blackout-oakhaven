import UIKit
import WebKit
import CoreMotion
import AVFoundation

final class LocalGameSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "blackout-app"
    static let host = "blackout.local"

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(NSError(domain: "BlackoutScheme", code: 400))
            return
        }
        var relPath = url.path
        if relPath.isEmpty || relPath == "/" {
            relPath = "/index.html"
        }
        let cleanRel = relPath.hasPrefix("/") ? String(relPath.dropFirst()) : relPath

        guard let gameRoot = Bundle.main.resourceURL?.appendingPathComponent("game", isDirectory: true) else {
            respond404(url: url, task: urlSchemeTask)
            return
        }
        let fileUrl = gameRoot.appendingPathComponent(cleanRel).standardizedFileURL
        guard fileUrl.path.hasPrefix(gameRoot.standardizedFileURL.path),
              let data = try? Data(contentsOf: fileUrl) else {
            respond404(url: url, task: urlSchemeTask)
            return
        }

        let mime = guessMime(cleanRel)
        let headers: [String: String] = [
            "Content-Type": mime,
            "Content-Length": "\(data.count)",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache"
        ]
        if let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) {
            urlSchemeTask.didReceive(resp)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } else {
            urlSchemeTask.didFailWithError(NSError(domain: "BlackoutScheme", code: 500))
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private func respond404(url: URL, task: WKURLSchemeTask) {
        let body = Data("Not Found".utf8)
        let resp = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Length": "\(body.count)"
        ])!
        task.didReceive(resp)
        task.didReceive(body)
        task.didFinish()
    }

    private func guessMime(_ path: String) -> String {
        let low = path.lowercased()
        if low.hasSuffix(".html") { return "text/html; charset=utf-8" }
        if low.hasSuffix(".js") || low.hasSuffix(".mjs") { return "application/javascript; charset=utf-8" }
        if low.hasSuffix(".css") { return "text/css; charset=utf-8" }
        if low.hasSuffix(".json") || low.hasSuffix(".webmanifest") { return "application/json; charset=utf-8" }
        if low.hasSuffix(".png") { return "image/png" }
        if low.hasSuffix(".jpg") || low.hasSuffix(".jpeg") { return "image/jpeg" }
        if low.hasSuffix(".svg") { return "image/svg+xml" }
        if low.hasSuffix(".wasm") { return "application/wasm" }
        return "application/octet-stream"
    }
}

final class ViewController: UIViewController, WKScriptMessageHandler, WKUIDelegate {
    private static let prefsKey = "oakhaven_blackout_settings_json_v2"

    private var webView: WKWebView!
    private let motionManager = CMMotionManager()
    private let gyroQueue = OperationQueue()
    private var gyroEnabled = true
    private var lastGyroTs: TimeInterval = 0
    private let gyroLock = NSLock()
    private var accYaw: Double = 0
    private var accPitch: Double = 0
    private var cachedOrientation: UIInterfaceOrientation = .landscapeRight
    private var displayLink: CADisplayLink?

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 5/255, green: 7/255, blue: 10/255, alpha: 1)

        gyroQueue.name = "com.oakhaven.blackout.gyro"
        gyroQueue.maxConcurrentOperationCount = 1

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        config.setURLSchemeHandler(LocalGameSchemeHandler(), forURLScheme: LocalGameSchemeHandler.scheme)

        let ucc = WKUserContentController()
        ucc.add(self, name: "saveSettings")
        ucc.add(self, name: "setGyro")
        ucc.add(self, name: "vibrate")
        ucc.add(self, name: "exitApp")

        let savedJson = UserDefaults.standard.string(forKey: Self.prefsKey) ?? ""
        let escapedSaved = jsEscape(savedJson)
        let hasGyro = motionManager.isGyroAvailable ? "true" : "false"

        // Expose the exact native bridge API used by main.js & config.js (zero JS divergence!)
        let bridgeScript = """
        (function() {
          var _saved = "\(escapedSaved)";
          var _gyYaw = 0, _gyPitch = 0;
          window.__iosPushGyro = function(dy, dp) { _gyYaw += dy; _gyPitch += dp; };
          window.AndroidBridge = {
            saveSettingsJson: function(json) {
              _saved = String(json || "");
              try { window.webkit.messageHandlers.saveSettings.postMessage(_saved); } catch(e) {}
              return true;
            },
            loadSettingsJson: function() { return _saved; },
            hasGyroscope: function() { return \(hasGyro); },
            setGyroActive: function(en) {
              try { window.webkit.messageHandlers.setGyro.postMessage(Boolean(en)); } catch(e) {}
            },
            consumeGyro: function() {
              if (_gyYaw === 0 && _gyPitch === 0) return "0,0";
              var out = _gyYaw.toFixed(6) + "," + _gyPitch.toFixed(6);
              _gyYaw = 0; _gyPitch = 0;
              return out;
            },
            vibrate: function(ms) {
              try { window.webkit.messageHandlers.vibrate.postMessage(Number(ms) || 18); } catch(e) {}
            },
            exitApp: function() {
              try { window.webkit.messageHandlers.exitApp.postMessage(true); } catch(e) {}
            }
          };
        })();
        """
        ucc.addUserScript(WKUserScript(source: bridgeScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController = ucc

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.uiDelegate = self
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.isOpaque = true
        webView.backgroundColor = view.backgroundColor
        webView.scrollView.backgroundColor = view.backgroundColor
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        view.addSubview(webView)

        let entryUrl = URL(string: "\(LocalGameSchemeHandler.scheme)://\(LocalGameSchemeHandler.host)/index.html")!
        webView.load(URLRequest(url: entryUrl))

        startGyroIfNeeded()
        startGyroFlushLoop()
    }

    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView,
                 requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        if type == .microphone {
            configureVoiceAudioSession()
            decisionHandler(.grant)
        } else {
            decisionHandler(.deny)
        }
    }

    private func configureVoiceAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetooth, .mixWithOthers])
        try? session.setActive(true)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.name {
        case "saveSettings":
            if let json = message.body as? String {
                UserDefaults.standard.set(json, forKey: Self.prefsKey)
                UserDefaults.standard.synchronize()
            }
        case "setGyro":
            let enabled = (message.body as? Bool) ?? false
            gyroEnabled = enabled
            if enabled { startGyroIfNeeded() } else { stopGyro() }
        case "vibrate":
            let ms = (message.body as? Int) ?? 18
            let style: UIImpactFeedbackGenerator.FeedbackStyle = ms >= 45 ? .heavy : (ms >= 22 ? .medium : .light)
            let gen = UIImpactFeedbackGenerator(style: style)
            gen.prepare()
            gen.impactOccurred()
        case "exitApp":
            stopGyro()
            UIControl().sendAction(#selector(NSXPCConnection.suspend), to: UIApplication.shared, for: nil)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                exit(0)
            }
        default:
            break
        }
    }

    private func startGyroIfNeeded() {
        guard gyroEnabled, motionManager.isGyroAvailable, !motionManager.isGyroActive else { return }
        lastGyroTs = 0
        gyroLock.lock()
        accYaw = 0
        accPitch = 0
        gyroLock.unlock()

        motionManager.gyroUpdateInterval = 1.0 / 60.0
        motionManager.startGyroUpdates(to: gyroQueue) { [weak self] data, _ in
            guard let self = self, let d = data, self.gyroEnabled else { return }
            if self.lastGyroTs == 0 {
                self.lastGyroTs = d.timestamp
                return
            }
            let dt = d.timestamp - self.lastGyroTs
            self.lastGyroTs = d.timestamp
            if dt <= 0 || dt > 0.08 { return }

            let wx = d.rotationRate.x
            let wy = d.rotationRate.y
            let orient = self.cachedOrientation
            let yawRate: Double
            let pitchRate: Double
            if orient == .landscapeLeft {
                yawRate = -wx
                pitchRate = -wy
            } else {
                yawRate = wx
                pitchRate = wy
            }
            let cleanYaw = abs(yawRate) < 0.012 ? 0 : yawRate
            let cleanPitch = abs(pitchRate) < 0.012 ? 0 : pitchRate
            if cleanYaw != 0 || cleanPitch != 0 {
                self.gyroLock.lock()
                self.accYaw += cleanYaw * dt
                self.accPitch += cleanPitch * dt
                self.gyroLock.unlock()
            }
        }
    }

    private func stopGyro() {
        if motionManager.isGyroActive {
            motionManager.stopGyroUpdates()
        }
    }

    private func startGyroFlushLoop() {
        displayLink?.invalidate()
        let link = CADisplayLink(target: self, selector: #selector(flushGyroToWebView))
        link.add(to: .main, forMode: .common)
        displayLink = link
    }

    @objc private func flushGyroToWebView() {
        if let scene = view.window?.windowScene {
            cachedOrientation = scene.interfaceOrientation
        }
        gyroLock.lock()
        let dy = accYaw
        let dp = accPitch
        accYaw = 0
        accPitch = 0
        gyroLock.unlock()
        if dy != 0 || dp != 0 {
            let js = String(format: "window.__iosPushGyro&&window.__iosPushGyro(%.6f,%.6f);", dy, dp)
            webView?.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    func onAppPause() {
        stopGyro()
    }

    func onAppResume() {
        startGyroIfNeeded()
        webView?.evaluateJavaScript("window.dispatchEvent(new Event('android-resume'));", completionHandler: nil)
    }

    private func jsEscape(_ str: String) -> String {
        return str
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
            .replacingOccurrences(of: "\n", with: "\\n")
            .replacingOccurrences(of: "\r", with: "\\r")
    }

    deinit {
        displayLink?.invalidate()
        stopGyro()
    }
}
