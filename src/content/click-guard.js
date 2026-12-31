// Click hijack protection, part 2 (extension context).
//
// Some sites lay an invisible link or frame over the whole page, so your first click
// lands on an ad instead of what you aimed at. This finds those layers, makes clicks
// pass straight through them, and sends a click that was caught by one on to the
// element underneath. It also reports blocked pop-ups to the toolbar counter.
(() => {
  'use strict';

  if (window.__layoClickGuard) return;
  window.__layoClickGuard = true;

  const NEUTRALIZED = 'data-layo-blocked-overlay';
  const COVER_RATIO = 0.4;

  const TWO_PART_SUFFIX = /^(?:co|com|net|org|gov|edu|ac|or|ne|go|gob|mil|nic|ltd|plc|sch)$/;
  function siteOf(host) {
    const parts = String(host).toLowerCase().replace(/\.$/, '').split('.');
    if (parts.length <= 2 || /^\d+$/.test(parts[parts.length - 1])) return parts.join('.');
    const n = parts[parts.length - 1].length === 2 && TWO_PART_SUFFIX.test(parts[parts.length - 2]) ? 3 : 2;
    return parts.slice(-n).join('.');
  }

  function isCrossSiteLink(a) {
    try {
      const u = new URL(a.href, document.baseURI);
      return /^https?:$/.test(u.protocol) && siteOf(u.hostname) !== siteOf(location.hostname);
    } catch {
      return false;
    }
  }

  function coversPage(el) {
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (!vw || !vh) return false;
    const w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    return (w * h) / (vw * vh) >= COVER_RATIO;
  }

  function nearlyInvisible(el) {
    for (let node = el, depth = 0; node && node.nodeType === 1 && depth < 4; node = node.parentElement, depth++) {
      const style = getComputedStyle(node);
      if (Number(style.opacity) < 0.1 || style.visibility === 'hidden') return true;
    }
    return false;
  }

  function looksEmpty(el) {
    if ((el.innerText || '').trim()) return false;
    for (const media of el.querySelectorAll('img, video, picture, svg, canvas')) {
      const r = media.getBoundingClientRect();
      if (r.width * r.height > 2500 && !nearlyInvisible(media)) return false;
    }
    return true;
  }

  /** The invisible full-page link or frame at this element, if it is one. */
  function overlayAt(node) {
    const el = node && node.nodeType === 1 ? node : node?.parentElement;
    if (!el || el === document.body || el === document.documentElement) return null;
    if (el.hasAttribute(NEUTRALIZED)) return null;

    if (el.tagName === 'IFRAME' || el.tagName === 'FRAME') {
      return coversPage(el) && nearlyInvisible(el) ? el : null;
    }
    const link = el.closest('a[href]');
    if (link && isCrossSiteLink(link) && coversPage(link) && (nearlyInvisible(link) || looksEmpty(link))) {
      return link;
    }
    return null;
  }

  function neutralize(el) {
    el.setAttribute(NEUTRALIZED, '');
    el.style.setProperty('pointer-events', 'none', 'important');
    if (el.tagName === 'IFRAME' || el.tagName === 'FRAME') el.style.setProperty('display', 'none', 'important');
    count('overlay');
  }

  // Look for overlays at a few points on screen. Cheap: five hit tests.
  function scan() {
    if (!document.documentElement) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const points = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
    for (const [x, y] of points) {
      const overlay = overlayAt(document.elementFromPoint(vw * x, vh * y));
      if (overlay) neutralize(overlay);
    }
  }

  let scanTimer = 0;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      scan();
    }, 250);
  }

  // A click that still lands on an overlay goes to whatever is underneath instead.
  window.addEventListener('click', (event) => {
    if (!event.isTrusted) return;
    const overlay = overlayAt(event.target);
    if (!overlay) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    neutralize(overlay);
    const beneath = document.elementFromPoint(event.clientX, event.clientY);
    if (beneath && beneath !== overlay && !overlay.contains(beneath)) beneath.click();
  }, true);

  // ------------------------------------------------------------------ counting

  // Sent straight away: a hijack attempt often comes right before the page changes.
  function count() {
    chrome.runtime.sendMessage({ type: 'hijackBlocked', count: 1 }).catch(() => {});
  }

  document.addEventListener('layo-blocker:hijack', () => count());

  // ------------------------------------------------------------------ start

  function start() {
    new MutationObserver(scheduleScan).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('scroll', scheduleScan, { passive: true });
    window.addEventListener('resize', scheduleScan, { passive: true });
    scheduleScan();
  }

  if (document.documentElement) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
