import AppKit
import WebKit
import Foundation

final class RoxaDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    private let root = Bundle.main.bundleURL.deletingLastPathComponent()
    private lazy var logDir = root.appendingPathComponent(".roxa_logs", isDirectory: true)
    private var window: NSWindow!
    private var webView: WKWebView!
    private var status: NSTextField!
    private var owned: [Process] = []
    private var stopping = false
    private var loadingWeb = false

    private func log(_ message: String) {
        try? FileManager.default.createDirectory(at: logDir, withIntermediateDirectories: true)
        let path = logDir.appendingPathComponent("native.log")
        if !FileManager.default.fileExists(atPath: path.path) {
            FileManager.default.createFile(atPath: path.path, contents: nil)
        }
        guard let file = try? FileHandle(forWritingTo: path) else { return }
        defer { try? file.close() }
        do {
            try file.seekToEnd()
            try file.write(contentsOf: Data("[\(ISO8601DateFormatter().string(from: Date()))] \(message)\n".utf8))
        } catch {}
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        let menu = NSMenu()
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Quit Roxa", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        menu.addItem(appItem)
        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        for (name, action, key) in [("Undo", Selector(("undo:")), "z"), ("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")] {
            editMenu.addItem(withTitle: name, action: action, keyEquivalent: key)
        }
        editItem.submenu = editMenu
        menu.addItem(editItem)
        NSApp.mainMenu = menu
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 880), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Roxa"
        window.minSize = NSSize(width: 720, height: 520)
        window.isReleasedWhenClosed = false
        window.center()
        let placeholder = NSView()
        status = NSTextField(wrappingLabelWithString: "Starting Roxa…")
        status.translatesAutoresizingMaskIntoConstraints = false
        status.alignment = .center
        status.font = .systemFont(ofSize: 17)
        placeholder.addSubview(status)
        NSLayoutConstraint.activate([
            status.centerXAnchor.constraint(equalTo: placeholder.centerXAnchor),
            status.centerYAnchor.constraint(equalTo: placeholder.centerYAnchor),
            status.widthAnchor.constraint(lessThanOrEqualTo: placeholder.widthAnchor, multiplier: 0.8),
            status.widthAnchor.constraint(greaterThanOrEqualToConstant: 400)
        ])
        window.contentView = placeholder
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        log("Native application launched")
        startBackend()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window?.makeKeyAndOrderFront(nil)
        return true
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        for process in owned where process.isRunning { process.terminate() }
        log("Stopped owned services")
    }

    private func fail(_ message: String) {
        guard !stopping else { return }
        log(message)
        status.stringValue = message + "\nSee .roxa_logs for details. Quit and reopen Roxa to retry."
        for process in owned where process.isRunning { process.terminate() }
    }

    private func executable(_ candidates: [String]) -> String? {
        candidates.first { FileManager.default.isExecutableFile(atPath: $0) }
    }
    private func nodePath() -> String? {
        let home = NSHomeDirectory()
        let nvm = home + "/.nvm/versions/node"
        let versions = ((try? FileManager.default.contentsOfDirectory(atPath: nvm)) ?? []).sorted { $0.compare($1, options: .numeric) == .orderedDescending }
        return executable(["/opt/homebrew/bin/node", "/usr/local/bin/node"] + versions.map { nvm + "/" + $0 + "/bin/node" })
    }
    private func launch(_ name: String, executable: String, arguments: [String], directory: URL, variables: [String: String]) -> Bool {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: executable)
        process.arguments = arguments
        process.currentDirectoryURL = directory
        var env = ProcessInfo.processInfo.environment
        let nodeDir = nodePath().map { URL(fileURLWithPath: $0).deletingLastPathComponent().path + ":" } ?? ""
        env["PATH"] = nodeDir + "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:" + (env["PATH"] ?? "")
        for (key, value) in variables { if env[key] == nil { env[key] = value } }
        process.environment = env
        try? FileManager.default.createDirectory(at: logDir, withIntermediateDirectories: true)
        let logFile = logDir.appendingPathComponent(name + "-native.log")
        if !FileManager.default.fileExists(atPath: logFile.path) { FileManager.default.createFile(atPath: logFile.path, contents: nil) }
        guard let output = try? FileHandle(forWritingTo: logFile) else { fail("Cannot write the " + name + " log."); return false }
        do {
            try output.seekToEnd()
            process.standardOutput = output
            process.standardError = output
            process.standardInput = FileHandle.nullDevice
            try process.run()
            owned.append(process)
            try? output.close()
            log("Started " + name + " service")
            return true
        } catch {
            try? output.close()
            fail("Could not start " + name + ": " + error.localizedDescription)
            return false
        }
    }

    // Probe asynchronously so the native window remains responsive during startup.
    private func probe(_ url: String, marker: String, completion: @escaping (Bool) -> Void) {
        var request = URLRequest(url: URL(string: url)!)
        request.timeoutInterval = 2
        URLSession.shared.dataTask(with: request) { data, response, _ in
            let ok = (response as? HTTPURLResponse)?.statusCode == 200 && data.flatMap { String(data: $0, encoding: .utf8) }?.localizedCaseInsensitiveContains(marker) == true
            DispatchQueue.main.async { completion(ok) }
        }.resume()
    }
    private func waitFor(_ url: String, marker: String, deadline: Date, service: String, completion: @escaping () -> Void) {
        guard !stopping else { return }
        probe(url, marker: marker) { [weak self] ok in
            guard let self = self, !self.stopping else { return }
            if ok { self.log(service + " ready"); completion(); return }
            if Date() >= deadline || self.owned.contains(where: { !$0.isRunning }) {
                self.fail(service + " failed to start. Check the service log.")
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                self.waitFor(url, marker: marker, deadline: deadline, service: service, completion: completion)
            }
        }
    }
    private func startBackend() {
        let health = "http://127.0.0.1:8000/health"
        probe(health, marker: "roxa") { [weak self] ready in
            guard let self = self else { return }
            if ready { self.log("Using existing Roxa backend"); self.startFrontend(); return }
            let python = [self.root.appendingPathComponent(".venv/bin/python").path, self.root.appendingPathComponent("backend/.venv/bin/python").path, "/opt/homebrew/bin/python3", "/usr/local/bin/python3"]
            guard let py = self.executable(python) else { self.fail("Python was not found. Install the backend environment in .venv."); return }
            guard self.launch("backend", executable: py, arguments: ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"], directory: self.root.appendingPathComponent("backend"), variables: ["DATABASE_URL": "sqlite+aiosqlite:///./roxa_local.db", "QDRANT_URL": ":memory:", "USE_FAKE_EMBEDDINGS": "true", "LLM_PROVIDER": "mlx"]) else { return }
            self.waitFor(health, marker: "roxa", deadline: Date().addingTimeInterval(120), service: "Backend") { self.startFrontend() }
        }
    }
    private func startFrontend() {
        let url = "http://127.0.0.1:3000"
        status.stringValue = "Starting Roxa interface…"
        probe(url, marker: "roxa") { [weak self] ready in
            guard let self = self else { return }
            if ready { self.log("Using existing Roxa frontend"); self.showWeb(); return }
            guard let node = self.nodePath() else { self.fail("Node.js was not found. Install Node.js to start Roxa."); return }
            let frontend = self.root.appendingPathComponent("frontend")
            let standalone = frontend.appendingPathComponent(".next/standalone")
            let server = standalone.appendingPathComponent("server.js")
            let fm = FileManager.default
            var args: [String]
            var dir: URL
            if fm.fileExists(atPath: server.path) {
                // Next standalone output omits static assets unless copied after the build.
                do {
                    let assets = [(frontend.appendingPathComponent(".next/static"), standalone.appendingPathComponent(".next/static")), (frontend.appendingPathComponent("public"), standalone.appendingPathComponent("public"))]
                    for (source, target) in assets where fm.fileExists(atPath: source.path) && !fm.fileExists(atPath: target.path) {
                        try fm.copyItem(at: source, to: target)
                    }
                } catch { self.fail("Could not prepare interface assets: " + error.localizedDescription); return }
                args = [server.path]
                dir = standalone
            } else {
                let next = frontend.appendingPathComponent("node_modules/next/dist/bin/next")
                guard fm.fileExists(atPath: next.path) else { self.fail("Interface dependencies are missing. Install frontend dependencies first."); return }
                let hasBuild = fm.fileExists(atPath: frontend.appendingPathComponent(".next/BUILD_ID").path)
                args = [next.path, hasBuild ? "start" : "dev", "-H", "127.0.0.1", "-p", "3000"]
                dir = frontend
            }
            guard self.launch("frontend", executable: node, arguments: args, directory: dir, variables: ["PORT": "3000", "HOSTNAME": "127.0.0.1"]) else { return }
            self.waitFor(url, marker: "roxa", deadline: Date().addingTimeInterval(120), service: "Frontend") { self.showWeb() }
        }
    }
    private func showWeb() {
        guard !loadingWeb else { return }
        loadingWeb = true
        let config = WKWebViewConfiguration()
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        window.contentView = webView
        webView.load(URLRequest(url: URL(string: "http://127.0.0.1:3000")!))
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        log("Web view navigation completed")
        webView.evaluateJavaScript("document.title || 'Untitled'") { [weak self] result, _ in
            if let title = result as? String { self?.log("Window title: " + String(title.prefix(120))) }
        }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        log("Web navigation failed: " + error.localizedDescription)
        let alert = NSAlert()
        alert.messageText = "Roxa could not load its interface"
        alert.informativeText = error.localizedDescription
        alert.runModal()
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url, url.scheme == "http", url.host == "127.0.0.1", url.port == 3000 {
            decisionHandler(.allow)
        } else if navigationAction.targetFrame?.isMainFrame == false {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }
}

let app = NSApplication.shared
let delegate = RoxaDelegate()
app.delegate = delegate
app.run()
