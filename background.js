chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ enabled: true, adsBlocked: 0, adsSkipped: 0 });
});
