// Google's full-screen "vignette" ads add #google_vignette to the address when they show.
// The ad itself is hidden by the stylesheet; this tidies the address back up.
(() => {
  'use strict';

  if (window.__layoAdCleanup || window.top !== window) return;
  window.__layoAdCleanup = true;

  function tidy() {
    if (location.hash === '#google_vignette') {
      history.replaceState(history.state, '', location.href.slice(0, -location.hash.length));
    }
  }

  window.addEventListener('hashchange', tidy);
  tidy();
})();
