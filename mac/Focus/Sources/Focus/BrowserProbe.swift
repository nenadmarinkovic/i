import AppKit
import ApplicationServices

enum SocialSite {
    private static let hosts: [(suffix: String, site: String)] = [
        ("x.com", "x.com"),
        ("twitter.com", "x.com"),
        ("reddit.com", "reddit.com"),
    ]

    static func site(forHost host: String) -> String? {
        let host = host.lowercased()
        return hosts.first { host == $0.suffix || host.hasSuffix("." + $0.suffix) }?.site
    }

    static func site(forTitle title: String) -> String? {
        if title.range(of: #"(^|\s)/ X$|\son X: "#, options: .regularExpression) != nil { return "x.com" }
        if title.range(of: #"^Reddit - |(^|[\s:])r/[A-Za-z0-9_]+"#, options: .regularExpression) != nil { return "reddit.com" }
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

    private static var enabledPIDs: Set<pid_t> = []

    static var hasAccess: Bool { AXIsProcessTrusted() }

    static func requestAccess() {
        let options = ["AXTrustedCheckOptionPrompt": true] as CFDictionary
        _ = AXIsProcessTrustedWithOptions(options)
    }

    static func currentSite() -> String? {
        guard let app = NSWorkspace.shared.frontmostApplication,
              let bundle = app.bundleIdentifier,
              browsers.contains(bundle) else { return nil }

        let appElement = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(appElement, 0.5)
        if !enabledPIDs.contains(app.processIdentifier) {
            AXUIElementSetAttributeValue(appElement, "AXManualAccessibility" as CFString, kCFBooleanTrue)
            enabledPIDs.insert(app.processIdentifier)
        }

        guard let window = element(appElement, kAXFocusedWindowAttribute) else { return nil }
        if let url = webAreaURL(in: window) {
            return url.host.flatMap(SocialSite.site(forHost:))
        }
        return string(window, kAXTitleAttribute).flatMap(SocialSite.site(forTitle:))
    }

    private static func webAreaURL(in window: AXUIElement) -> URL? {
        var queue = [window]
        var visited = 0
        while !queue.isEmpty, visited < 800 {
            let current = queue.removeFirst()
            visited += 1
            if string(current, kAXRoleAttribute) == "AXWebArea" {
                if let url = url(current, "AXURL"), url.scheme?.hasPrefix("http") == true { return url }
                continue
            }
            queue.append(contentsOf: children(current))
        }
        return nil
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
