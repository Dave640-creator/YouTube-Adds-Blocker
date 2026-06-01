(() => {
  'use strict';

  // Inject into page context to intercept fetch/XHR ad requests
  const script = document.createElement('script');
  script.textContent = `
    (function() {
      const _fetch = window.fetch;
      window.fetch = function(...args) {
        const url = args[0]?.url || args[0] || '';
        if (typeof url === 'string' && (
          url.includes('/api/stats/ads') ||
          url.includes('/pagead/') ||
          url.includes('doubleclick') ||
          url.includes('googlesyndication') ||
          url.includes('/ptracking') ||
          url.includes('get_midroll_info')
        )) {
          return Promise.resolve(new Response('{}', { status: 200 }));
        }
        return _fetch.apply(this, args);
      };

      const _open = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        if (typeof url === 'string' && (
          url.includes('/api/stats/ads') ||
          url.includes('doubleclick') ||
          url.includes('googlesyndication') ||
          url.includes('/ptracking')
        )) {
          url = 'about:blank';
        }
        return _open.call(this, method, url, ...rest);
      };
    })();
  `;
  (document.head || document.documentElement).appendChild(script);
  script.remove();

  let adsBlocked = 0;
  let adsSkipped = 0;
  let enabled = true;

  chrome.storage.local.get(['enabled', 'adsBlocked', 'adsSkipped'], (d) => {
    enabled = d.enabled !== false;
    adsBlocked = d.adsBlocked || 0;
    adsSkipped = d.adsSkipped || 0;
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled) enabled = changes.enabled.newValue;
  });

  // SAFE page-level ad selectors — these don't touch the video player
  const PAGE_AD_SELECTORS = [
    '#masthead-ad',
    'ytd-banner-promo-renderer',
    'ytd-statement-banner-renderer',
    'ytd-ad-slot-renderer',
    'ytd-in-feed-ad-layout-renderer',
    'ytd-promoted-sparkles-web-renderer',
    'ytd-promoted-video-renderer',
    'ytd-display-ad-renderer',
    'ytd-action-companion-ad-renderer',
    'ytd-promoted-sparkles-text-search-renderer',
    'ytd-search-pyv-renderer',
    'ytd-merch-shelf-renderer',
    '#feed-pyv-root',
    '.sparkles-light-cta',
  ];

  // Ad overlay selectors INSIDE the player (safe to hide, not the player itself)
  const PLAYER_AD_OVERLAY_SELECTORS = [
    '.ytp-ad-overlay-container',
    '.ytp-ad-text-overlay',
    '.ytp-ad-image-overlay',
    '.ytp-ad-player-overlay-instream-info',
    '.ytp-ad-visit-advertiser-button',
    '.ytp-ce-covering-overlay',
    '#player-ads',
  ];

  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
    '[class*="skip-ad"]',
    '[class*="skip_ad"]',
  ];

  function hidePageAds() {
    if (!enabled) return;
    let found = false;
    for (const sel of PAGE_AD_SELECTORS) {
      try {
        document.querySelectorAll(sel).forEach(el => {
          if (el.style.display !== 'none') {
            el.style.setProperty('display', 'none', 'important');
            found = true;
          }
        });
      } catch(e) {}
    }
    for (const sel of PLAYER_AD_OVERLAY_SELECTORS) {
      try {
        document.querySelectorAll(sel).forEach(el => {
          if (el.style.display !== 'none') {
            el.style.setProperty('display', 'none', 'important');
            found = true;
          }
        });
      } catch(e) {}
    }
    if (found) {
      adsBlocked++;
      chrome.storage.local.set({ adsBlocked });
    }
  }

  function isAdPlaying() {
    // Check player class — YouTube adds 'ad-showing' to the player div, not the video
    const player = document.querySelector('#movie_player, .html5-video-player');
    if (!player) return false;
    return player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');
  }

  function skipVideoAd() {
    if (!enabled) return;

    // Try skip button first
    for (const sel of SKIP_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) {
        btn.click();
        adsSkipped++;
        chrome.storage.local.set({ adsSkipped });
        return;
      }
    }

    if (!isAdPlaying()) return;

    const video = document.querySelector('video');
    if (!video || !video.duration || isNaN(video.duration) || video.duration <= 0) return;

    // Mute and fast-forward
    video.muted = true;
    video.volume = 0;
    try { video.currentTime = video.duration; } catch(e) {}

    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      // Click skip button if appeared
      for (const sel of SKIP_SELECTORS) {
        const btn = document.querySelector(sel);
        if (btn && btn.offsetParent !== null) {
          btn.click();
          clearInterval(iv);
          video.muted = false;
          video.volume = 1;
          return;
        }
      }
      if (!isAdPlaying() || tries > 40) {
        clearInterval(iv);
        video.muted = false;
        video.volume = 1;
        return;
      }
      try { video.currentTime = video.duration; } catch(e) {}
    }, 150);

    adsSkipped++;
    chrome.storage.local.set({ adsSkipped });
  }

  function closeAdOverlays() {
    if (!enabled) return;
    document.querySelectorAll('.ytp-ad-overlay-close-button').forEach(b => {
      if (b.offsetParent !== null) b.click();
    });
  }

  function runAll() {
    hidePageAds();
    skipVideoAd();
    closeAdOverlays();
  }

  const observer = new MutationObserver(runAll);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  });

  setInterval(runAll, 500);

  // Handle YouTube SPA navigation
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(runAll, 1000);
      setTimeout(runAll, 2000);
    }
  }).observe(document, { subtree: true, childList: true });

  runAll();
})();
