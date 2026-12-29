'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const SCRIPT = fs.readFileSync(
  path.join(__dirname, '..', 'spotify-deezer-bot-copy.user.js'),
  'utf8'
);

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function trackRow({ id = 'track', title, artists = [], withArtists = true }) {
  const artistLinks = artists
    .map((artist) => `<a href="/artist/${encodeURIComponent(artist)}">${artist}</a>`)
    .join(', ');
  return `
    <div data-testid="tracklist-row" data-row="${id}" draggable="true" role="presentation">
      <div role="gridcell">
        <a data-testid="internal-track-link" href="/track/${id}">${title}</a>
        ${withArtists ? `<span>${artistLinks}</span>` : ''}
      </div>
      <div role="gridcell">
        <button type="button" data-testid="more-button" aria-label="More options for ${title}">…</button>
      </div>
    </div>
  `;
}

function queueRow(title, artists = []) {
  const artistLinks = artists
    .map((artist) => `<a href="/artist/${encodeURIComponent(artist)}">${artist}</a>`)
    .join(', ');
  return `
    <li role="row" aria-level="1" draggable="true">
      <div data-encore-id="listRow" role="group">
        <p data-encore-id="listRowTitle"><span>${title}</span></p>
        <p data-encore-id="listRowSubtitle"><span>${artistLinks}</span></p>
        <button type="button" data-testid="more-button" aria-label="More options for ${title}">…</button>
      </div>
    </li>
  `;
}

function nativeItems(labels = ['Add to queue', 'View credits', 'Open in Desktop app']) {
  return labels
    .map(
      (label) =>
        `<div role="menuitem" tabindex="-1" data-encore-id="menuRow"><span>${label}</span></div>`
    )
    .join('');
}

function menuMarkup(label, labels) {
  return `<div role="menu" tabindex="-1" aria-label="${label}">${nativeItems(labels)}</div>`;
}

function setup(t, html = '', { clipboard } = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + html + '</body></html>', {
    url: 'https://open.spotify.com/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const copies = [];

  window.GM_setClipboard = (text) => {
    copies.push(text);
  };

  if (clipboard) {
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: clipboard,
    });
  }

  window.eval(SCRIPT);
  t.after(() => window.close());
  return { dom, window, document: window.document, copies };
}

async function openMenu(document, label, labels) {
  const host = document.createElement('div');
  host.setAttribute('data-testid', 'context-menu');
  host.innerHTML = menuMarkup(label, labels);
  document.body.appendChild(host);
  await tick();
  return host;
}

function actionItems(document) {
  return document.querySelectorAll('[data-sdbc="item"]');
}

function click(element, window) {
  element.dispatchEvent(
    new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
  );
}

test('right-clicking a track adds one action and copies the command', async (t) => {
  const { document, window, copies } = setup(
    t,
    trackRow({ title: 'Song Name', artists: ['Artist One', 'Artist Two'] })
  );

  const title = document.querySelector('[data-testid="internal-track-link"]');
  title.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  await openMenu(document, '1Song NameArtist One, Artist TwoAlbum0:00');

  assert.equal(actionItems(document).length, 1);
  assert.equal(actionItems(document)[0].textContent, 'Copy to Deezer bot');

  click(actionItems(document)[0], window);
  await tick();

  assert.deepEqual(copies, ['@DeezerMusicBot Song Name Artist One, Artist Two']);
  assert.equal(document.querySelector('[data-sdbc-toast]').textContent, 'Copied to clipboard');
});

test('the track “…” button handles unicode, “by” in titles, and duplicate artists', async (t) => {
  const { document, window, copies } = setup(
    t,
    trackRow({
      title: 'Don’t Stop “Now” by Me',
      artists: ['Beyoncé', 'Beyoncé'],
    })
  );

  click(document.querySelector('[data-testid="more-button"]'), window);
  await openMenu(document, '1Don’t Stop “Now” by MeBeyoncéAlbum3:20');
  assert.equal(actionItems(document).length, 1);

  click(actionItems(document)[0], window);
  await tick();
  assert.deepEqual(copies, ['@DeezerMusicBot Don’t Stop “Now” by Me Beyoncé']);
});

