# Audit and changes (v3.2.0)

| File / function | Problem and why it matters | Fix | Side effect |
|---|---|---|---|
| background.js, onInstalled | Every install/update reset settings and statistics | Add only missing keys | None expected |
| content.js, tryClickSkip | `[id*="skip"]`, `[class*="skip-ad"]` matched non-ad elements, then forced unmute and full volume | Known skip buttons, inside the player only | A new YouTube button class would need adding |
| content.js, isAdPlaying | Leftover ad elements could seek a normal video to its end | Player ad classes only | Overlay-only ads are hidden, not sought |
| content.js, killAd | Forced volume 1 and unmute; ignored muteAds | Save and restore mute and speed; volume untouched | None expected |
| content.js, sponsor check | Jumped 30s repeatedly; "merch" matched "merchant" | Once per chapter, word matching | "merch", "coupon", "affiliate", "promotion" no longer match |
| Master toggle | Network rules, page interception and overlay hiding stayed on | All follow the toggle | Page interception may run briefly at load before settings arrive |
| content.js, loops | 250ms loop, several observers, storage write each second | Debounced scan, timer only during ads, 10s saves | Up to 10s watch time lost on tab close |
| content.js, applySpeed | Overrode your YouTube speed choice every 250ms | Apply on new video or setting change | None expected |
| Statistics | Counted before success; tabs overwrote each other | Count after the ad ends; writes go through background | Ads played back to back count once. Old totals are kept as they were |
| popup.js, manifest.json | Unneeded polling, script injection, `tabs` and `scripting` permissions | Removed | None expected |

## v3.3.0
- Added a website whitelist (popup, network rules, content script).
- Fixed: clicking the already selected speed now re-applies it.
