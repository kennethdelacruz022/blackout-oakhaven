# Blackout: Oakhaven v2.8.0 — iOS Installation Guide

Because Apple iOS `.ipa` binaries (`arm64` Mach-O) can only be compiled with macOS Xcode, this bundle includes the complete **Native Swift/WKWebView iOS App** (with native 60Hz CoreMotion Gyroscope, permanent `UserDefaults` settings, haptics, full offline assets, Direct WebRTC P2P low-ping multiplayer, multi-touch HUD, and Jump) plus **PWA Home Screen** support.

## Option 1: Install Directly on iPhone/iPad with a Mac (Xcode)
1. Unzip `BlackoutOakhaven-iOS.zip`.
2. Open `ios/BlackoutOakhaven.xcodeproj` in **Xcode 15+**.
3. Select the **BlackoutOakhaven** target → **Signing & Capabilities** → choose your Apple ID (free Personal Team works!).
4. Plug in your iPhone/iPad and click **Run (▶)**.

## Option 2: Build an `.ipa` for AltStore / Sideloadly / TrollStore
- **On macOS**: Run `bash ios/build-ios-ipa.sh` → outputs `dist/BlackoutOakhaven.ipa`. Install on your iPhone/iPad with **Sideloadly** (Windows/Mac) or **AltStore**.
- **Without a Mac (Free GitHub Actions)**: Push this repo to GitHub → open **Actions → Build iOS IPA → Run workflow** → download `BlackoutOakhaven.ipa` → install on iPhone/iPad via **Sideloadly** (Windows) or **AltStore**.

## Option 3: Instant iPhone Fullscreen Web App (No Xcode Needed)
Host the `game/` folder on any HTTPS URL (GitHub Pages, Netlify, Cloudflare Pages, etc.), open it in **Safari on iPhone/iPad**, tap **Share → Add to Home Screen** — launches fullscreen in landscape with offline caching (`sw.js`) and iOS Gyroscope permission support.
