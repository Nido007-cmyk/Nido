> **Language:** English · [Español](es/USB_SETUP.md)

# NIDO over USB: a phone that never goes online

A computer downloads the models and packs you pick, checks each one and sends
them to the phone over a cable. NIDO checks them again, puts them away and
opens ready to use. The phone needs no internet at any point.

It also helps when a big model would take too long over the phone's connection.
Run it again whenever you want to add something.

## What you need

- A phone with **Android 11 or later**. NIDO refuses USB files on older
  versions, where other apps could write to its folder.
- NIDO **0.1.157 or later**. The program can install it for you.
- A computer with [Node](https://nodejs.org) 22.18 or later, `adb` and `curl`
  (Windows 10, macOS and most Linux systems already have `curl`):

  | System | adb |
  |---|---|
  | Windows | `winget install Google.PlatformTools` |
  | macOS | `brew install android-platform-tools` |
  | Debian, Ubuntu | `sudo apt install adb` |
  | Fedora | `sudo dnf install android-tools` |

- This repository, cloned or downloaded as a ZIP. `npm install` isn't needed.
- A USB cable that carries data.

## Run it

```bash
node scripts/usb-setup.mjs     # or: make usb
```

It speaks Spanish, English and Portuguese, and asks about everything: which
phone, whether to install NIDO, what to send. Press Enter for what it
recommends for that phone. Nothing is downloaded or sent until you say yes.

When NIDO opens on the phone, unlock it and leave it on screen until the
computer says it's done. You can then turn USB debugging off again.

## Without questions

```bash
node scripts/usb-setup.mjs --list                 # what can be sent
node scripts/usb-setup.mjs --yes --language en    # everything recommended
node scripts/usb-setup.mjs --yes --language en \
    --add qwen2.5-1.5b-instruct-q4km --add map-tucson
```

`--install` puts the latest published NIDO on the phone first and `--apk <file>`
one of your own. `--serial <id>` picks a phone and `--downloads <folder>` says
where to keep the files (`nido-usb` in your home folder if you don't).

## How it's checked

- The computer checks the SHA-256 of every file against NIDO's catalogue.
- The phone trusts none of that: it accepts only files its own signed catalogue
  lists, with that exact size, and checks the SHA-256 again while copying. A
  damaged file is deleted and named on screen.
- The list of what was sent goes last, so NIDO never starts on half a transfer.
  If the phone turns off midway, it carries on the next time you open NIDO.
- Your chats, memory and settings aren't read, sent or deleted. NIDO's language
  and answer model change to the ones picked on the computer.

The files wait in `Android/data/team.nido.app/files/usb-import/` and are removed
as they are put away. Only models, packs and maps from NIDO's catalogue get in.

Adapted from BOAR's USB setup (MIT).
