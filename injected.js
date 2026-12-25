// Intercept fetch and XHR to block ad network requests at the page level
(function() {
  const BLOCKED_PATTERNS = [
    '/api/stats/ads',
    '/pagead/',
    'doubleclick',
    'googlesyndication',
    '/ptracking',
    'get_midroll_info',
    '/api/stats/qoe',
    'youtube.com/pagead',
    'imasdk.googleapis.com',
    '/youtubei/v1/log_event'
  ];

  function isBlocked(input) {
    if (document.documentElement.dataset.weEnabled === '0') return false;
    const url = String(input);
    return BLOCKED_PATTERNS.some(p => url.includes(p));
  }

  // Intercept fetch
  const _fetch = window.fetch;
  window.fetch = function(...args) {
    const url = args[0]?.url || args[0] || '';
    if (isBlocked(url)) {
      return Promise.resolve(new Response('{}', { status: 200 }));
    }
    return _fetch.apply(this, args);
  };

  // Intercept XHR
  const _open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    if (isBlocked(url)) url = 'about:blank';
    return _open.call(this, method, url, ...rest);
  };
})();
