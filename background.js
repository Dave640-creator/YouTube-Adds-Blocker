const DEFAULTS = {
  enabled: true, adsBlocked: 0, adsSkipped: 0, adsDetected: 0, failedAds: 0,
  sponsorSkipped: 0, watchTime: 0, defaultSpeed: 1, sponsorBlock: true,
  muteAds: true, hideEndcards: false, daily: {}, whitelist: []
};

// Adds only missing keys, so updates never reset settings or statistics
chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(null);
  const missing = Object.fromEntries(Object.entries(DEFAULTS).filter(([k]) => !(k in stored)));
  await chrome.storage.local.set(missing);
  await syncState();
});
chrome.runtime.onStartup.addListener(syncState);

async function syncState() {
  const d = await chrome.storage.local.get(['enabled', 'adsBlocked', 'adsSkipped', 'whitelist']);
  // Rule id 1000 lets whitelisted sites (and their frames) bypass the block rules
  const sites = Array.isArray(d.whitelist) ? d.whitelist : [];
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1000],
    addRules: sites.length ? [{ id: 1000, priority: 10, action: { type: 'allowAllRequests' },
      condition: { requestDomains: sites, resourceTypes: ['main_frame', 'sub_frame'] } }] : []
  });
  const on = d.enabled !== false;
  await chrome.declarativeNetRequest.updateEnabledRulesets(
    on ? { enableRulesetIds: ['ruleset_1'] } : { disableRulesetIds: ['ruleset_1'] });
  const total = (Number(d.adsBlocked) || 0) + (Number(d.adsSkipped) || 0);
  await chrome.action.setBadgeText({ text: total ? (total > 99 ? '99+' : String(total)) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#1db954' });
}

chrome.storage.onChanged.addListener(changes => {
  if (changes.enabled || changes.whitelist || changes.adsBlocked || changes.adsSkipped) syncState().catch(console.error);
});

// All counters are written here, one at a time, so tabs cannot overwrite each other
let queue = Promise.resolve();
chrome.runtime.onMessage.addListener(msg => {
  if (msg?.type !== 'bump' || typeof DEFAULTS[msg.key] !== 'number') return;
  queue = queue.then(async () => {
    const d = await chrome.storage.local.get([msg.key, 'daily']);
    const by = Number(msg.by) || 1;
    const update = { [msg.key]: (Number(d[msg.key]) || 0) + by };
    if (msg.key !== 'watchTime') {
      const day = new Date().toLocaleDateString('en-CA');
      const daily = d.daily && typeof d.daily === 'object' ? d.daily : {};
      daily[day] = { ...daily[day], [msg.key]: (daily[day]?.[msg.key] || 0) + by };
      update.daily = Object.fromEntries(Object.entries(daily).sort().slice(-7));
    }
    await chrome.storage.local.set(update);
  }).catch(console.error);
});
