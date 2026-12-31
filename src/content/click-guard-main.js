// Click hijack protection, part 1 (runs in the page's own context, before its scripts).
//
// Pop-under ad scripts listen for clicks anywhere on the page and, whatever you clicked,
// open an ad with window.open() or by clicking a hidden link. This makes sure a click
// only does what you clicked:
//   - window.open() to another site is refused when it comes from a page-wide click
//     listener (on window, document, <html> or <body>) instead of the thing you clicked,
//     or when it goes somewhere other than the link you clicked.
//   - Scripted clicks on links you didn't click are refused when they go to another site.
// Pop-ups the site opens on purpose (sign-in windows, share dialogs, links you clicked)
// still work.
(() => {
  'use strict';

  const GUARD = Symbol.for('layo.clickGuard');
  const OPEN_GUARD = Symbol.for('layo.clickGuard.open');
  if (window[GUARD]) return;
  window[GUARD] = true;

  const POINTER_EVENTS = new Set([
    'click', 'auxclick', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup',
    'touchstart', 'touchend', 'keydown', 'keyup',
  ]);
  const GESTURE_WINDOW_MS = 1000;

  // The last real (trusted) click or key press, recorded before any page script sees it.
  // Date.now() rather than performance.now(), because frames each have their own clock.
  const GESTURE = Symbol.for('layo.clickGuard.gesture');
  let gesture = { at: -Infinity, target: null };
  const remember = (event) => {
    if (event.isTrusted) gesture = { at: Date.now(), target: event.composedPath()[0] || event.target };
  };
  try {
    Object.defineProperty(window, GESTURE, { value: () => gesture });
  } catch {
    // Ignore.
  }

  /** Same-site parent frames, nearest first. Ad scripts often act from a hidden blank frame. */
  function ancestors() {
    const list = [];
    let w = window;
    for (let i = 0; i < 10; i++) {
      let parent;
      try {
        parent = w.parent;
        if (!parent || parent === w) break;
        void parent.document; // throws for another site's frame
      } catch {
        break;
      }
      list.push(parent);
      w = parent;
    }
    return list;
  }

  /** The most recent real click in this frame or the frames around it. */
  function latestGesture() {
    let best = gesture;
    for (const w of ancestors()) {
      try {
        const g = w[GESTURE]?.();
        if (g && g.at > best.at) best = g;
      } catch {
        // Ignore.
      }
    }
    return best;
  }
  for (const type of ['pointerdown', 'mousedown', 'click', 'auxclick', 'touchstart', 'keydown']) {
    window.addEventListener(type, remember, { capture: true, passive: true });
  }

  // ------------------------------------------------------------------ helpers

  const TWO_PART_SUFFIX = /^(?:co|com|net|org|gov|edu|ac|or|ne|go|gob|mil|nic|ltd|plc|sch)$/;

  /** "a.b.example.co.uk" -> "example.co.uk". Close enough to tell sites apart. */
  function siteOf(host) {
    const parts = String(host).toLowerCase().replace(/\.$/, '').split('.');
    if (parts.length <= 2 || /^\d+$/.test(parts[parts.length - 1])) return parts.join('.');
    const n = parts[parts.length - 1].length === 2 && TWO_PART_SUFFIX.test(parts[parts.length - 2]) ? 3 : 2;
    return parts.slice(-n).join('.');
  }

  const pageSite = () => siteOf(location.hostname);

  /** Resolves a URL the way the browser would. Returns null for blank or unusable ones. */
  function resolve(url) {
    if (url == null || url === '') return null;
    try {
      const u = new URL(String(url), document.baseURI);
      return /^https?:$/.test(u.protocol) ? u : null;
    } catch {
      return null;
    }
  }

  /** The real link (not "#" or javascript:) that the element is part of, if any. */
  function linkOf(node) {
    const el = node && node.nodeType === 1 ? node : node?.parentElement;
    const a = el?.closest?.('a[href], area[href]');
    if (!a) return null;
    const u = resolve(a.href);
    if (!u) return null;
    const here = new URL(location.href);
    if (u.origin === here.origin && u.pathname === here.pathname && u.search === here.search) return null;
    return u;
  }

  /** The real click being handled right now, in this frame or one around it. */
  function currentEvent(win) {
    for (const w of [win, window, ...ancestors()]) {
      try {
        const event = w?.event;
        if (event && event.isTrusted && POINTER_EVENTS.has(event.type)) return event;
      } catch {
        // Ignore.
      }
    }
    return null;
  }

  function isPageWideIn(target) {
    try {
      const doc = target?.document || target?.ownerDocument || target;
      const view = doc?.defaultView;
      return target === view || target === doc
        || target === doc?.documentElement || target === doc?.body;
    } catch {
      return false;
    }
  }

  function isButtonLike(node) {
    const el = node && node.nodeType === 1 ? node : node?.parentElement;
    return Boolean(el?.closest?.('button, [role="button"], input[type="button"], input[type="submit"], input[type="image"], select, summary'));
  }

  /**
   * Decides whether a new window/tab to `url` should be stopped.
   * Only acts during a real click; outside of one the browser's own pop-up blocker applies.
   */
  function isHijack(url, win) {
    const event = currentEvent(win);
    const inGesture = Boolean(event);
    const last = latestGesture();
    const recent = Date.now() - last.at < GESTURE_WINDOW_MS;
    if (!inGesture && !recent) return false;

    const dest = resolve(url);
    if (dest && siteOf(dest.hostname) === pageSite()) return false;

    const clicked = (inGesture && event.target) || last.target;
    const link = linkOf(clicked);
    // You clicked a link and this opens that same site: that's what you asked for.
    if (link && dest && siteOf(link.hostname) === siteOf(dest.hostname)) return false;

    if (inGesture) {
      // A listener on the whole page reacting to any click: the pop-under pattern.
      if (isPageWideIn(event.currentTarget)) return true;
      // A listener on a real link that opens a different site than the link points to.
      if (link) return true;
      // A listener on the button or element you clicked (sign-in, share, print...).
      return false;
    }

    // Opened a moment after the click (from a timer or promise).
    if (isButtonLike(clicked)) return false;
    return true;
  }

  function report(kind, url) {
    try {
      document.dispatchEvent(new CustomEvent('layo-blocker:hijack', { detail: { kind, url: String(url || '') } }));
    } catch {
      // Not important.
    }
  }

  // ------------------------------------------------------------------ window.open

  function guardWindow(win) {
    try {
      if (!win || win[OPEN_GUARD]) return;
      const nativeOpen = win.open;
      if (typeof nativeOpen !== 'function') return;
      let pageOpen = nativeOpen;
      const guarded = new Proxy(nativeOpen, {
        apply(target, thisArg, args) {
          if (isHijack(args[0], win)) {
            report('popup', args[0]);
            return null;
          }
          return Reflect.apply(pageOpen, thisArg, args);
        },
      });
      Object.defineProperty(win, 'open', {
        configurable: false,
        enumerable: true,
        get: () => guarded,
        // Sites that wrap window.open keep working; their wrapper is checked too.
        set: (fn) => {
          if (typeof fn === 'function' && fn !== guarded) pageOpen = fn;
        },
      });
      win[OPEN_GUARD] = true;
    } catch {
      // Cross-origin frame or locked property: nothing to do.
    }
  }

  guardWindow(window);

  // Pop-under scripts grab a clean window.open from a fresh blank iframe. Guard those too.
  for (const proto of [HTMLIFrameElement.prototype, HTMLFrameElement.prototype, HTMLObjectElement.prototype]) {
    for (const prop of ['contentWindow', 'contentDocument']) {
      const desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc?.get) continue;
      Object.defineProperty(proto, prop, {
        ...desc,
        get() {
          const value = desc.get.call(this);
          try {
            guardWindow(prop === 'contentWindow' ? value : value?.defaultView);
          } catch {
            // Ignore.
          }
          return value;
        },
      });
    }
  }

  // ------------------------------------------------------------------ hidden link clicks

  function isHiddenLinkHijack(anchor) {
    if (anchor.hasAttribute('download')) return false;
    const dest = resolve(anchor.href);
    if (!dest || siteOf(dest.hostname) === pageSite()) return false;
    const event = currentEvent(window);
    const inGesture = Boolean(event);
    const last = latestGesture();
    const recent = Date.now() - last.at < GESTURE_WINDOW_MS;
    if (!inGesture && !recent) return false;
    // You actually clicked this link (or something inside it).
    if (last.target && (anchor === last.target || anchor.contains(last.target))) return false;
    if (inGesture && isPageWideIn(event.currentTarget)) return true;
    // A download or "continue" button that sends you on through a link it builds.
    if (isButtonLike(last.target)) return false;
    return true;
  }

  const nativeClick = HTMLElement.prototype.click;
  HTMLElement.prototype.click = new Proxy(nativeClick, {
    apply(target, thisArg, args) {
      if (thisArg instanceof HTMLAnchorElement && isHiddenLinkHijack(thisArg)) {
        report('link', thisArg.href);
        return undefined;
      }
      return Reflect.apply(target, thisArg, args);
    },
  });

  const nativeDispatch = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = new Proxy(nativeDispatch, {
    apply(target, thisArg, args) {
      const event = args[0];
      if (thisArg instanceof HTMLAnchorElement && event instanceof MouseEvent
        && event.type === 'click' && !event.isTrusted && isHiddenLinkHijack(thisArg)) {
        report('link', thisArg.href);
        return false;
      }
      return Reflect.apply(target, thisArg, args);
    },
  });
})();