test('reusing the same menu node for another track updates the copied track', async (t) => {
  const { document, window, copies } = setup(
    t,
    trackRow({ id: 'a', title: 'First Track', artists: ['Artist A'] }) +
      trackRow({ id: 'b', title: 'Second Track', artists: ['Artist B'] })
  );

  const buttons = document.querySelectorAll('[data-testid="more-button"]');
  click(buttons[0], window);
  const host = await openMenu(document, '1First TrackArtist AAlbum0:10');
  const menu = host.querySelector('[role="menu"]');
  assert.equal(actionItems(document).length, 1);

  click(buttons[1], window);
  menu.setAttribute('aria-label', '2Second TrackArtist BAlbum0:20');
  menu.querySelector('[role="menuitem"] span').textContent = 'Second Track';
  await tick();

  assert.equal(actionItems(document).length, 1);
  click(actionItems(document)[0], window);
  await tick();
  assert.deepEqual(copies, ['@DeezerMusicBot Second Track Artist B']);
});

test('unrelated menus and menus opened without a track receive no action', async (t) => {
  const { document, window } = setup(
    t,
    trackRow({ title: 'Track Name', artists: ['Artist'] }) + '<div id="outside">Elsewhere</div>'
  );

  click(document.querySelector('[data-testid="more-button"]'), window);
  await openMenu(document, 'Playlist actions', ['Play', 'Delete']);
  assert.equal(actionItems(document).length, 0);

  const outside = document.getElementById('outside');
  outside.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  document.querySelector('[role="menu"]').setAttribute('aria-label', 'Track NameArtist');
  await tick();
  assert.equal(actionItems(document).length, 0);
});

test('menus without track metadata are ignored', async (t) => {
  const { document, window } = setup(
    t,
    trackRow({ title: 'No Artist Track', withArtists: false })
  );

  click(document.querySelector('[data-testid="more-button"]'), window);
  await openMenu(document, 'No Artist Track');
  assert.equal(actionItems(document).length, 0);
});

test('submenus are left alone and repeated mutations do not duplicate the action', async (t) => {
  const { document, window } = setup(
    t,
    trackRow({ title: 'Track', artists: ['Artist'] })
  );

  click(document.querySelector('[data-testid="more-button"]'), window);
  const host = await openMenu(document, 'TrackArtist');
  const root = host.querySelector('[role="menu"]');
  const submenu = document.createElement('div');
  submenu.setAttribute('role', 'menu');
  submenu.setAttribute('aria-label', 'TrackArtist');
  root.appendChild(submenu);
  await tick();

  root.appendChild(document.createElement('div'));
  await tick();
  root.appendChild(document.createElement('div'));
  await tick();

  assert.equal(actionItems(document).length, 1);
  assert.equal(actionItems(document)[0].parentElement, root);
  assert.equal(submenu.querySelector('[data-sdbc]'), null);
});

test('keyboard navigation reaches the custom item and returns to native items', async (t) => {
  const { document, window } = setup(
    t,
    trackRow({ title: 'Track', artists: ['Artist'] })
  );

  click(document.querySelector('[data-testid="more-button"]'), window);
  const host = await openMenu(document, 'TrackArtist');
  const root = host.querySelector('[role="menu"]');
  const items = root.querySelectorAll('[role="menuitem"]:not([data-sdbc])');
  const last = items[items.length - 1];
  const custom = actionItems(document)[0];

  last.focus();
  last.dispatchEvent(
    new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
  );
  assert.equal(document.activeElement, custom);

  custom.dispatchEvent(
    new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })
  );
  assert.equal(document.activeElement, last);

  last.focus();
  last.dispatchEvent(
    new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
  );
  custom.dispatchEvent(
    new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
  );
  assert.equal(document.activeElement, items[0]);
});

