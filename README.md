# Spotify → Deezer Bot Copy

A Tampermonkey userscript that adds **Copy to Deezer bot** to Spotify's track menu. It copies a ready-to-paste Telegram command:

```text
@DeezerMusicBot <song title> <artist names>
```

> [!WARNING]
> **AI-written code — use at your own risk.** The userscript, tests, and documentation in this project were written by AI and may contain bugs, security issues, or unexpected behavior. Review the source and permissions before installing or updating, and use it at your own risk. This project is not affiliated with Spotify, Deezer, Telegram, or Tampermonkey.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in a browser that supports it.
2. Open the [userscript installation link](https://raw.githubusercontent.com/jes1per/spotify-deezer-bot-copy/main/spotify-deezer-bot-copy.user.js) and approve the installation. You can also copy that link into Tampermonkey's dashboard using **Utilities → Import from URL**.
3. Open [Spotify Web Player](https://open.spotify.com/) and refresh the page.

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

## Supported menus and limitations

- The script targets the Spotify Web Player at `https://open.spotify.com/*`. It does not target the desktop or mobile apps.
- Track-list rows, the now-playing player, and track pages are supported where Spotify exposes the title and artist elements the script expects.
- Menus for playlists, albums, podcasts, column headers, and other non-track items are ignored.
- Spotify can change its page structure or menu behavior at any time. That can break the script or cause the action to stop appearing until the script is updated.

If the action is missing, confirm you right-clicked a track (not a playlist or album), reload Spotify, and check that Tampermonkey is enabled for the site. If it still fails, Spotify's markup has likely changed.

## Permissions and privacy

The userscript requests only:

- `@match https://open.spotify.com/*` — so it runs on Spotify Web Player.
- `@grant GM_setClipboard` — so it can put the command on your clipboard.

It reads the visible title and artist text near the menu you opened and uses it locally to build the command. It does not collect analytics, contact a server, or send your listening data anywhere. The browser or another extension may still handle clipboard contents according to its own privacy policy.

## License

[MIT](LICENSE) © 2026 jes1per

See the AI disclaimer at the top of this document before installing or using the project.
