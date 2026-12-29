(() => {
  'use strict';

  // === Inject page-context script via file (CSP-safe) ===
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('injected.js');
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);

  let settings = { enabled: true, defaultSpeed: 1, sponsorBlock: true, muteAds: true, hideEndcards: false, whitelist: [] };

  // This frame's host plus the hosts of any pages embedding it
  const hosts = [location.hostname, ...Array.from(location.ancestorOrigins || [], o => { try { return new URL(o).hostname; } catch (e) { return ''; } })];
  const isWhitelisted = () => (settings.whitelist || []).some(d => hosts.some(h => h === d || h.endsWith('.' + d)));
  let masterEnabled = true;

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

  // Only real skip buttons, searched inside the player
  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button', '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button', '.ytp-ad-skip-ad-slot button',
    '.ytp-ad-action-interstitial-skip-button', '.ytp-ad-overlay-skip-button',
  ];

  const ENDCARD_SELECTORS = [
    '.ytp-ce-element','.ytp-ce-covering-overlay',
    '.ytp-endscreen-element','#movie_player .ytp-ce-element',
  ];

  const SPONSOR_PATTERN = /\b(sponsor(ed|ship)?|advertisement|paid partnership|promo code)\b/i;

  const getPlayer = () => document.querySelector('#movie_player, .html5-video-player');
  const getVideo = () => getPlayer()?.querySelector('video') || null;
  // Only YouTube's own player state counts: leftover ad elements must never cause a seek
  const isAdPlaying = () => !!getPlayer()?.matches('.ad-showing, .ad-interrupting');
  const bump = key => { try { chrome.runtime.sendMessage({ type: 'bump', key }); } catch (e) {} };

  // ---------- Ad handling ----------
  let ad = null; // { video, muted, rate, timer, ticks, failed }

  function killAd() {
    if (!settings.enabled || ad || !isAdPlaying()) return;
    const video = getVideo();
    if (!video) return;
    ad = { video, muted: video.muted, rate: video.playbackRate, ticks: 0, failed: false };
    ad.timer = setInterval(tick, 250);
    bump('adsDetected');
    tick();
  }

  function tick() {
    if (!ad) return;
    if (!settings.enabled) return endAd(false);
    if (!isAdPlaying()) return endAd(!ad.failed);
    if (ad.failed) return;
    if (++ad.ticks > 60) { // still showing after ~15s: give up and restore
      ad.failed = true;
      bump('failedAds');
      return restore();
    }
    const v = getVideo();
    if (!v) return;
    if (settings.muteAds) v.muted = true;
    v.playbackRate = 16;
    if (tryClickSkip()) return;
    if (Number.isFinite(v.duration) && v.currentTime < v.duration - 0.5) v.currentTime = v.duration;
  }

  function restore() {
    const v = getVideo() || ad.video;
    v.muted = ad.muted;
    v.playbackRate = ad.rate;
  }

  function endAd(handled) {
    clearInterval(ad.timer);
    if (!ad.failed) restore();
    ad = null;
    if (handled) bump('adsSkipped');
    applySpeed(false);
  }

  function tryClickSkip() {
    const btn = getPlayer()?.querySelector(SKIP_SELECTORS.join(','));
    if (!btn) return false;
    btn.click();
    return true;
  }

  // ---------- CSS hiding (removed instantly when disabled) ----------
  function setStyle(id, css) {
    let el = document.getElementById(id);
    if (!css) { el?.remove(); return; }
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = css;
  }

  const hideRule = list => list.map(s => s + '{display:none!important}').join('');

  function applyStyles() {
    setStyle('web-enhancer-ad-style', settings.enabled && hideRule([...PAGE_AD_SELECTORS, ...PLAYER_AD_OVERLAY_SELECTORS]));
    setStyle('web-enhancer-endcard-style', settings.enabled && settings.hideEndcards && hideRule(ENDCARD_SELECTORS));
  }

  // ---------- Banner counting: each element once ----------
  const counted = new WeakSet();
  function countPageAds() {
    document.querySelectorAll('ytd-ad-slot-renderer, ytd-banner-promo-renderer, ytd-display-ad-renderer, ytd-promoted-video-renderer').forEach(el => {
      if (counted.has(el)) return;
      counted.add(el);
      bump('adsBlocked');
    });
  }

  // ---------- Speed: applied on new video or setting change only ----------
  function applySpeed(force) {
    const v = getVideo();
    const speed = settings.defaultSpeed || 1;
    if (!settings.enabled || !v || isAdPlaying() || (!force && speed === 1)) return;
    v.playbackRate = speed;
  }

  // ---------- Sponsor chapters: one 30s jump per chapter ----------
  const skippedChapters = new Set();
  function checkSponsorSegments() {
    if (!settings.enabled || !settings.sponsorBlock || isAdPlaying()) return;
    const v = getVideo();
    const title = getPlayer()?.querySelector('.ytp-chapter-title-content')?.textContent || '';
    if (!v || !SPONSOR_PATTERN.test(title) || !Number.isFinite(v.duration)) return;
    const key = location.search + title;
    if (skippedChapters.has(key)) return;
    skippedChapters.add(key);
    v.currentTime = Math.min(v.currentTime + 30, v.duration - 1);
    bump('sponsorSkipped');
    showToast('⚡ Sponsor skipped');
  }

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

  // ---------- Wiring ----------
  const watched = new WeakSet();
  const playerObserver = new MutationObserver(() => { killAd(); tick(); });
  let pending = null;
  function scan() {
    pending = null;
    if (!settings.enabled) return;
    const p = getPlayer();
    if (p && !watched.has(p)) {
      watched.add(p);
      playerObserver.observe(p, { attributes: true, attributeFilter: ['class'] });
    }
    killAd();
    countPageAds();
  }
  const domObserver = new MutationObserver(() => { pending ??= setTimeout(scan, 300); });

  function applyState() {
    settings.enabled = masterEnabled && !isWhitelisted();
    document.documentElement.dataset.weEnabled = settings.enabled ? '1' : '0';
    applyStyles();
    domObserver.disconnect();
    if (settings.enabled) {
      domObserver.observe(document.documentElement, { childList: true, subtree: true });
      scan();
    } else {
      playerObserver.disconnect();
      const p = getPlayer();
      if (p) watched.delete(p);
      if (ad) endAd(false);
    }
  }

  document.addEventListener('loadedmetadata', () => { applySpeed(false); killAd(); }, true);
  document.addEventListener('timeupdate', checkSponsorSegments, true);
  document.addEventListener('yt-navigate-finish', scan);

  // Watch time: collected per second, saved every 10s
  let unsaved = 0;
  setInterval(() => {
    const v = getVideo();
    if (!settings.enabled || !v || v.paused || isAdPlaying()) return;
    if (++unsaved >= 10) {
      try { chrome.runtime.sendMessage({ type: 'bump', key: 'watchTime', by: unsaved }); } catch (e) {}
      unsaved = 0;
    }
  }, 1000);

  chrome.runtime.onMessage.addListener(msg => {
    if (msg?.type !== 'applySpeed') return;
    settings.defaultSpeed = msg.speed;
    applySpeed(true);
  });

  chrome.storage.local.get(settings, d => { Object.assign(settings, d); masterEnabled = settings.enabled; applyState(); applySpeed(false); });
  chrome.storage.onChanged.addListener(changes => {
    let relevant = false;
    for (const [k, v] of Object.entries(changes)) {
      if (!(k in settings)) continue;
      if (k === 'enabled') masterEnabled = v.newValue; else settings[k] = v.newValue;
      relevant = true;
    }
    if (!relevant) return;
    applyState();
    if (changes.defaultSpeed) applySpeed(true);
  });
})();
