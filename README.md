# 🚫 YouTube Ad Blocker

A lightweight **Chrome extension** designed to reduce and skip advertisements on YouTube for a cleaner and less interrupted viewing experience.

This project uses **Chrome Manifest V3**, content scripts, declarative network request rules, and page-level request interception to detect and handle different types of YouTube advertisements.

> ⚠️ **This project is still under development.** Some features may change, and occasional errors or compatibility issues may occur as YouTube continues to update its platform.

---

## ✨ Features

### 🚫 YouTube Ad Blocking

Attempts to block or handle different types of YouTube advertisements, including:

* Video advertisements
* Ad overlays
* Banner advertisements
* Sponsored/promoted elements
* Skip-ad interruptions
* Selected advertising-related network requests

### ⏩ Automatic Ad Handling

When an advertisement is detected, the extension attempts to:

1. Detect the advertisement
2. Mute the advertisement
3. Hide ad overlays
4. Click available skip buttons
5. Handle the advertisement playback
6. Restore normal video playback

### 🎯 Sponsor Blocking

The extension can detect common sponsor-related elements and keywords such as:

* Sponsored
* Advertisement
* Promotion
* Promoted
* Paid partnership
* Affiliate
* Merch
* Promo code
* Coupon

### 🔇 Ad Muting

Detected advertisements can automatically be muted while they are being handled.

### ⏩ Playback Speed

The extension provides playback-speed controls that can be applied to the active YouTube video.

### 🧹 End Screen Controls

Users can optionally hide certain YouTube end-screen elements.

### 📊 Usage Statistics

The popup keeps track of usage statistics such as:

* Ads blocked
* Ads skipped
* Sponsored segments skipped
* Watch time

Statistics can also be reset from the extension popup.

---

# 🖥️ Extension Popup

The extension includes a simple popup interface for controlling its features.

Users can manage:

* Master enable/disable
* Ad muting
* Sponsor blocking
* End-card hiding
* Playback speed
* Usage statistics
* Statistics reset

---

# 🛠️ Tech Stack

| Technology                  | Purpose                              |
| --------------------------- | ------------------------------------ |
| **JavaScript**              | Extension logic and DOM manipulation |
| **HTML**                    | Popup structure                      |
| **CSS**                     | Popup styling                        |
| **Chrome Extensions API**   | Browser integration                  |
| **Manifest V3**             | Extension configuration              |
| **Declarative Net Request** | Network-level request blocking       |
| **Chrome Storage API**      | Settings and statistics              |
| **Content Scripts**         | YouTube page interaction             |

---

# 📁 Project Structure

```text
YouTube-Adds-Blocker/
│
├── _metadata/
│   └── generated_indexed_rulesets/
│       └── _ruleset1
│
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
│
├── background.js
├── content.js
├── injected.js
├── manifest.json
├── popup.html
├── popup.js
└── rules.json
```

### Important Files

**`manifest.json`**
Contains the Chrome extension configuration, permissions, host access, popup settings, content scripts, and network rules.

**`content.js`**
Handles YouTube-side detection and interaction with advertisements, skip buttons, overlays, playback speed, and other page elements.

**`injected.js`**
Handles selected page-level `fetch` and `XMLHttpRequest` requests associated with advertising and tracking.

**`background.js`**
Handles extension background functionality, settings initialization, and usage statistics.

**`popup.html`**
Contains the extension's popup interface.

**`popup.js`**
Controls popup settings, toggles, statistics, and playback-speed controls.

**`rules.json`**
Contains Declarative Net Request rules used to block selected advertising-related requests.

---

# 🚀 Installation

### 1. Clone the repository

```bash
git clone <YOUR-REPOSITORY-URL>
```

Or download the repository as a ZIP file and extract it.

### 2. Open Chrome Extensions

Open:

```text
chrome://extensions/
```

### 3. Enable Developer Mode

Turn on **Developer mode** in the upper-right corner.

