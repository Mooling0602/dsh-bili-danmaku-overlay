# Bilibili Live Danmaku Overlay

[简体中文](README.md) | English

[![dsh-badge](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![license-mit-badge](https://img.shields.io/github/license/Mooling0602/dsh-bili-danmaku-overlay?style=flat-square)](https://github.com/Mooling0602/dsh-bili-danmaku-overlay/blob/main/LICENSE)

Shows Bilibili live-room danmaku in a floating overlay inside the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web UI (`dsh web`). The overlay stays mounted across page changes, so you can watch a room while you work.

> [!TIP]
> This plugin is designed for the dsh web UI, but it also tries to support downstream projects that belong neither to [deepseek-ai](https://github.com/deepseek-ai) nor to dsh, such as [dsh-Go](https://github.com/ccch1mneyyy/dsh-Go).
>
> You can report compatibility problems with a project built on dsh, and the maintainer will improve the plugin whenever a fix works for both the official dsh and that project. The plugin makes no compatibility statement about any other project, so ignore any notice or warning on the subject if the plugin works there.

## Features

- Live danmaku with automatic reconnect, and a history fallback when the live socket is unavailable
- Multiple rooms at once, each in its own window
- A round Bilibili television entry that shows the overall state and the newest danmaku, and opens a menu that manages every room and reopens any room this browser has connected to before
- The ball menu detects the signed-in account's own live room and opens it with one click; the row offers the QR sign-in while no login works
- Windows are titled with the room's real title; double-click to rename one temporarily
- Resize a window from its bottom right corner, or minimize it to its title bar, or fold it back into the ball, none of which stops its stream
- A room that is not streaming shows "not live" first; press View danmaku to reveal the list and unlock the input
- Viewer count, danmaku sending, and a plugin settings page for every option

## Install

```bash
dsh plugin --profile web add github:Mooling0602/dsh-bili-danmaku-overlay
```

When you install through the graphical interface, you only need to enter `github:Mooling0602/dsh-bili-danmaku-overlay` and confirm it.

Restart dsh after installing. The package carries its own `cordis.patch.yml`, so dsh inserts the plugin into the bundle by itself. It also ships built JavaScript, so installation needs no compiler step.

Then click the small television overlay to use the plugin. The plugin settings page holds the finer preferences.

To uninstall:

```bash
dsh plugin --profile web remove dsh-bili-danmaku-overlay
```

## Credentials

> [!WARNING]
> The login is stored on the dsh host rather than in the browser.
>
> Use this plugin only on a dsh instance that belongs to you alone. If it does not, this plugin is not recommended.

There are two ways to sign in, and either one is enough. Scanning a QR code is the one to reach for.

The first is to scan a QR code from inside the plugin. When the plugin has no usable credential, the ball menu says so, and the notice it raises offers a scan. The login it obtains is stored in `~/.dsh/bili-danmaku-overlay/credential.json`, which is created readable only by you and is shared by every profile, so you scan once rather than once per profile. A scanned login renews itself, so you do not have to come back to it.

The second is to put `SESSDATA` and `bili_jct` in `~/.dsh/.credentials.yaml`, which you maintain.

```yaml
refs:
  BILIBILI_SESSDATA: <your SESSDATA>
  BILIBILI_JCT: <your bili_jct>
```

To get the values: log in to Bilibili in a browser, open developer tools, then Application, then Cookies for `https://www.bilibili.com`, and copy the two values.

Watching needs only `SESSDATA`. Sending danmaku also needs `bili_jct`.

> This credential is short lived and is not renewed, so it needs frequent attention. If you would rather not maintain it, scanning a QR code is less work.

`preferCustomCredential` decides which one wins when both exist. It defaults to true, so the credential you wrote by hand is used first and the scanned login is the fallback. Turn it off to prefer the scanned login, for example when the hand-written token belongs to an account you no longer want to use.

## Settings

Every option is editable on the plugin settings page and applies immediately.

| Option | Default | Description |
| --- | --- | --- |
| `defaultRoom` | empty | Room to open with; empty means type one each time |
| `autoConnect` | `false` | Connect to the default room on load |
| `historyLimit` | `200` | Rows kept in a window |
| `historyFetch` | `50` | Items fetched per history request |
| `pollMinMs` | `100` | Fastest history poll interval; the poller backs off above it on errors |
| `statsIntervalMs` | `60000` | Viewer-count refresh interval |
| `heartbeatMs` | `30000` | Upstream socket heartbeat |
| `showEnterMessages` | `true` | Show "entered the room" notices |
| `showSuperChat` | `true` | Show super chat messages |
| `requestTimeoutMs` | `12000` | Request timeout |
| `checkCredentialOnLoad` | `true` | Check the stored login on load and raise a notice when it is unusable. Takes effect only with `autoConnect` on |
| `preferCustomCredential` | `true` | Prefer the credential in dsh refs over the login obtained by scanning a QR code; the other is used when the preferred one is unusable |
| `showOwnRoom` | `true` | Show the detected own live room entry in the ball menu |

## Front-end settings

The Front-end settings block on the configuration page is stored in the browser only and never written to the dsh configuration. A slider takes effect immediately.

> [!IMPORTANT]
> These values are adjustable only from the official dsh web UI, through the controls that block shows.

| Option | Range | Default |
| --- | --- | --- |
| Ball diameter | 32-96px | 48px |
| Window zoom (DPI) | 50-300% | 100% |
| Window size | 240-720 by 180-760px | 320 by 300px |

A window is resized by dragging its bottom right corner. A minimized window is only its title bar, so its size is not adjustable.

The zoom changes the size of the text, spacing and buttons inside a danmaku window, and also the room list behind the floating ball, while leaving the window itself alone, so the two are adjusted separately. At 100% it follows the browser's own zoom for the page. A value far above or below the comfortable range is still accepted, and the settings row says so.

The reset button at the top right of the block restores the ball diameter, the window zoom and the window size. It stays disabled while nothing has been changed.

## Notes

- The number in a danmaku window's title bar is the real live viewer count.
- Hover the status dot in a window's top left corner to read the exact state: not live, connection failed, reading history danmaku, connected, or not connected. A room that is not live says "not live (viewing danmaku)" once its danmaku are revealed.
- If no history danmaku appear on the first connection to a room, try a manual refresh. A room that has not streamed for a long time and has no new danmaku may still say "the streamer is not live yet".

## Development

The sources are TypeScript. `index.js` and `client.js` are build output and are committed.

```bash
npm run build
npm run typecheck
```

Rebuild after editing `src/`. `client.js` reaches the page on a refresh; `index.js` is the Host half and needs `dsh` restarted.

Once the plugin starts publishing releases, the JavaScript files will leave the Git repository, and a prebuilt copy or a local build will be needed (your call how to arrange it).

## License

MIT

## Disclaimer

Every endpoint this plugin uses is a public endpoint of [Bilibili](https://www.bilibili.com), and the plugin collects nothing and uploads nothing to any additional server. If you find a security problem, report it in [Issues](https://github.com/Mooling0602/dsh-bili-danmaku-overlay/issues) or by the email address on the maintainer's GitHub profile, whichever fits.

This plugin **will not manage credentials for multiple accounts, to keep the abuse side of the industry from having an easy target**. Keep your own credentials safe while you use it, and if one leaks, sign the unexpected device out of the account.

Sending danmaku through the plugin is designed for a human user operating the graphical front end. Anyone who abuses it by attaching another plugin or external software, modifying the source, or loading custom code carries the consequences themselves, and the maintainer takes no responsibility for it.