test('queue rows use listRow title and subtitle metadata', async (t) => {
  const { document, window, copies } = setup(
    t,
    queueRow('Daddy Issues', ['The Neighbourhood'])
  );

  click(document.querySelector('[data-testid="more-button"]'), window);
  let host = await openMenu(document, 'Daddy IssuesThe Neighbourhood');
  assert.equal(actionItems(document).length, 1);
  click(actionItems(document)[0], window);
  await tick();

  host.remove();
  await tick();
  document
    .querySelector('[data-encore-id="listRowTitle"]')
    .dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  host = await openMenu(document, 'Daddy IssuesThe Neighbourhood');

  assert.equal(actionItems(document).length, 1);
  click(actionItems(document)[0], window);
  await tick();
  assert.deepEqual(copies, [
    '@DeezerMusicBot Daddy Issues The Neighbourhood',
    '@DeezerMusicBot Daddy Issues The Neighbourhood',
  ]);
});

test('the player and track page menus resolve their track without row text', async (t) => {
  const { document, window, copies } = setup(
    t,
    `
      <div data-testid="now-playing-widget-v2" role="region">
        <button type="button" data-testid="more-button">…</button>
        <a data-testid="context-item-link" href="/album/1">Player Track</a>
        <span data-testid="now-playing-widget-v2-byline"><a href="/artist/1">Player Artist</a></span>
      </div>
      <div data-testid="track-page">
        <button type="button" data-testid="more-button">…</button>
        <div><div><h1>Page Track</h1><div><a href="/artist/2">Page Artist</a></div></div></div>
      </div>
    `
  );

  let hosts = [];
  click(document.querySelectorAll('[data-testid="more-button"]')[0], window);
  hosts.push(await openMenu(document, 'Player TrackPlayer Artist'));
  assert.equal(actionItems(document).length, 1);
  click(actionItems(document)[0], window);
  await tick();

  hosts.forEach((host) => host.remove());
  await tick();

  click(document.querySelectorAll('[data-testid="more-button"]')[1], window);
  await openMenu(document, 'Page TrackPage Artist');
  assert.equal(actionItems(document).length, 1);
  click(actionItems(document)[0], window);
  await tick();

  assert.deepEqual(copies, [
    '@DeezerMusicBot Player Track Player Artist',
    '@DeezerMusicBot Page Track Page Artist',
  ]);
});

test('clipboard APIs are tried in order and failures show an error', async (t) => {
  const fallbackWrites = [];
  const first = setup(t, trackRow({ title: 'Fallback', artists: ['Artist'] }), {
    clipboard: {
      writeText: (text) => {
        fallbackWrites.push(text);
        return Promise.resolve();
      },
    },
  });

  first.window.GM_setClipboard = () => {
    throw new Error('GM clipboard unavailable');
  };
  click(first.document.querySelector('[data-testid="more-button"]'), first.window);
  await openMenu(first.document, 'FallbackArtist');
  click(actionItems(first.document)[0], first.window);
  await tick();
  await tick();
  assert.deepEqual(fallbackWrites, ['@DeezerMusicBot Fallback Artist']);
  assert.equal(first.document.querySelector('[data-sdbc-toast]').textContent, 'Copied to clipboard');

  const second = setup(t, trackRow({ title: 'Failure', artists: ['Artist'] }));
  second.window.GM_setClipboard = () => {
    throw new Error('GM clipboard unavailable');
  };
  click(second.document.querySelector('[data-testid="more-button"]'), second.window);
  await openMenu(second.document, 'FailureArtist');
  click(actionItems(second.document)[0], second.window);
  await tick();
  await tick();
  const toast = second.document.querySelector('[data-sdbc-toast]');
  assert.equal(toast.textContent, 'Couldn’t copy. Try again.');
  assert.equal(toast.dataset.state, 'error');
});
