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

  // Apply immediately to active tab
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        func: (s) => {
          const v = document.querySelector('video');
          if (v) v.playbackRate = s;
        },
        args: [speed]
      }).catch(() => {});
    }
  });
});

rb.addEventListener('click', () => {
  chrome.storage.local.set({ adsBlocked: 0, adsSkipped: 0, sponsorSkipped: 0, watchTime: 0 });
  bc.textContent = '0';
  sc.textContent = '0';
  spc.textContent = '0';
  watchDisplay.textContent = '0m';
});

// Live refresh watch time
setInterval(() => {
  chrome.storage.local.get(['watchTime'], (d) => {
    watchDisplay.textContent = formatTime(d.watchTime || 0);
  });
}, 2000);