### 4. Load the Extension

Click:

```text
Load unpacked
```

Select the project's root folder containing:

```text
manifest.json
```

### 5. Open YouTube

Go to YouTube and test the extension.

---

# ⚙️ How It Works

The extension uses multiple approaches to handle advertisements.

```text
                    YouTube
                       │
                       ▼
                ┌──────────────┐
                │ Ad Detection │
                └──────┬───────┘
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
      Network         DOM         Player
      Blocking     Detection    Detection
          │            │            │
          └────────────┼────────────┘
                       ▼
                 Ad Handling
                       │
              ┌────────┼────────┐
              ▼        ▼        ▼
            Block     Hide     Skip
            Request   Overlay   Ad
                       │
                       ▼
                Normal Playback
```

### Network Blocking

`rules.json` uses Chrome's **Declarative Net Request API** to block selected advertising-related requests.

### DOM Detection

`content.js` monitors YouTube's page structure and detects known advertising elements.

### Player Handling

When an advertisement is detected in the video player, the extension attempts to handle it through available controls and playback manipulation.

### Request Interception

`injected.js` intercepts selected `fetch` and `XMLHttpRequest` requests related to advertising and tracking.

---

# 🔐 Permissions

The extension uses permissions required for its functionality, including:

* `declarativeNetRequest`
* `declarativeNetRequestWithHostAccess`
* `scripting`
* `tabs`
* `storage`

Host permissions are also required for YouTube and selected advertising-related domains.

These permissions allow the extension to interact with relevant YouTube pages, block selected network requests, and save settings/statistics.

---

# ⚠️ Limitations

This project is **still under development**.

YouTube frequently changes its:

* Website structure
* Player behavior
* Advertisement delivery
* DOM elements
* CSS classes
* Network requests

Because of these changes, some features may occasionally stop working.

The extension **does not guarantee that every advertisement will be blocked**.

You may encounter:

* Ads that are not detected
* Skip buttons that are not recognized
* Features that stop working after YouTube updates
* Unexpected behavior
* Compatibility issues

Updates and improvements will be made as development continues.

---

# 🐛 Found an Error?

If you encounter an error, bug, or feature that is not working properly, **please message/contact me and report the issue**.

When reporting an error, please include:

* What happened
* What you expected to happen
* What actually happened
* Your browser version
* A screenshot if possible
* Steps to reproduce the issue

This will help me investigate and improve the extension.

> 💬 **Found a bug? Please let me know. This project is still developing, and your feedback can help improve it.**

---

# 🚧 Development Status

**Status: 🟡 Still Under Development**

This project is a continuously improving experimental Chrome extension.

Current development focuses on:

* Improving advertisement detection
* Improving compatibility with YouTube updates
* Fixing bugs
* Improving extension performance
* Improving the popup interface
* Adding and improving features
* Making the extension more reliable

Features may be modified, replaced, or removed as development continues.

---

# 🎓 What I Learned

Building this project helped me practice:

* Chrome Extension development
* Manifest V3
* JavaScript
* DOM manipulation
* Content scripts
* Service workers
* Declarative network request rules
* Chrome Storage API
* Browser APIs
* Event handling
* Network request interception
* Debugging dynamic websites
* Building browser-extension interfaces

---

# 📌 Project Purpose

This project was created as a practical learning project to explore **Chrome extension development, JavaScript, DOM manipulation, browser APIs, and network request handling**.

The goal is not only to build an ad-blocking extension but also to continuously learn how browser extensions interact with modern websites.

---

# 📄 License

Add your preferred open-source license here.

For example:

```text
MIT License
```

---

## ❤️ Final Note

This project is **still developing**.

If you use the extension and encounter an error, unexpected behavior, or something that could be improved, **please message/contact me and report it**.

Your feedback helps me find bugs, improve the extension, and continue developing the project.

**Built to learn. Built to experiment. Built to improve.**
