import AppKit
import ApplicationServices

enum SocialSite {
    private static let hosts: [(suffix: String, site: String)] = [
        ("x.com", "x.com"),
        ("twitter.com", "x.com"),
        ("reddit.com", "reddit.com"),
        ("n1info.com", "n1info.com"),
        ("bsky.app", "bsky.app"),
    ]

    static func site(forHost host: String) -> String? {
        let host = host.lowercased()
        return hosts.first { host == $0.suffix || host.hasSuffix("." + $0.suffix) }?.site
    }

    static func site(forTitle title: String) -> String? {
        if title.range(of: #"(^|\s)/ X$|\son X: "#, options: .regularExpression) != nil { return "x.com" }
        if title.range(of: #"^Reddit - |(^|[\s:])r/[A-Za-z0-9_]+"#, options: .regularExpression) != nil { return "reddit.com" }
        if title.range(of: #"(^|\s[-|–—]\s)N1( Info)?($|\s[-|–—]\s)"#, options: .regularExpression) != nil { return "n1info.com" }
        if title.range(of: #"(^|\s[-|–—]\s)Bluesky$|\son Bluesky(:\s|$)"#, options: .regularExpression) != nil { return "bsky.app" }
        return nil
    }
}

@MainActor
enum BrowserProbe {
    private static let browsers: Set<String> = [
        "com.google.Chrome",
        "com.google.Chrome.beta",
        "com.google.Chrome.canary",
        "com.apple.Safari",
        "com.apple.SafariTechnologyPreview",
        "org.mozilla.firefox",
        "org.mozilla.firefoxdeveloperedition",
        "org.mozilla.nightly",
        "company.thebrowser.Browser",
        "com.brave.Browser",
        "com.microsoft.edgemac",
    ]

    private static let tabURLScripts: [String: String] = [
        "com.google.Chrome": "URL of active tab of front window",
        "com.google.Chrome.beta": "URL of active tab of front window",
        "com.google.Chrome.canary": "URL of active tab of front window",
        "com.brave.Browser": "URL of active tab of front window",
        "com.microsoft.edgemac": "URL of active tab of front window",
        "company.thebrowser.Browser": "URL of active tab of front window",
        "com.apple.Safari": "URL of current tab of front window",
        "com.apple.SafariTechnologyPreview": "URL of current tab of front window",
    ]

    private static var compiledScripts: [String: NSAppleScript] = [:]

    static var hasAccess: Bool { AXIsProcessTrusted() }

    static func requestAccess() {
        let options = ["AXTrustedCheckOptionPrompt": true] as CFDictionary
        _ = AXIsProcessTrustedWithOptions(options)
    }

    struct Probe: Equatable {
        let site: String?
        let reason: String
    }

    static func currentSite() -> Probe {
        guard let app = NSWorkspace.shared.frontmostApplication,
              let bundle = app.bundleIdentifier else { return Probe(site: nil, reason: "no front app") }
        guard browsers.contains(bundle) else { return Probe(site: nil, reason: "front app \(bundle)") }

        var scriptError = ""
        if tabURLScripts[bundle] != nil {
            switch frontTabURL(bundle) {
            case .success(let url):
                let site = url.host.flatMap(SocialSite.site(forHost:))
                return Probe(site: site, reason: "\(bundle): tab url \(site ?? "other site")")
            case .failure(let error):
                scriptError = "apple events error \(error.code), "
            }
        }

        let appElement = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(appElement, 0.5)

        guard let window = element(appElement, kAXFocusedWindowAttribute) else {
            return Probe(site: nil, reason: "\(bundle): \(scriptError)no focused window")
        }
        let search = webAreaURL(in: window)
        if let url = search.url {
            let site = url.host.flatMap(SocialSite.site(forHost:))
            return Probe(site: site, reason: "\(bundle): \(scriptError)page url \(site ?? "other site")")
        }
        let title = string(window, kAXTitleAttribute) ?? ""
        let site = SocialSite.site(forTitle: title)
        return Probe(site: site, reason: "\(bundle): \(scriptError)no url (\(search.visited) nodes), title \(site == nil ? "no match" : "match")")
    }

    struct ScriptError: Error {
        let code: Int
    }

    private static func frontTabURL(_ bundle: String) -> Result<URL, ScriptError> {
        if compiledScripts[bundle] == nil, let property = tabURLScripts[bundle] {
            let source = """
            tell application id "\(bundle)"
                if (count of windows) is 0 then return ""
                return \(property)
            end tell
            """
            compiledScripts[bundle] = NSAppleScript(source: source)
        }
        guard let script = compiledScripts[bundle] else { return .failure(ScriptError(code: 0)) }
        var error: NSDictionary?
        let result = script.executeAndReturnError(&error)
        if let error {
            return .failure(ScriptError(code: (error[NSAppleScript.errorNumber] as? Int) ?? 0))
        }
        guard let text = result.stringValue, let url = URL(string: text), url.scheme?.hasPrefix("http") == true else {
            return .failure(ScriptError(code: -1))
        }
        return .success(url)
    }

    private static func webAreaURL(in window: AXUIElement) -> (url: URL?, visited: Int) {
        var queue = [window]
        var visited = 0
        while !queue.isEmpty, visited < 800 {
            let current = queue.removeFirst()
            visited += 1
            if string(current, kAXRoleAttribute) == "AXWebArea" {
                if let url = url(current, "AXURL"), url.scheme?.hasPrefix("http") == true { return (url, visited) }
                continue
            }
            queue.append(contentsOf: children(current))
        }
        return (nil, visited)
    }

    private static func copy(_ element: AXUIElement, _ attribute: String) -> CFTypeRef? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success else { return nil }
        return value
    }

    private static func element(_ element: AXUIElement, _ attribute: String) -> AXUIElement? {
        guard let value = copy(element, attribute), CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
        return unsafeDowncast(value, to: AXUIElement.self)
    }

    private static func string(_ element: AXUIElement, _ attribute: String) -> String? {
        copy(element, attribute) as? String
    }

    private static func url(_ element: AXUIElement, _ attribute: String) -> URL? {
        guard let value = copy(element, attribute) else { return nil }
        if CFGetTypeID(value) == CFURLGetTypeID() { return unsafeDowncast(value, to: CFURL.self) as URL }
        return (value as? String).flatMap(URL.init(string:))
    }

    private static func children(_ element: AXUIElement) -> [AXUIElement] {
        guard let value = copy(element, kAXChildrenAttribute), let array = value as? [AnyObject] else { return [] }
        return array.compactMap { item in
            CFGetTypeID(item) == AXUIElementGetTypeID() ? unsafeDowncast(item, to: AXUIElement.self) : nil
        }
    }
}
