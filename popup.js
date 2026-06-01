const tog = document.getElementById('tog');
const bc = document.getElementById('bc');
const sc = document.getElementById('sc');
const sdot = document.getElementById('sdot');
const stext = document.getElementById('stext');
const rb = document.getElementById('rb');

function setStatus(enabled) {
  if (enabled) {
    sdot.classList.remove('off');
    stext.textContent = 'Active — blocking ads';
  } else {
    sdot.classList.add('off');
    stext.textContent = 'Disabled';
  }
}

chrome.storage.local.get(['enabled','adsBlocked','adsSkipped'], (d) => {
  const en = d.enabled !== false;
  tog.checked = en;
  bc.textContent = d.adsBlocked || 0;
  sc.textContent = d.adsSkipped || 0;
  setStatus(en);
});

tog.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: tog.checked });
  setStatus(tog.checked);
});

rb.addEventListener('click', () => {
  chrome.storage.local.set({ adsBlocked: 0, adsSkipped: 0 });
  bc.textContent = '0';
  sc.textContent = '0';
});
