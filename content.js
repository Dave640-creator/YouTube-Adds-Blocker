(() => {
  'use strict';

  // === Inject page-context script (intercepts fetch/XHR) ===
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
          url.includes('get_midroll_info') ||
          url.includes('/api/stats/qoe') ||
          url.includes('youtube.com/pagead')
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
          url.includes('/ptracking') ||
          url.includes('get_midroll_info')
        )) {
          url = 'about:blank';
        }
        return _open.call(this, method, url, ...rest);
      };
    })();
  `;
  (document.head || document.documentElement).appendChild(script);
  script.remove();

  // === State ===
  let settings = {
    enabled: true,
    adsBlocked: 0,
    adsSkipped: 0,
    sponsorSkipped: 0,
    watchTime: 0,
    autoSpeed: false,
    defaultSpeed: 1,
    sponsorBlock: true,
    muteAds: true,
    hideEndcards: false
  };

  chrome.storage.local.get(null, (d) => {
    Object.assign(settings, d);
    applySpeed();
  });

  chrome.storage.onChanged.addListener((changes) => {
    for (const [k, v] of Object.entries(changes)) {
      settings[k] = v.newValue;
    }
    applySpeed();
    if (changes.hideEndcards) applyEndcardHide();
  });

  // === Selectors ===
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
    '#feed-pyv-root',
    '.sparkles-light-cta',
    'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
    '.ytd-promoted-sparkles-web-renderer',
  ];

  const PLAYER_AD_OVERLAY_SELECTORS = [
    '.ytp-ad-overlay-container',
    '.ytp-ad-text-overlay',
    '.ytp-ad-image-overlay',
    '.ytp-ad-player-overlay-instream-info',
    '.ytp-ad-visit-advertiser-button',
    '.ytp-ce-covering-overlay',
    '#player-ads',
    '.ytp-ad-progress-list',
    '.ytp-ad-simple-ad-badge',
    '.ytp-ad-duration-remaining',
    '.ytp-ad-preview-container',
    'ytd-companion-slot-renderer',
  ];

  const ENDCARD_SELECTORS = [
    '.ytp-ce-element',
    '.ytp-ce-covering-overlay',
    '.ytp-endscreen-element',
    '#movie_player .ytp-ce-element',
  ];

  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
    '[class*="skip-ad"]',
    '[class*="skip_ad"]',
  ];

  // === Known sponsor segment keywords (lightweight local version) ===
  // Full SponsorBlock would require API calls; this catches common patterns
  const SPONSOR_CHAPTER_KEYWORDS = [
    'sponsor', 'sponsored', 'ad', 'advertisement', 'promotion', 'promoted',
    'paid', 'partnership', 'affiliate', 'merch', 'merchandise', 'discount',
    'promo code', 'coupon', 'offer'
  ];

  // === Core Functions ===
  function hidePageAds() {
    if (!settings.enabled) return;
    let found = false;
    for (const sel of [...PAGE_AD_SELECTORS, ...PLAYER_AD_OVERLAY_SELECTORS]) {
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
      settings.adsBlocked++;
      chrome.storage.local.set({ adsBlocked: settings.adsBlocked });
    }
  }

  function isAdPlaying() {
    const player = document.querySelector('#movie_player, .html5-video-player');
    if (!player) return false;
    return player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');
  }

  function skipVideoAd() {
    if (!settings.enabled) return;

    for (const sel of SKIP_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) {
        btn.click();
        settings.adsSkipped++;
        chrome.storage.local.set({ adsSkipped: settings.adsSkipped });
        return;
      }
    }

    if (!isAdPlaying()) return;

    const video = document.querySelector('video');
    if (!video || !video.duration || isNaN(video.duration) || video.duration <= 0) return;

    if (settings.muteAds) {
      video.muted = true;
      video.volume = 0;
    }

    try { video.currentTime = video.duration; } catch(e) {}

    let tries = 0;
    const iv = setInterval(() => {
      tries++;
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

    settings.adsSkipped++;
    chrome.storage.local.set({ adsSkipped: settings.adsSkipped });
  }

  function closeAdOverlays() {
    if (!settings.enabled) return;
    document.querySelectorAll('.ytp-ad-overlay-close-button').forEach(b => {
      if (b.offsetParent !== null) b.click();
    });
  }

  // === Speed Control ===
  function applySpeed() {
    if (!settings.enabled) return;
    const video = document.querySelector('video');
    if (!video) return;
    if (settings.autoSpeed) {
      // Speed up when ad is playing (muted anyway)
      if (isAdPlaying()) {
        video.playbackRate = 16;
      } else {
        video.playbackRate = settings.defaultSpeed || 1;
      }
    } else if (settings.defaultSpeed && settings.defaultSpeed !== 1) {
      if (!isAdPlaying()) {
        video.playbackRate = settings.defaultSpeed;
      }
    }
  }

  // === Endcard Hide ===
  function applyEndcardHide() {
    const style = document.getElementById('web-enhancer-endcard-style');
    if (settings.hideEndcards) {
      if (!style) {
        const s = document.createElement('style');
        s.id = 'web-enhancer-endcard-style';
        s.textContent = ENDCARD_SELECTORS.join(', ') + ' { display: none !important; }';
        document.head.appendChild(s);
      }
    } else {
      if (style) style.remove();
    }
  }

  // === Watch Time Tracker ===
  let watchInterval = null;
  function startWatchTracking() {
    if (watchInterval) return;
    watchInterval = setInterval(() => {
      const video = document.querySelector('video');
      if (video && !video.paused && !isAdPlaying()) {
        settings.watchTime = (settings.watchTime || 0) + 1;
        chrome.storage.local.set({ watchTime: settings.watchTime });
      }
    }, 1000);
  }
  startWatchTracking();

  // === Sponsor Segment Detection (chapter-based) ===
  let lastCheckedTime = -1;
  function checkSponsorSegments() {
    if (!settings.enabled || !settings.sponsorBlock) return;
    const video = document.querySelector('video');
    if (!video || isAdPlaying()) return;

    const currentTime = Math.floor(video.currentTime);
    if (currentTime === lastCheckedTime) return;
    lastCheckedTime = currentTime;

    // Check chapter markers in the progress bar
    const chapters = document.querySelectorAll('.ytp-chapter-hover-container, .html5-video-content .ytp-progress-bar');
    const chapterTitle = document.querySelector('.ytp-chapter-title-content');
    if (chapterTitle) {
      const title = chapterTitle.textContent.toLowerCase();
      const isSponsor = SPONSOR_CHAPTER_KEYWORDS.some(k => title.includes(k));
      if (isSponsor) {
        // Try to skip to end of chapter by finding next chapter cue
        const cues = document.querySelectorAll('.ytp-chapter-hover-container');
        if (cues.length > 0) {
          // Best effort: advance 30s
          try {
            video.currentTime = Math.min(video.currentTime + 30, video.duration - 1);
            settings.sponsorSkipped++;
            chrome.storage.local.set({ sponsorSkipped: settings.sponsorSkipped });
            showToast('Sponsor segment skipped');
          } catch(e) {}
        }
      }
    }
  }

  // === Toast notification ===
  function showToast(msg) {
    const existing = document.getElementById('web-enhancer-toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.id = 'web-enhancer-toast';
    toast.style.cssText = `
      position: fixed; bottom: 60px; left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,0.85); color: #1db954; padding: 8px 18px;
      border-radius: 20px; font-size: 13px; font-family: sans-serif;
      z-index: 999999; pointer-events: none; letter-spacing: 0.3px;
      border: 1px solid rgba(29,185,84,0.3);
    `;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
  }

  // === Main Loop ===
  function runAll() {
    hidePageAds();
    skipVideoAd();
    closeAdOverlays();
    applySpeed();
    applyEndcardHide();
    checkSponsorSegments();
  }

  const observer = new MutationObserver(runAll);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  });

  setInterval(runAll, 500);

  // SPA navigation handling
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      lastCheckedTime = -1;
      setTimeout(runAll, 800);
      setTimeout(runAll, 1800);
    }
  }).observe(document, { subtree: true, childList: true });

  runAll();
})();
