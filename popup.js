const masterToggle = document.getElementById('masterToggle');
const togMute = document.getElementById('togMute');
const togSponsor = document.getElementById('togSponsor');
const togEndcard = document.getElementById('togEndcard');
const bc = document.getElementById('bc');
const sc = document.getElementById('sc');
const spc = document.getElementById('spc');
const sdot = document.getElementById('sdot');
const statusText = document.getElementById('statusText');
const statusPill = document.getElementById('statusPill');
const rb = document.getElementById('rb');
const watchDisplay = document.getElementById('watchDisplay');
const speedGrid = document.getElementById('speedGrid');

function formatTime(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function setStatus(enabled) {
  statusPill.className = 'status-pill' + (enabled ? ' active' : '');
  sdot.style.background = enabled ? '' : 'var(--muted2)';
  sdot.style.boxShadow = enabled ? '' : 'none';
  statusText.textContent = enabled ? 'on' : 'off';
}

function setActiveSpeed(speed) {
  document.querySelectorAll('.speed-btn').forEach(btn => {
    btn.classList.toggle('active', parseFloat(btn.dataset.speed) === speed);
  });
}

// Load all settings
chrome.storage.local.get(null, (d) => {
  const en = d.enabled !== false;
  masterToggle.checked = en;
  togMute.checked = d.muteAds !== false;
  togSponsor.checked = d.sponsorBlock !== false;
  togEndcard.checked = d.hideEndcards === true;
  bc.textContent = d.adsBlocked || 0;
  sc.textContent = d.adsSkipped || 0;
  spc.textContent = d.sponsorSkipped || 0;
  watchDisplay.textContent = formatTime(d.watchTime || 0);
  setStatus(en);
  setActiveSpeed(d.defaultSpeed || 1);
});

// Listeners
masterToggle.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: masterToggle.checked });
  setStatus(masterToggle.checked);
});

togMute.addEventListener('change', () => {
  chrome.storage.local.set({ muteAds: togMute.checked });
});

togSponsor.addEventListener('change', () => {
  chrome.storage.local.set({ sponsorBlock: togSponsor.checked });
});

togEndcard.addEventListener('change', () => {
  chrome.storage.local.set({ hideEndcards: togEndcard.checked });
});

speedGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.speed-btn');
  if (!btn) return;
  const speed = parseFloat(btn.dataset.speed);
  chrome.storage.local.set({ defaultSpeed: speed });
  setActiveSpeed(speed);
  // Also works when the selected speed is clicked again
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab) chrome.tabs.sendMessage(tab.id, { type: 'applySpeed', speed }).catch(() => {});
  });
});

rb.addEventListener('click', () => {
  chrome.storage.local.set({ adsBlocked: 0, adsSkipped: 0, sponsorSkipped: 0, watchTime: 0, adsDetected: 0, failedAds: 0, daily: {} });
  bc.textContent = '0';
  sc.textContent = '0';
  spc.textContent = '0';
  watchDisplay.textContent = '0m';
});

// Detection summary, updated only when storage changes
const summary = document.body.appendChild(document.createElement('p'));
summary.style.cssText = 'margin:8px 12px;font-size:11px;opacity:.7;text-align:center';

function renderStats() {
  chrome.storage.local.get(['adsBlocked', 'adsSkipped', 'sponsorSkipped', 'watchTime', 'adsDetected', 'failedAds', 'daily'], (d) => {
    bc.textContent = d.adsBlocked || 0;
    sc.textContent = d.adsSkipped || 0;
    spc.textContent = d.sponsorSkipped || 0;
    watchDisplay.textContent = formatTime(d.watchTime || 0);
    const since = new Date(Date.now() - 6 * 864e5).toLocaleDateString('en-CA');
    const today = new Date().toLocaleDateString('en-CA');
    const week = Object.entries(d.daily || {}).filter(([day]) => day >= since)
      .reduce((n, [, v]) => n + (v.adsSkipped || 0), 0);
    summary.textContent = `Video ads: ${d.adsDetected || 0} detected, ${d.failedAds || 0} failed · skipped today ${d.daily?.[today]?.adsSkipped || 0}, 7 days ${week}`;
  });
}
chrome.storage.onChanged.addListener(renderStats);
renderStats();

// Website whitelist
const box = document.body.appendChild(document.createElement('div'));
box.style.cssText = 'margin:8px 12px 12px;font-size:12px';
box.innerHTML = `<div style="margin-bottom:4px">Excluded websites</div>
  <div style="display:flex;gap:4px"><input id="wlInput" placeholder="example.com" aria-label="Website to exclude" style="flex:1;min-width:0"><button id="wlAdd">Add</button></div>
  <div id="wlError" role="alert"></div><ul id="wlList" style="list-style:none;padding:0;margin:6px 0 0"></ul>`;
const wlInput = box.querySelector('#wlInput');
const wlError = box.querySelector('#wlError');

function toDomain(text) {
  try {
    const host = new URL(text.includes('://') ? text : 'https://' + text).hostname.replace(/^www\./, '');
    return /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(host) ? host : null;
  } catch (e) { return null; }
}

function withList(change) {
  chrome.storage.local.get({ whitelist: [] }, ({ whitelist }) => {
    const next = change(whitelist);
    chrome.storage.local.set({ whitelist: next }, () => renderList(next));
  });
}

function renderList(list) {
  box.querySelector('#wlList').replaceChildren(...list.map((domain) => {
    const li = document.createElement('li');
    li.style.cssText = 'display:flex;justify-content:space-between;margin-top:4px';
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => withList(l => l.filter(d => d !== domain)));
    li.append(domain, remove);
    return li;
  }));
}

function addSite() {
  const domain = toDomain(wlInput.value.trim().toLowerCase());
  wlError.textContent = domain ? '' : 'Enter a valid domain, like example.com';
  if (!domain) return;
  wlInput.value = '';
  withList(l => [...new Set([...l, domain])]);
}

box.querySelector('#wlAdd').addEventListener('click', addSite);
wlInput.addEventListener('keydown', e => { if (e.key === 'Enter') addSite(); });
chrome.storage.local.get({ whitelist: [] }, d => renderList(d.whitelist));
