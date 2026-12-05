# AberMUD IV (4.100.4) — Linux Revival

A modern 64-bit Linux / WSL2 revival of **AberMUD v4.100.4** (Phoenix / Mycroft release), featuring the classic **port `6715`** Telnet daemon (`abermudd`), **33 zones**, **742 rooms**, **503 objects**, and **106 mobiles**.

---

## Original Authors & Credits

AberMUD was originally created in 1987–1988 at the University of Wales, Aberystwyth, and evolved through AberMUD IV by the following original authors and contributors (preserved from `DATA/info/credits` and `DATA/info/motd`):

- **Original Game System**: Alan Cox (*Anarchy*), Jim Finnis (*White*), Chris Samuel (*C Samuel*)
- **Original Scenario Design**: Richard Acott, Alan Cox, Jim Finnis, Leon Thrane
- **Unix Conversion**: Alan Cox
- **AberMUD IV Game System Rewrite**: Brian Preble (*Rassilon*), Dave Shewchun (*Anarchy II*)
- **Additional Contributions**:
  - **Rich Salz** (`rsalz@bbn.com`) — code revisions
  - **Charles Hannum** (*Mycroft The Electrifying*) — socket daemon (`abermudd`), performance improvements
  - **Jme** (`-jme`) — bug fixes
  - **Edheler** — minor code changes
  - **Daz**, **Lorry**, **Wraistlyn**, **Tbag**, **Mortis** — additional features and scenario work
  - **Robert Ash** — Honeywell system development assistance
  - **Atropos The Wanderer** — public relations and testing

*(Note: The 2026 Linux/WSL2 revival patches and helper scripts in this repository are maintained separately and are **not** credits to the original AberMUD release.)*

---

## Licensing & Copyright

- **Upstream AberMUD IV codebase & scenario**: Copyright © 1987–1990 Alan Cox, Richard Acott, Jim Finnis, Leon Thrane, and the AberMUD IV contributors listed above. Original AberMUD I–IV releases were distributed under the **AberMUD Conditions of Distribution** — freely distributable for **non-commercial** use with original copyright notices and credits intact, no warranty, and no commercial gain without permission from the original authors.
- **Portions of `blib.c`**: Copyright © 1987 Regents of the University of California (BSD license).
- **2026 Linux/WSL2 revival patches, build fixes, and helper scripts** (`start-server.sh`, `stop-server.sh`, modernization diffs): Copyright © 2026 cshoesmith.

See `LICENSE` for details.

---

## Quick Start (Linux / WSL2 Ubuntu)

### Prerequisites
- `gcc`, `make`, `awk`, and `libcrypt` (`libcrypt-dev` on Debian/Ubuntu)

### Build & Initialize
```bash
mkdir -p DATA/logs MSGS DESC SNOOP
make -f GNUmakefile all universe
```

### Start the Port 6715 Server
```bash
./start-server.sh
```
`start-server.sh` cleanly stops any previous sessions, refreshes `world_file` (preventing stale `"You're already on the system"` ghost slots), runs an initial world `reset` while preserving `DATA/player/user_file` and `DATA/player/uaf_rand`, and starts `abermudd` on TCP port `6715`.

To stop the server:
```bash
./stop-server.sh
```

### Connect
- **Telnet / MUD client** (Windows `telnet`, PuTTY, Mudlet, TinTin++, Linux `telnet`):
  ```bash
  telnet localhost 6715
  ```
- **Local play without the socket**:
  ```bash
  ./abermud
  ```
- Log in as `Root` on a fresh install to claim the built-in Arch-Wizard admin account (level `10001`), or pick any name to start as a mortal. (God-level `>= 68000` characters are intended to be promoted locally on the host by the server owner via `DATA/priv/prived` + `unveil` — see [WIZARD_GUIDE.md](WIZARD_GUIDE.md).)

---

## 2026 Linux/WSL2 Revival Changes
- Replaced obsolete `<sgtty.h>` with POSIX `<termios.h>` in `key.c`.
- Added RFC 854 Telnet negotiation (`IAC WILL ECHO`, `IAC WILL SGA`), full `IAC` option/subnegotiation parsing, proper Backspace erase (`\b \b`), and automatic hidden password prompts on socket connections.
- Added bash-style in-game command history (Up/Down arrows and `Ctrl+P`/`Ctrl+N`, 50-command ring buffer with draft preservation and editable recall, excluding passwords/menus) in `key.c`.
- Translated `\n` to `\r\n` automatically for socket output in `bprintf.c` (`kiputs`) so Windows `telnet` and strict Telnet clients render cleanly.
- Fixed `abermudd.c` for modern 64-bit Linux: `struct timeval` for `select()`, `setsid()` + `SIGHUP` ignore, `waitpid()`, and closing the listening socket in forked child processes so active sessions never block restarts.
- Fixed `generate.c` (`htonl()` byte order for `uaf_rand`, `shimge[4] = MAX_USERS` in `world_file`, and `static` buffer in `flags()`), `convertloc.c` string escaping, and GNU `awk` syntax across `*flag*.h.awk`.
- Replaced obsolete BSD APIs (`sys_errlist` → `strerror()`, `_doprnt` → `vfprintf()`, `errno.h`, standard `bsearch()`/`strcasecmp()`, and system `-lcrypt`).
