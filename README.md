# Offshore

**An ad-free home screen for Amazon Fire TV.**

[![Licence: GPL v3](https://img.shields.io/badge/licence-GPLv3-blue.svg)](LICENSE)
[![Fire OS 7 and 8](https://img.shields.io/badge/Fire%20OS-7%20%7C%208-orange.svg)](#requirements)
[![Latest release](https://img.shields.io/badge/release-0.19-brightgreen.svg)](https://offshoreupdates-web.github.io/offshore-tv/latest.json)

![Offshore's home screen: apps in one row over a beach photo, with the time, weather, tides and forecast](docs/screenshots/home.jpg)

Fire TV's own home screen is built to sell: sponsored rows, autoplaying trailers, "recommended for you". Offshore
replaces it with a quiet one. Your apps in one row, a photo or slow video behind them, the weather, and the controls
you use most one press away. No ads, no account, no tracking.

The Amazon home screen stays installed underneath. Turn Offshore off and the TV is exactly as it was.

| | |
|---|---|
| ![Keep watching row over the Plex tile](docs/screenshots/keep-watching.jpg) | ![Screensaver with clock, forecast, markets and a weather warning](docs/screenshots/screensaver.jpg) |
| **Keep watching** shows what you were watching in the app you're on. | **The screensaver** is a smart mirror you lay out yourself. |
| ![Settings list](docs/screenshots/settings.jpg) | ![Live video: the Underwater & sea life sets, with a coral reef video playing behind the list](docs/screenshots/backgrounds.jpg) |
| **Settings** explain every option on screen. | **Live video**: 66 sets of free, credited videos, or any YouTube video. |
| ![Welcome screen](docs/screenshots/welcome.jpg) | ![Notifications & System panel](docs/screenshots/system.jpg) |
| **Setup** takes about two minutes and can be skipped. | **Notifications & System** for the TV's details. |

## Features

**Home screen**
- Apps in one row, most used first. Move, pin, hide or uninstall them from the remote; new apps get a tile automatically.
- Seven ready-made layouts (Offshore, Mirrored, Game day, Clean, Big & clear, Apps only, Cinema). Panels resize so nothing overlaps. Save your own with a name.
- Design on your phone: open the address the TV shows and drag the clock, apps, bar and screensaver items anywhere on a picture of your TV, change sizes, colours, font and glass, and the TV follows as you go.
- **Keep watching**: the show or film you were in and how far you got, for any app that reports playback to Android
  (Netflix, YouTube, Prime Video, Disney+, Plex, Fox One and others). Link a Plex account for Plex's own list; Plex's
  code sign-in means Offshore never sees your password.
- Weather from the National Weather Service: today, the next 12 hours, a 7-day forecast, air quality (EPA AirNow) and
  beach conditions (NOAA tides, waves, water temperature; EPA UV index). US only.

**Backgrounds**
- 41 photo sets from Wikimedia Commons, NASA, The Met, the Art Institute of Chicago and the Library of Congress, plus
  search across all five. Photos follow the time of day.
- 66 live video sets in 14 groups: beaches, underwater, wildlife, nature, weather, sky, cities, an aerial world tour,
  national parks, scenic drives and trains, sports, cozy, abstract and art, and holidays. Hand-picked Creative Commons
  clips from YouTube (saved on the TV, 1080p or 4K) with Wikimedia Commons and NASA clips that stream. Two sets choose
  themselves: **Today's weather** follows the forecast, **Holidays & seasons** the calendar. **Near you** finds
  Creative Commons videos of the TV's own town.
- Any YouTube video as a background: search on the TV or paste a link, pick where it starts and how long it runs (up to
  30 minutes in 1080p, 10 in 4K when the TV is set to 4K), and whether its sound comes too (quiet, and silent while
  music plays). It's saved on the TV. Uses [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor).
  Downloading from YouTube is against its terms of service; it's each user's choice.
- Your own photos and videos from a phone or a network folder (SMB or NFS).
- Every photo and clip is credited on screen with its author and licence.

**Alerts and information**
- Life-threatening weather warnings and emergency alerts (AMBER, evacuation, shelter in place) appear over any app,
  with a sound. Other warnings show on the home screen and screensaver.
- Score alerts: when your team scores, a small card shows the new score in a corner, even while you watch something else, without taking the remote or making a sound.
- Screensaver: clock, forecast, your teams, markets, news headlines and your calendar. Its Settings page shows it live; switch each item on or off, or edit it right on the screen: pick an item with the remote, then move it, resize it or hide it.
- Calendars from Google, iCloud, Outlook and others: open the address the TV shows on your phone, enter the code,
  paste the calendar link.
- Trackers on the home screen: your teams (MLB, NHL and ESPN's public scoreboards), a RedZone-style Live now, the
  lottery (Powerball, Mega Millions and state games) and countdowns to events, in the style you choose.

**Tools on the bottom bar**
- Now playing for any music app, with album art and the audio output (HDMI, soundbar, Bluetooth).
- Bluetooth, Wi-Fi, a sleep timer, screen mirroring, and receiving files from phones over LocalSend.
- Files: browse the TV, USB drives and network folders; open, rename, copy, move and delete.
- Live TV from your own M3U playlist (played in VLC), with a cable-style guide, a live preview of the channel you're on and channel search; internet radio from Radio Browser, local stations first.
- Task manager: memory, storage, recent apps, and uninstall by size and last use.

**Settings**
- 15 folders, every option explained on screen, optional PIN.
- Settings back up on the TV and restore after a reinstall.
- Updates check the official release only, on a schedule you set, and show the release notes first.

## Requirements

- A Fire TV device on Fire OS 7 or 8. Tested on the Fire TV Cube (3rd gen) and the Fire TV Stick 4K Max (2nd gen).
- Fire TV devices on Vega OS can't install apps from outside Amazon's store, so Offshore can't run on them.
  Settings › My Fire TV › About shows which you have.
- A computer, once, to grant the permissions Fire OS has no screen for (see step 3 below).

## Installing

1. On the TV: Settings › My Fire TV › Developer options › ADB debugging: On. Note the TV's IP address
   (Settings › My Fire TV › About › Network).
2. Download the APK linked as `apk` in the [release feed](https://offshoreupdates-web.github.io/offshore-tv/latest.json),
   then install it with adb (from Android's platform-tools):
   ```
   adb connect <TV address>:5555
   adb install offshore-<version>.apk
   ```
3. Turn on the Home button, music controls, app usage and the developer access switch:
   ```
   pwsh -File tools/setup_tv.ps1 -Ip <TV address>:5555
   ```
   It prints each setting's state. `-Undo` turns them all off again.

After that, Offshore checks the release feed for updates. A download installs only if its SHA-256 matches the feed and
it's signed with the same key as the installed app, and only after you press Install.

## Building

Needs PowerShell (Windows PowerShell, or PowerShell 7 on Linux and macOS). No Android Studio or Gradle.

```
pwsh -File tools/setup_toolchain.ps1
pwsh -File launcher/android/build.ps1 -VersionCode 1 -VersionName 0.1
```

The first script downloads the JDK, Android's build tools and the libraries from their official sources and checks
each one's hash. The second builds `apks/offshore-0.1.apk`, signed with a test key unless a release key is set up (see
`build.ps1`). On Windows, use `powershell -ExecutionPolicy Bypass -File` with backslashes.

To work on the interface without a TV:

```
pwsh -File tools/serve_preview.ps1
```

Then open http://localhost:8765/?tv=example. Arrow keys, Enter and Esc stand in for the remote.

### Code layout

```
launcher/android/   the Android app (Java): WebView host, Home-button service, LocalSend, network folders, updates
launcher/web/src/   the interface: shell.html, css/ and js/, joined in order by tools/assemble_web.ps1
launcher/web/img/   built-in background photos (credits in img/CREDITS.txt)
tools/              build, preview, setup and release scripts
config/             example.json, a sample per-TV config
```

The JavaScript parts share one scope, as if they were one script.

## Privacy and security

- No account, no analytics, no ads. Settings stay on the TV.
- Every outside service is named in the app and in [CREDITS.md](CREDITS.md), and most can be turned off.
- Web requests go over HTTPS to the services named in the code, plus the calendars, playlists and network folders you
  add. The one plain-HTTP case is radio stations that only stream unencrypted, which the app relays to itself on the TV.
- Permissions that change security settings are never granted automatically; you grant them from a computer.

Details and how to report a problem: [SECURITY.md](SECURITY.md).

## Contributing

Bug reports, ideas and pull requests are welcome. Every change is reviewed before it's merged, and only releases
signed with the project's key reach TVs: Fire OS installs an update only when it's signed with the same key as the
installed app, and that key is not in this repository.

Before opening a pull request, build it, try it in the preview, and keep personal details (addresses, tokens, your
own TV's config) out of commits.

## Licence

[GNU General Public License v3](LICENSE). The libraries Offshore includes (GPLv3, Apache 2.0, MIT, MPL 2.0, BSD,
the Bouncy Castle licence, and GPLv2 with the Classpath Exception) are listed with their full texts in
[launcher/web/licenses/THIRD-PARTY-NOTICES.txt](launcher/web/licenses/THIRD-PARTY-NOTICES.txt), which also ships in
the app. Credits for photos, videos and data: [CREDITS.md](CREDITS.md).
