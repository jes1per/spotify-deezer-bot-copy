# Spotify → Deezer Bot Copy

A Tampermonkey userscript that adds **Copy to Deezer bot** to Spotify's track menu. It copies a ready-to-paste Telegram command:

```text
@DeezerMusicBot <song title> <artist names>
```

> [!WARNING]
> **AI-written code — use at your own risk.** The userscript, tests, and documentation in this project were written by AI and may contain bugs, security issues, or unexpected behavior. Review the source and permissions before installing or updating, and use it at your own risk. This project is not affiliated with Spotify, Deezer, Telegram, or Tampermonkey.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in a browser that supports it.
2. Open the raw userscript URL and approve the installation:

   **https://raw.githubusercontent.com/jes1per/spotify-deezer-bot-copy/main/spotify-deezer-bot-copy.user.js**

   You can also copy that link into Tampermonkey's dashboard using **Utilities → Import from URL**.
3. If you used an older version of this script that added buttons beside **Add to Liked Songs**, disable or remove it so it does not interfere with this version.
4. Open [Spotify Web Player](https://open.spotify.com/) and refresh the page.

Tampermonkey may check the same URL for updates. The `@downloadURL` and `@updateURL` metadata point to this file, so future pushes to `main` can be picked up as updates.

## Use

1. Right-click a track, or open its **…** menu. The **…** button in a track list, the player, and a supported track page can be used.
2. Choose **Copy to Deezer bot**, near the bottom of the menu.
3. The command is now on your clipboard. Paste it into Telegram and send it yourself.

The script only copies text. It does **not** send the message, open Telegram, download music, or make network requests.

The command uses comma-separated artist names, for example:

```text
@DeezerMusicBot Wild Ones (feat. Sia) Flo Rida, Sia
```

## What changed from the old script

The previous version injected buttons next to **Add to Liked Songs** and watched every track row. This version:

- puts one action in Spotify's track menu instead of adding buttons throughout the page;
- reads the track from the row, player, or track page that opened the menu;
- inserts only into the root track menu, not its submenus;
- supports arrow-key navigation between Spotify's menu items and the added action;
- shows a short **Copied to clipboard** confirmation, or an error if copying fails;
- stops inserting an action when the track or menu cannot be identified safely.

## Supported menus and limitations

- The script targets the Spotify Web Player at `https://open.spotify.com/*`. It does not target the desktop or mobile apps.
- Track-list rows, the now-playing player, and track pages are supported where Spotify exposes the title and artist elements the script expects.
- Menus for playlists, albums, podcasts, column headers, and other non-track items are ignored.
- Spotify can change its page structure or menu behavior at any time. That can break the script or cause the action to stop appearing until the script is updated.
- Automated tests use synthetic DOM fixtures and sanitized structural checks. The update has not been verified by a human in a live Spotify session, so try it in your browser before relying on it.
- The menu action is inserted into the page DOM, while keyboard navigation is handled with an additional DOM event handler. Normal arrow-key use is covered by tests, but assistive-technology behavior in the live player is not guaranteed.

If the action is missing, confirm you right-clicked a track (not a playlist or album), reload Spotify, and check that Tampermonkey is enabled for the site. If it still fails, Spotify's markup has likely changed.

## Permissions and privacy

The userscript requests only:

- `@match https://open.spotify.com/*` — so it runs on Spotify Web Player.
- `@grant GM_setClipboard` — so it can put the command on your clipboard.

It reads the visible title and artist text near the menu you opened and uses it locally to build the command. It does not collect analytics, contact a server, or send your listening data anywhere. The browser or another extension may still handle clipboard contents according to its own privacy policy.

## Development

Requires Node.js 18 or newer.

```bash
npm install
npm test
```

The test suite uses jsdom with small, hand-written menu and track fixtures. The full Spotify page capture used as a reference during development is intentionally excluded by `.gitignore` and is **not** part of this repository.

Repository layout:

```text
spotify-deezer-bot-copy.user.js   Tampermonkey userscript
test/userscript.test.js           Automated behavior tests
README.md                         Documentation
LICENSE                           MIT license
```

## License

[MIT](LICENSE) © 2026 jes1per

See the AI disclaimer at the top of this document before installing or using the project.
