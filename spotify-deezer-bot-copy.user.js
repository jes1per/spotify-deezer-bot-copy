// ==UserScript==
// @name         Spotify → Deezer Bot Copy
// @namespace    https://github.com/jes1per/spotify-deezer-bot-copy
// @version      2.0.1
// @description  Add "Copy to Deezer bot" to Spotify track menus and copy a ready-to-send Telegram command.
// @author       jes1per
// @match        https://open.spotify.com/*
// @grant        GM_setClipboard
// @run-at       document-idle
// @homepageURL  https://github.com/jes1per/spotify-deezer-bot-copy
// @supportURL   https://github.com/jes1per/spotify-deezer-bot-copy/issues
// @downloadURL  https://raw.githubusercontent.com/jes1per/spotify-deezer-bot-copy/main/spotify-deezer-bot-copy.user.js
// @updateURL    https://raw.githubusercontent.com/jes1per/spotify-deezer-bot-copy/main/spotify-deezer-bot-copy.user.js
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  const MENU_CONTAINER = '[data-testid="context-menu"]';
  const ROOT_MENU = '[role="menu"]';
  const NATIVE_ITEM = '[role="menuitem"]:not([data-sdbc])';
  const MARKER = 'data-sdbc';
  const PENDING_TTL_MS = 2500;
  const LINK_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';

  let sequence = 0;
  let pending = null;
  let active = null;
  let toastTimer = null;

  function clean(value) {
    return String(value || '').normalize('NFC').replace(/\s+/gu, ' ').trim();
  }

  function matchKey(value) {
    return clean(value)
      .normalize('NFKC')
      .replace(/[\u2018\u2019\u0060\u00b4]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .toLocaleLowerCase();
  }

  function makeTrack(title, artists) {
    const cleanTitle = clean(title);
    const seen = new Set();
    const cleanArtists = [];

    for (const artist of artists) {
      const name = clean(artist);
      const key = matchKey(name);
      if (name && !seen.has(key)) {
        seen.add(key);
        cleanArtists.push(name);
      }
    }

    if (!cleanTitle || cleanArtists.length === 0) return null;
    return { title: cleanTitle, artists: cleanArtists };
  }

  function artistsIn(scope, selector) {
    const links = scope.querySelectorAll(selector || 'a[href*="/artist/"]');
    return Array.from(links).map((link) => link.textContent);
  }

  function trackFromRow(row) {
    const titleLink =
      row.querySelector('[data-testid="internal-track-link"]') ||
      row.querySelector('a[href*="/track/"]');
    if (!titleLink) return null;

    const cell = titleLink.closest('[role="gridcell"]') || row;
    let artists = artistsIn(cell);
    if (artists.length === 0 && cell !== row) artists = artistsIn(row);

    return makeTrack(titleLink.textContent, artists);
  }

  function trackFromQueueRow(row) {
    const titleEl = row.querySelector('[data-encore-id="listRowTitle"]');
    const subtitle = row.querySelector('[data-encore-id="listRowSubtitle"]');
    if (!titleEl || !subtitle) return null;

    return makeTrack(titleEl.textContent, artistsIn(subtitle));
  }

  function trackFromPlayer(widget) {
    const titleEl =
      widget.querySelector('[data-testid="context-item-info-title"]') ||
      widget.querySelector('[data-testid="context-item-link"]');
    if (!titleEl) return null;

    const artistsEl =
      widget.querySelector('[data-testid="now-playing-widget-v2-byline"]') ||
      widget.querySelector('[data-testid="context-item-info-artist"]');
    if (!artistsEl) return null;

    return makeTrack(titleEl.textContent, artistsIn(artistsEl));
  }

  function trackFromPage(page) {
    const titleEl = page.querySelector('h1');
    if (!titleEl) return null;

    let scope = titleEl.parentElement;
    for (let depth = 0; scope && scope !== page && depth < 5; depth += 1) {
      const artists = artistsIn(scope);
      if (artists.length > 0) return makeTrack(titleEl.textContent, artists);
      scope = scope.parentElement;
    }
    return null;
  }

  function resolveTrack(target) {
    if (!(target instanceof Element)) return null;

    const row = target.closest('[data-testid="tracklist-row"]');
    if (row) return trackFromRow(row);

    const queueRow =
      target.closest('[data-encore-id="listRow"]') ||
      target.closest('[role="row"]')?.querySelector('[data-encore-id="listRow"]');
    if (queueRow) return trackFromQueueRow(queueRow);

    const widget = target.closest(
      '[data-testid="now-playing-widget-v2"], [data-testid="now-playing-widget"], [data-testid="now-playing-bar"]'
    );
    if (widget) {
      const track = trackFromPlayer(widget);
      if (track) return track;
    }

    const page = target.closest('[data-testid="track-page"]');
    if (page) return trackFromPage(page);

    return null;
  }

  function rootMenus() {
    const found = document.querySelectorAll(
      MENU_CONTAINER + ' ' + ROOT_MENU + ', ' + MENU_CONTAINER + ROOT_MENU
    );
    return Array.from(found).filter(
      (menu) => !menu.parentElement || !menu.parentElement.closest(ROOT_MENU)
    );
  }

  function labelMatches(menu, info) {
    const label = matchKey(menu.getAttribute('aria-label'));
    const title = matchKey(info.title);
    return Boolean(label && title && label.includes(title));
  }

  function removeCustom(menu) {
    if (!menu) return;
    menu.querySelectorAll('[' + MARKER + ']').forEach((node) => node.remove());
  }

  function addStyles() {
    if (document.querySelector('style[' + MARKER + '="style"]')) return;
    const style = document.createElement('style');
    style.setAttribute(MARKER, 'style');
    style.textContent = `
      .sdbc-menu-item {
        all: unset;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 32px;
        padding: 8px 12px;
        color: var(--text-base, #fff);
        font-family: var(--encore-body-font-stack, sans-serif);
        font-size: 14px;
        font-weight: 400;
        line-height: 16px;
        cursor: pointer;
      }
      .sdbc-menu-item:hover,
      .sdbc-menu-item:focus-visible {
        background-color: hsla(0, 0%, 100%, 0.1);
        outline: none;
      }
      .sdbc-menu-icon {
        display: inline-flex;
        flex: 0 0 auto;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        color: var(--text-subdued, #b3b3b3);
      }
      .sdbc-menu-divider {
        height: 1px;
        margin: 4px 0;
        background-color: hsla(0, 0%, 100%, 0.1);
      }
      .sdbc-toast {
        position: fixed;
        right: 24px;
        bottom: 24px;
        z-index: 2147483647;
        max-width: min(360px, calc(100vw - 48px));
        padding: 12px 16px;
        border-radius: 8px;
        background: #282828;
        color: #fff;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
        font: 500 14px/1.4 sans-serif;
      }
      .sdbc-toast[data-state="error"] {
        background: #8b1e1e;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function formatCommand(info) {
    return '@DeezerMusicBot ' + info.title + ' ' + info.artists.join(', ');
  }

  function copyText(text) {
    let gmError = null;

    if (typeof GM_setClipboard === 'function') {
      try {
        const result = GM_setClipboard(text, 'text');
        if (result !== false) return Promise.resolve(result);
        gmError = new Error('Clipboard write returned false');
      } catch (error) {
        gmError = error;
      }
    }

    const clipboard = globalThis.navigator && globalThis.navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      return clipboard.writeText(text);
    }

    return Promise.reject(gmError || new Error('Clipboard is unavailable'));
  }

  function showToast(message, state) {
    let toast = document.querySelector('[data-sdbc-toast]');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'sdbc-toast';
      toast.setAttribute('data-sdbc-toast', '');
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }

    toast.dataset.state = state;
    toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.remove(), 1800);
  }

  function closeMenu(menu, trigger) {
    const focused = document.activeElement;
    const target = focused && menu.contains(focused) ? focused : menu;
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true,
      })
    );

    setTimeout(() => {
      if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    }, 0);
  }

  function createMenuItem(info, menu, trigger) {
    const divider = document.createElement('div');
    divider.className = 'sdbc-menu-divider';
    divider.setAttribute('role', 'separator');
    divider.setAttribute('aria-hidden', 'true');
    divider.setAttribute(MARKER, 'divider');

    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'sdbc-menu-item';
    item.setAttribute('role', 'menuitem');
    item.setAttribute('tabindex', '-1');
    item.setAttribute(MARKER, 'item');

    const icon = document.createElement('span');
    icon.className = 'sdbc-menu-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = LINK_SVG;

    const label = document.createElement('span');
    label.textContent = 'Copy to Deezer bot';
    item.append(icon, label);

    item.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();

      const request = copyText(formatCommand(info));
      closeMenu(menu, trigger);

      Promise.resolve(request).then(
        () => showToast('Copied to clipboard', 'success'),
        () => showToast('Couldn’t copy. Try again.', 'error')
      );
    });

    return [divider, item];
  }

  function processMenus() {
    if (typeof document === 'undefined' || !document || !document.documentElement) return;
    if (active && !active.menu.isConnected) active = null;
    if (pending && Date.now() - pending.at > PENDING_TTL_MS) pending = null;

    let usedPending = false;

    for (const menu of rootMenus()) {
      let desired = null;

      if (!usedPending && pending && labelMatches(menu, pending.info)) {
        desired = pending;
        usedPending = true;
      } else if (active && active.menu === menu && labelMatches(menu, active.info)) {
        desired = active;
      }

      const existing = menu.querySelectorAll(':scope > [' + MARKER + ']');

      if (desired) {
        const item = menu.querySelector(':scope > [' + MARKER + '="item"]');
        if (!item || item.dataset.sdbcId !== String(desired.id)) {
          removeCustom(menu);
          menu.append(...createMenuItem(desired.info, menu, desired.trigger));
          const newItem = menu.querySelector(':scope > [' + MARKER + '="item"]');
          if (newItem) newItem.dataset.sdbcId = String(desired.id);
        }
        active = {
          id: desired.id,
          info: desired.info,
          trigger: desired.trigger,
          menu,
        };
      } else if (existing.length > 0) {
        removeCustom(menu);
        if (active && active.menu === menu) active = null;
      }
    }

    if (usedPending) pending = null;
  }

  function isRelevantNode(node) {
    if (!(node instanceof Element)) return false;
    if (node.matches(MENU_CONTAINER + ', ' + ROOT_MENU + ', [' + MARKER + ']')) return true;
    return Boolean(
      node.querySelector(MENU_CONTAINER + ', ' + ROOT_MENU + ', [' + MARKER + ']')
    );
  }

  function setPending(target) {
    if (!(target instanceof Element) || target.closest(MENU_CONTAINER)) return;

    const info = resolveTrack(target);
    if (active) {
      removeCustom(active.menu);
      active = null;
    }

    if (!info) {
      pending = null;
      return;
    }

    const context = {
      id: ++sequence,
      info,
      trigger: target.closest('button, [tabindex]') || target,
      at: Date.now(),
    };
    pending = context;

    setTimeout(() => {
      if (pending && pending.id === context.id) processMenus();
    }, 0);
  }

  function onContextMenu(event) {
    setPending(event.target);
  }

  function onMoreClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    const button = target && target.closest('button[data-testid="more-button"]');
    if (button) setPending(button);
  }

  function nativeItems(menu) {
    return Array.from(menu.querySelectorAll(NATIVE_ITEM)).filter(
      (item) =>
        !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true'
    );
  }

  function onKeyDown(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const custom = target.closest('[' + MARKER + '="item"]');
    if (custom) {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      const menu = custom.closest(ROOT_MENU);
      const items = menu ? nativeItems(menu) : [];
      if (items.length === 0) return;

      event.preventDefault();
      event.stopPropagation();
      (event.key === 'ArrowUp' ? items[items.length - 1] : items[0]).focus();
      return;
    }

    if (event.key !== 'ArrowDown') return;
    const menu = target.closest(ROOT_MENU);
    if (!menu || !menu.querySelector('[' + MARKER + '="item"]')) return;

    const items = nativeItems(menu);
    const current = target.closest(NATIVE_ITEM);
    if (items.length > 0 && current === items[items.length - 1]) {
      event.preventDefault();
      event.stopPropagation();
      customFocus(menu);
    }
  }

  function customFocus(menu) {
    const item = menu.querySelector('[' + MARKER + '="item"]');
    if (item) item.focus();
  }

  addStyles();

  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('click', onMoreClick, true);
  document.addEventListener('keydown', onKeyDown, true);

  const observer = new MutationObserver((mutations) => {
    let relevant = false;

    for (const mutation of mutations) {
      if (mutation.type === 'attributes') {
        if (
          mutation.target instanceof Element &&
          mutation.target.matches(ROOT_MENU)
        ) {
          relevant = true;
        }
        continue;
      }

      if (
        mutation.target instanceof Element &&
        mutation.target.closest(MENU_CONTAINER + ', ' + ROOT_MENU)
      ) {
        relevant = true;
        break;
      }

      for (const node of [...mutation.addedNodes, ...mutation.removedNodes]) {
        if (isRelevantNode(node)) {
          relevant = true;
          break;
        }
      }
      if (relevant) break;
    }

    if (relevant) processMenus();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-label'],
  });

  // Start observing before the first menu opens and expose no page globals.
})();
