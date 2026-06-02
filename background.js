chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    enabled: true,
    adsBlocked: 0,
    adsSkipped: 0,
    sponsorSkipped: 0,
    watchTime: 0,
    autoSpeed: false,
    defaultSpeed: 1,
    sponsorBlock: true,
    muteAds: true,
    hideEndcards: false,
    darkMode: false,
    sessionStart: Date.now()
  });
});

// Update badge with blocked count
chrome.storage.onChanged.addListener((changes) => {
  if (changes.adsBlocked || changes.adsSkipped) {
    chrome.storage.local.get(['adsBlocked', 'adsSkipped'], (d) => {
      const total = (d.adsBlocked || 0) + (d.adsSkipped || 0);
      if (total > 0) {
        chrome.action.setBadgeText({ text: total > 99 ? '99+' : String(total) });
        chrome.action.setBadgeBackgroundColor({ color: '#1db954' });
      }
    });
  }
});
