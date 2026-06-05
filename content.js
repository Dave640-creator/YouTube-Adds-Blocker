(() => {
  'use strict';

  // === Inject page-context script via file (CSP-safe) ===
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('injected.js');
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);

  // ============================================================
  // STATE
  // ============================================================
  let settings = {
    enabled: true,
    adsBlocked: 0,
    adsSkipped: 0,
    sponsorSkipped: 0,
    watchTime: 0,
    defaultSpeed: 1,
    sponsorBlock: true,
    muteAds: true,
    hideEndcards: false
  };

  chrome.storage.local.get(null, (d) => {
    Object.assign(settings, d);
    applySpeed();
    applyEndcardHide();
  });

  chrome.storage.onChanged.addListener((changes) => {
    for (const [k, v] of Object.entries(changes)) settings[k] = v.newValue;
    applySpeed();
    if (changes.hideEndcards) applyEndcardHide();
  });

  // ============================================================
  // SELECTORS
  // ============================================================
  const PAGE_AD_SELECTORS = [
    '#masthead-ad','ytd-banner-promo-renderer','ytd-statement-banner-renderer',
    'ytd-ad-slot-renderer','ytd-in-feed-ad-layout-renderer',
    'ytd-promoted-sparkles-web-renderer','ytd-promoted-video-renderer',
    'ytd-display-ad-renderer','ytd-action-companion-ad-renderer',
    'ytd-promoted-sparkles-text-search-renderer','ytd-search-pyv-renderer',
    '#feed-pyv-root','.sparkles-light-cta',
    'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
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
    // ★ NEW: interstitial/overlay ad types (yung nasa screenshot)
    '.ytp-ad-action-interstitial',
    '.ytp-ad-action-interstitial-background',
    '.ytp-ad-action-interstitial-slot',
    '.ytp-ad-overlay-slot',
    '.ytp-ad-overlay-image',
    '.ytp-ad-overlay-renderer',
    '.ytp-ad-skip-ad-slot',
    '.ytp-featured-product',
    '.ytp-suggested-action',
    '.ytp-suggested-action-badge',
    '.ytp-ad-module',
    // ★ NEW: bottom banner sponsored ads (yung "Break sa Game / lazada.com.ph")
    '.ytp-ad-player-overlay',
    '.ytp-ad-player-overlay-layout',
    '.ytp-ad-player-overlay-skip-or-preview',
    'ytd-action-companion-ad-renderer',
    '.video-ads',
    '.ytp-paid-content-overlay',
    '.ytp-chrome-bottom .ytp-ad-skip-button-modern',
  ];

  // ★ NEW: Skip button selectors — mas comprehensive
  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
    '.ytp-ad-skip-ad-slot button',
    '[class*="skip-ad"]',
    '[class*="skip_ad"]',
    '.ytp-ad-action-interstitial-skip-button',
    // ★ yung "Skip ▶|" button sa screenshot mo
    '.ytp-ad-overlay-skip-button',
    'button.ytp-ad-skip-button-modern',
    '[id*="skip"]',
  ];

  const ENDCARD_SELECTORS = [
    '.ytp-ce-element','.ytp-ce-covering-overlay',
    '.ytp-endscreen-element','#movie_player .ytp-ce-element',
  ];

  const SPONSOR_KEYWORDS = [
    'sponsor','sponsored','advertisement','promotion','promoted',
    'paid partnership','affiliate','merch','merchandise','promo code','coupon'
  ];

  // ============================================================
  // HELPERS
  // ============================================================
  function isAdPlaying() {
    const player = document.querySelector('#movie_player, .html5-video-player');
    if (!player) return false;
    return (
      player.classList.contains('ad-showing') ||
      player.classList.contains('ad-interrupting') ||
      !!document.querySelector('.ytp-ad-action-interstitial') ||
      !!document.querySelector('.video-ads.ytp-player-content ytd-player-legacy-desktop-watch-ads-renderer') ||
      !!document.querySelector('.ytp-ad-player-overlay-instream-info')
    );
  }

  function getVideo() {
    return document.querySelector('video');
  }

  // ============================================================
  // ★ INSTANT SKIP ENGINE ★
  // ============================================================
  let adKillInterval = null;
  let adKillActive = false;

  function killAd() {
    if (!settings.enabled || adKillActive) return;
    if (!isAdPlaying()) return;

    adKillActive = true;
    const video = getVideo();

    // Step 1: mute + max speed instantly
    if (video) {
      video.muted = true;
      video.volume = 0;
      video.playbackRate = 16;
    }

    // Step 2: hide ALL ad overlays immediately
    hideAllAdOverlays();

    // Step 3: try clicking skip button immediately
    tryClickSkip();

    // Step 4: hammer loop every 50ms
    let tries = 0;
    adKillInterval = setInterval(() => {
      tries++;

      if (!isAdPlaying() || tries > 120) {
        clearInterval(adKillInterval);
        adKillInterval = null;
        adKillActive = false;
        const v = getVideo();
        if (v) {
          v.muted = false;
          v.volume = 1;
          v.playbackRate = settings.defaultSpeed || 1;
        }
        return;
      }

      // Always try skip button first
      if (tryClickSkip()) return;

      // Hide overlays every tick
      hideAllAdOverlays();

      // Seek to end
      const v = getVideo();
      if (v && v.duration && !isNaN(v.duration) && v.duration > 0) {
        try { v.currentTime = v.duration; } catch(e) {}
      }
    }, 50);

    settings.adsSkipped++;
    chrome.storage.local.set({ adsSkipped: settings.adsSkipped });
  }

  function hideAllAdOverlays() {
    for (const sel of PLAYER_AD_OVERLAY_SELECTORS) {
      try {
        document.querySelectorAll(sel).forEach(el => {
          el.style.setProperty('display', 'none', 'important');
          el.style.setProperty('visibility', 'hidden', 'important');
          el.style.setProperty('opacity', '0', 'important');
          el.style.setProperty('pointer-events', 'none', 'important');
        });
      } catch(e) {}
    }

    // ★ Also hide anything with "sponsored" or "ad" in its class at player level
    try {
      document.querySelectorAll('[class*="ytp-ad"]').forEach(el => {
        el.style.setProperty('display', 'none', 'important');
      });
    } catch(e) {}
  }

  function tryClickSkip() {
    for (const sel of SKIP_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn) {
        try {
          btn.click();
          btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          const v = getVideo();
          if (v) { v.muted = false; v.volume = 1; v.playbackRate = settings.defaultSpeed || 1; }
          if (adKillInterval) { clearInterval(adKillInterval); adKillInterval = null; adKillActive = false; }
          return true;
        } catch(e) {}
      }
    }
    return false;
  }

  // ============================================================
  // PLAYER CLASS OBSERVER — fastest ad detection
  // ============================================================
  function setupPlayerObserver() {
    const player = document.querySelector('#movie_player, .html5-video-player');
    if (!player) return false;
    if (player.__weObserving) return true;
    player.__weObserving = true;

    new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'class') {
          if (isAdPlaying()) killAd();
        }
      }
    }).observe(player, { attributes: true, attributeFilter: ['class'] });

    return true;
  }

  // ============================================================
  // VIDEO EVENT LISTENERS
  // ============================================================
  function setupVideoListeners() {
    const video = getVideo();
    if (!video || video.__weListening) return;
    video.__weListening = true;

    video.addEventListener('loadstart', () => {
      if (isAdPlaying()) killAd();
    }, true);

    video.addEventListener('playing', () => {
      if (isAdPlaying()) killAd();
    }, true);

    video.addEventListener('timeupdate', () => {
      if (!settings.enabled || !isAdPlaying()) return;
      if (video.duration && !isNaN(video.duration) && video.duration > 0) {
        if (video.currentTime < video.duration - 0.5) {
          try { video.currentTime = video.duration; } catch(e) {}
        }
      }
    }, true);
  }

  // ============================================================
  // SKIP BUTTON OBSERVER — click the instant it appears in DOM
  // ============================================================
  function setupSkipButtonObserver() {
    new MutationObserver(() => {
      if (!settings.enabled) return;
      // ★ Always check for skip button even without isAdPlaying check
      // kasi yung overlay ads hindi palaging nag-ttrigger ng ad-showing class
      if (tryClickSkip()) return;
      if (isAdPlaying()) killAd();
    }).observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  // ============================================================
  // PAGE AD HIDER
  // ============================================================
  function hidePageAds() {
    if (!settings.enabled) return;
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
    if (found) {
      settings.adsBlocked++;
      chrome.storage.local.set({ adsBlocked: settings.adsBlocked });
    }
    document.querySelectorAll('.ytp-ad-overlay-close-button').forEach(b => {
      try { b.click(); } catch(e) {}
    });
  }

  // ============================================================
  // SPEED CONTROL
  // ============================================================
  function applySpeed() {
    if (!settings.enabled) return;
    const video = getVideo();
    if (!video || isAdPlaying()) return;
    const target = settings.defaultSpeed || 1;
    if (video.playbackRate !== target) video.playbackRate = target;
  }

  // ============================================================
  // ENDCARD HIDE
  // ============================================================
  function applyEndcardHide() {
    const id = 'web-enhancer-endcard-style';
    const existing = document.getElementById(id);
    if (settings.hideEndcards) {
      if (!existing) {
        const s = document.createElement('style');
        s.id = id;
        s.textContent = ENDCARD_SELECTORS.join(', ') + ' { display: none !important; }';
        (document.head || document.documentElement).appendChild(s);
      }
    } else {
      if (existing) existing.remove();
    }
  }

  // ============================================================
  // WATCH TIME TRACKER
  // ============================================================
  setInterval(() => {
    const video = getVideo();
    if (video && !video.paused && !isAdPlaying()) {
      settings.watchTime = (settings.watchTime || 0) + 1;
      chrome.storage.local.set({ watchTime: settings.watchTime });
    }
  }, 1000);

  // ============================================================
  // SPONSOR SEGMENT DETECTOR
  // ============================================================
  let lastSponsorCheck = -1;
  function checkSponsorSegments() {
    if (!settings.enabled || !settings.sponsorBlock) return;
    const video = getVideo();
    if (!video || isAdPlaying()) return;
    const t = Math.floor(video.currentTime);
    if (t === lastSponsorCheck) return;
    lastSponsorCheck = t;
    const chapterTitle = document.querySelector('.ytp-chapter-title-content');
    if (!chapterTitle) return;
    const title = chapterTitle.textContent.toLowerCase();
    if (SPONSOR_KEYWORDS.some(k => title.includes(k))) {
      try {
        video.currentTime = Math.min(video.currentTime + 30, video.duration - 1);
        settings.sponsorSkipped++;
        chrome.storage.local.set({ sponsorSkipped: settings.sponsorSkipped });
        showToast('⚡ Sponsor skipped');
      } catch(e) {}
    }
  }

  // ============================================================
  // TOAST
  // ============================================================
  function showToast(msg) {
    const old = document.getElementById('web-enhancer-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'web-enhancer-toast';
    t.style.cssText = `
      position:fixed;bottom:60px;left:50%;transform:translateX(-50%);
      background:rgba(0,0,0,0.85);color:#1db954;padding:8px 18px;
      border-radius:20px;font-size:13px;font-family:sans-serif;
      z-index:999999;pointer-events:none;letter-spacing:0.3px;
      border:1px solid rgba(29,185,84,0.3);
    `;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2000);
  }

  // ============================================================
  // INIT & MAIN LOOP
  // ============================================================
  let playerObserverReady = false;

  function init() {
    hidePageAds();
    hideAllAdOverlays();
    applyEndcardHide();
    applySpeed();
    checkSponsorSegments();
    if (!playerObserverReady) playerObserverReady = setupPlayerObserver();
    setupVideoListeners();
    if (isAdPlaying()) killAd();
  }

  new MutationObserver(() => {
    hidePageAds();
    hideAllAdOverlays();
    if (!playerObserverReady) playerObserverReady = setupPlayerObserver();
    setupVideoListeners();
    if (isAdPlaying() && !adKillActive) killAd();
  }).observe(document.documentElement, {
    childList: true, subtree: true,
    attributes: true, attributeFilter: ['class']
  });

  setupSkipButtonObserver();

  setInterval(() => {
    applySpeed();
    checkSponsorSegments();
    hideAllAdOverlays();
    if (!playerObserverReady) playerObserverReady = setupPlayerObserver();
    setupVideoListeners();
    if (isAdPlaying() && !adKillActive) killAd();
  }, 250);

  // SPA navigation
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      lastSponsorCheck = -1;
      playerObserverReady = false;
      adKillActive = false;
      if (adKillInterval) { clearInterval(adKillInterval); adKillInterval = null; }
      setTimeout(init, 500);
      setTimeout(init, 1200);
    }
  }).observe(document, { subtree: true, childList: true });

  init();
})();
