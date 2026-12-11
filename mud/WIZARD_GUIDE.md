# AberMUD IV (4.100.4) — Wizard, Arch-Wizard & God Flags Guide

A practical reference and training manual for **PFLAGS**, **OFLAGS**, **LFLAGS**, **AFLAGS**, and administrative commands in AberMUD v4.100.4 — verified directly against the C source code (`levels.h`, `pflags.h`, `oflags.h`, `lflags.h`, `aflags.h`, `flags.c`, `parse.c`, `change.c`, `frob.c`).

---

## 1. Rank & Privilege Hierarchy

Levels are defined in `levels.h` and `DATA/system/levels`:

| Level Range | Tier | Constant | Key Capabilities |
| :--- | :--- | :--- | :--- |
| `0` | Guest | `LVL_GUEST` | Basic mortal play |
| `1` – `11` | Mortal (`Novice` → `Necromancer`) | `LVL_NOVICE` – `LVL_NECROMANCER` | Standard gameplay (`Necromancer` at `11` also unlocks `emote`) |
| `12` | Apprentice Wizard / Witch | `LVL_WIZARD` | Entry wizard tier (`help2` commands, `goto`, `in`, `where`, `lflags`, `set`, `snoop`, `reset`, `peace`, `wiz`, weather & spells, `wizlock`). Generic level — title cannot be customized. |
| `13` – `9999` | Full Wizard / Witch | `> LVL_WIZARD` | Each wizard typically gets a **unique level number** so they can hold a personal title in `DATA/player/titles` and travel messages in `DATA/player/promptlist`. |
| `10000` – `67999` | Arch-Wizard | `LVL_ARCHWIZARD` | Unlocks `help3` commands (`frob` mortals/wizards up to `< 10000`, `awiz`, `awizlock`, `echo`/`echoall`/`echoto`, `crash`, `spawn`, `pflags` viewing). Default `Root` is seeded at `10001`. |
| `68000+` | God | `LVL_GOD` | Unlocks `help4` commands (`pflags` editing without `PflagEdit`, `frob` to any level including Arch-Wizard/God, `change title` for anyone, `change passwd <user>`, `maxusers`, `shutdown`, snooping `NoSnoop`/private rooms, locating `Unlocatable` objects). |

### How the Server Owner Becomes God (`DATA/priv/prived` + `unveil`)

Instead of giving a public default account like `Root` God privileges, AberMUD IV uses a **host-controlled privilege file**:

1. Edit `DATA/priv/prived` on the server host (one character name per line).
   > **Security tip:** Remove the original 1990 names (`Fish`, `Lad`, `Bernie`, `Jaf`, `Hogan`) before opening port `6715` to untrusted players, and add only your own admin character name(s).
2. Log in normally with a character listed in `DATA/priv/prived`.
3. In-game, run:
   ```text
   unveil              # Grants PFL_PflagEdit (flag 2) and sets your level to 68000 (LVL_GOD)
   unveil 68001        # Same, setting a specific custom level number
   ```
   *(Implemented in `unveilcom()` in `parse.c`.)*

---

## 2. PFLAGS (Player Flags, `0`–`24`)

Player flags are stored as a bitmask in `uaf_rand` (`p_sex` field, saved on `save`/`quit`). Names and bit indices come from `DATA/system/pflags` (`pflags.h`).

> **Important:** The `pflags` command takes **numeric flag IDs**, not flag names!

### Syntax (`flags.c`)

```text
pflags <player>                     # List all active PFLAGS on <player> (anyone can view)
pflags <player> <bit>               # Check if flag <bit> is on/off (requires PflagEdit or God)
pflags <player> <bit> <0|1>         # Turn flag <bit> off (0) or on (1) (requires PflagEdit or God)
```

*(Note: `pflags` operates on **online** players; the target should `save` afterward to persist changes to `uaf_rand`.)*

### Complete PFLAG Reference

#### Administrative & Privilege Flags (Used When Training Wizards & Higher)

| Bit | Name | What It Does in Code |
| :---: | :--- | :--- |
| **`2`** | `PflagEdit` | Allows the player to modify PFLAGS on players via `pflags <player> <bit> <0\|1>` (`flags.c`). Normally restricted to Gods (`>= 68000`) or characters who ran `unveil`. **Grant carefully** — someone with `PflagEdit` can grant themselves other PFLAGS! |
| **`3`** | `Operator` | Required to use `raw <msg>` (`parse.c`), which broadcasts a `** SYSTEM : <msg>` alert with bell characters to every player online. |
| **`11`** | `Echo` | Allows using `echo`, `echoall`, and `echoto` (sending unattributed room/global text) even below `LVL_ARCHWIZARD` (`weather.c`). |
| **`13`** | `Emote` | Allows using `emote` / `emoteto` even below level `11` (`LVL_NECROMANCER`) (`weather.c`). |
| **`22`** | `ChangeTitle` | Allows a wizard (level `> 12`) to edit **their own** title in `DATA/player/titles` via `change title <me> <format>` (`change.c`). Example: `change title merlin %s the Wise` (`%s` is replaced by the character's name). |

#### Protection & Stealth Flags

| Bit | Name | What It Does in Code |
| :---: | :--- | :--- |
| **`1`** | `Unsummonable` | Prevents other wizards (below God/higher level checks) from summoning this player (`magic.c`). |
| **`6`** | `NoSnoop` | Blocks wizards/arch-wizards from using `snoop` on this player; only a God (`>= 68000`) can bypass it (`bprintf.c`). |
| **`12`** | `NoHassle` | Mobiles will not attack this player, and mortals/spells cannot attack or hassle them (`blood.c`, `magic.c`, `mobile.c`). Essential for wizards inspecting dangerous zones! |
| **`15`** | `Aloof` | Prevents mortals from targeting this player with social actions (`hug`, `slap`, `tickle`, etc.); toggled via `aloof` (`objsys.c`, `parse.c`). |
| **`23`** | `NoExorcise` | Listed in `pflags` (`23`) to protect a wizard from being `exorcise`d. |

#### Preferences, Visibility & Utility Flags

| Bit | Name | What It Does in Code |
| :---: | :--- | :--- |
| **`0`** | `Female` | Sex flag (`0` = Male, `1` = Female); controls pronouns and gendered titles (`support.c`, `uaf.c`). |
| **`5`** | `Color` | Enables ANSI color output; toggled in-game via `color` (`bprintf.c`, `parse.c`). Cleared on login for non-ANSI terminal safety (`mudprog.c`). |
| **`8`** | `Brief` | Suppresses long room descriptions when moving; toggled via `brief` (`parse.c`, `tk.c`). |
| **`9`** | `InvisStart` | For wizards (`>= 12`), automatically starts invisible on login; set/cleared by `invis`/`vis` (`magic.c`, `tk.c`). |
| **`10`** | `Quiet` | Hides bracketed `[ ... ]` system/wizard status messages; toggled via `quiet` (`parse.c`, `sendsys.c`). |
| **`24`** | `Glowing` | Makes the player emit light, illuminating `Dark` rooms for everyone present (`objsys.c`, `weather.c`). |

#### Combat, Moderation & Restriction Flags (Penalties / Curses / Special Modes)

| Bit | Name | What It Does in Code |
| :---: | :--- | :--- |
| **`4`** | `NoArms` | Prevents picking up objects, wielding weapons, or attacking (`blood.c`, `magic.c`, `objsys.c`). Useful as a temporary disciplinary flag or pacifist test mode. |
| **`7`** | `NoShout` | Blocks the player from using `shout` (`parse.c`, `sendsys.c`); also toggled via `noshout`. |
| **`16`** | `Blind` | Blinds the player (cannot see room descriptions, players, or objects); caused by `blind` spell or the Cat (`action.c`, `blood.c`, `bprintf.c`, `tk.c`). Cleared by `cure`. |
| **`17`** | `Deaf` | Prevents hearing `say`/`shout`/`tell` speech (`action.c`, `bprintf.c`, `sendsys.c`). Cleared by `cure`. |
| **`18`** | `Dumb` | Prevents speaking (`say`, `shout`, `tell`, `sing`) (`action.c`, `new2.c`, `sendsys.c`). Cleared by `cure`. |
| **`19`** | `Crippled` | Prevents moving between rooms (`action.c`, `new2.c`, `sendsys.c`). Cleared by `cure`. |
| **`20`** | `Assassin` | Special combat flag checked in `blood.c:151` affecting player-vs-player attacks. |
| **`21`** | `CannotMSG` | Prevents sending in-game `msg` / mail messages (`mail.c`). |

#### Internal Engine Flag (Do Not Set Manually)

| Bit | Name | What It Does in Code |
| :---: | :--- | :--- |
| **`14`** | `Possessed` | Set automatically when a wizard uses `alias` / `polymorph` to possess a mobile, marking them with `*` in `users` and preventing double-possession (`objsys.c`, `parse.c`, `mobile.c`). Do not set manually via `pflags`. |

---

## 3. Recommended PFLAG Loadouts for Training Staff

When promoting and training new staff, grant privileges incrementally:

### Stage 1: Apprentice Wizard (`level 12`)
- **Goal:** Learn navigation (`goto`, `in`, `where`, `lflags`, `zones`, `locations`), inspection (`stats`, `show`, `users`, `mwho`), and non-destructive world testing without risking mortals or breaking the game.
- **Recommended PFLAGS:**
  - `12` (`NoHassle`) — explore hostile areas safely while learning the map.
  - `1` (`Unsummonable`) — optional protection while testing.
- **Example (run as God):**
  ```text
  pflags <name> 12 1
  ```

### Stage 2: Full Wizard (`unique level 13`–`9999`, e.g. `200`)
- **Goal:** Customize identity/title, help players, run events, and maintain objects/mobs (`set`, `resurrect`, `reset`, `peace`, `heal`, `cure`).
- **Recommended PFLAGS:**
  - `12` (`NoHassle`)
  - `1` (`Unsummonable`)
  - `22` (`ChangeTitle`) — allows them to set their own title for their unique level number.
  - `13` (`Emote`) — already unlocked at level `>= 11`, safe to keep on.
  - `24` (`Glowing`) — optional convenience when inspecting `Dark` caves/dungeons.
- **Example:**
  ```text
  frob <name>             # Assign a unique unused level > 12 (e.g. 200)
  pflags <name> 12 1
  pflags <name> 1 1
  pflags <name> 22 1
  ```
  Then the wizard runs:
  ```text
  change title <name> %s the Apprentice of Flame
  save
  ```

### Stage 3: Arch-Wizard (`level 10000`–`67999`)
- **Goal:** Moderate the server, assist mortals, frob wizards, broadcast system notices, and supervise junior wizards.
- **Recommended PFLAGS:**
  - `12` (`NoHassle`), `1` (`Unsummonable`), `6` (`NoSnoop`), `22` (`ChangeTitle`), `23` (`NoExorcise`)
  - `3` (`Operator`) — grants `raw` system announcements.
  - `11` (`Echo`) — already unlocked at `>= 10000`.
  - *(Hold back `2` `PflagEdit` unless you explicitly trust them with full flag administration.)*

### Stage 4: God / Server Owner (`level 68000+` via `DATA/priv/prived` + `unveil`)
- **Goal:** Full system control (`pflags`, `frob` any level, `change title` / `change passwd` for anyone, `maxusers`, `shutdown`, `awizlock`).
- Has implicit bypass for `PflagEdit`, `ChangeTitle`, `NoSnoop`, `Private` rooms, and `Unlocatable` objects without needing every individual flag set.

---

## 4. OFLAGS (Object Flags, `0`–`16`) & the `set` Command

Wizards (`>= 12`) can inspect objects with `show <object>` / `objects` and modify live object state, bits (OFLAGS), bytes, or mobile stamina with `set` (`flags.c`):

```text
set <object> <state>              # Set object state (0 .. maxstate)
set <object> bit <bit>            # Inspect OFLAG bit (0..31)
set <object> bit <bit> <0|1>      # Clear (0) or set (1) OFLAG bit
set <object> byte <0|1>           # Inspect object byte 0 (weapon/armour value) or byte 1
set <object> byte <0|1> <0..255>  # Set object byte value
set <mobile> <stamina>            # Set a mobile's current stamina/HP
```

### Complete OFLAG Reference (`DATA/system/oflags` / `oflags.h`)

| Bit | Name | Effect |
| :---: | :--- | :--- |
| **`0`** | `Destroyed` | Object is destroyed/hidden (restored via `resurrect` or clearing bit `0`). |
| **`1`** | `Linked` | Paired with an adjacent object (e.g., two sides of a door, gate, or snow-cave hole); changing state flips its partner too. |
| **`2`** | `Openable` | Can be opened/closed (`open` / `close`). |
| **`3`** | `Lockable` | Can be locked/unlocked with a `Key` object (`lock` / `unlock`). |
| **`4`** | `Pushable` | Can be pushed/pulled (`push` / `pull` / `press`). |
| **`5`** | `PushToggle` | Pushing toggles the object's state back and forth. |
| **`6`** | `Food` | Can be eaten (`eat`) to restore strength. |
| **`7`** | `Armour` | Reduces incoming combat damage when worn (value in byte `0`). |
| **`8`** | `Wearable` | Can be worn (`wear` / `remove`). |
| **`9`** | `Lightable` | Can be lit (`light`) to turn on `Lit`. |
| **`10`** | `Extinguishable` | Can be extinguished (`unlight` / `extinguish`). |
| **`11`** | `Key` | Acts as a key for `Lockable` doors/containers. |
| **`12`** | `GetFlips` | Picking the object up flips its state to `0` (e.g., pulling a sword from stone). |
| **`13`** | `Lit` | Currently emitting light (illuminates `Dark` rooms and deters the Yeti). |
| **`14`** | `Container` | Can hold other items (`put <x> in <y>`, `look in <y>`, `empty <y>`). |
| **`15`** | `Weapon` | Can be wielded (`wield`) in combat; damage is `byte 0 + 8` (`blood.c:47`). |
| **`16`** | `Unlocatable` | Hidden from `where` / `objects` / `summon` for everyone below `LVL_GOD` (`68000`). |

---

## 5. LFLAGS (Location / Room Flags, `0`–`15`)

Room flags are compiled into `rooms.c` from `DATA/system/locations.[1-6]`. Wizards (`>= 12`) can inspect the current room's flags with `lflags` (`flags.c`).

*(Note: Bits `1` and `2` are intentionally blank/reserved in `DATA/system/lflags`.)*

| Bit | Name | Effect |
| :---: | :--- | :--- |
| **`0`** | `Death` | Instant death room for mortals (`tk.c`); mobiles will not wander in (`mobile.c`). |
| **`3`** | `NoSummon` | Blocks `summon` spells into or out of the room (`magic.c`). |
| **`4`** | `NoMobiles` | Wandering mobiles will not enter this room (`mobile.c`). |
| **`5`** | `NoMagic` | Blocks magic spells for mortals (`magic.c`). |
| **`6`** | `Peaceful` | Combat is disabled in this room (same effect as global `peace`) (`blood.c`). |
| **`7`** | `Soundproof` | Isolates sound/shouts from carrying into or out of the room. |
| **`8`** | `OnePerson` | Only one player may occupy the room at a time (`move.c`, `magic.c`). |
| **`9`** | `Party` | Allows anyone in the room to use `emote` / `emoteto` regardless of level (`weather.c`). |
| **`10`** | `Private` | Allows at most 2 people and blocks `snoop` by non-Gods (`bprintf.c`, `move.c`, `magic.c`). |
| **`11`** | `OnWater` | Water surface — requires a boat/raft to enter or carry items without sinking (`move.c`, `objsys.c`, `parse.c`). |
| **`12`** | `InWater` | Underwater / submerged room (`move.c`). |
| **`13`** | `Cold` | Freezing climate room (affects weather/cold checks in `weather.c`). |
| **`14`** | `Outdoors` | Exposed to weather (`sun`, `rain`, `storm`, `snow`, `hail`, `blizzard`) (`weather.c`). |
| **`15`** | `Dark` | Requires a `Lit` object or `Glowing` player to see (`weather.c`). |

---

## 6. AFLAGS (Action Flags, `0`–`3`)

Used in `DATA/system/actions` (`aflags.h`) to define social/emote actions (`hug`, `kiss`, `slap`, etc.):

| Bit | Constant | Meaning |
| :---: | :--- | :--- |
| **`0`** | `ACT_HOSTILE` | Action is hostile/aggressive. |
| **`1`** | `ACT_ALL` | Broadcasts to everyone in the room. |
| **`2`** | `ACT_TARGET` | Can take a target player/mobile. |
| **`3`** | `ACT_MESSAGE` | Accepts an accompanying text message. |

---

## 7. Quick Training Checklist & Safety Rules for New Wizards

1. **Combat spells kill mortals:** `missile`, `fireball`, `shock`, and `frost` are lethal to mortals — never cast them playfully on mortal players! Use `peace` to pause combat globally during testing or events.
2. **Don't give mortals free points or items:** Traditional AberMUD rule (see `DATA/info/bulletin`) — help stuck novices find their bearings, or recover items lost to a crash, rather than frobbing scores.
3. **Always `save` after PFLAG changes:** `pflags` edits live memory (`ublock`); the player must `save` (or `quit` cleanly) to persist the new PFLAGS to `DATA/player/uaf_rand`.
4. **Reset cooldown:** `reset` has a `60`-minute cooldown (`RESET_TIME` in `kernel.h`).
5. **Respect privacy:** Never `snoop` players in `Private` rooms or players with `NoSnoop` unless investigating abuse.
6. **Stuck/ghost sessions:** Use `exorcise <player>` to remove a disconnected ghost slot cleanly (`zap` deletes the character's persona — use with extreme caution!).
7. **Useful inspection commands for training:**
   - `help` / `help <command>` — built-in command reference (`help1`–`help4` + `fullhelp`)
   - `users` / `who` / `mwho` — online players, locations, and mobiles
   - `stats <player>` — level, score, stamina, and status
   - `pflags <player>` — active PFLAGS
   - `lflags` — current room's LFLAGS
   - `show <object>` / `where <name>` — inspect object flags/state or locate anything
   - `zones` / `locations <zone>` — browse the 33 zones and 742 rooms

---

## 8. Graphical Web Client Privileges by Rank

The graphical client (`web/public/app.js`) mirrors classic AberMUD IV information boundaries using real-time GMCP telemetry (`gmcp.c`):

| Feature | Mortal (`0–11`) | Wizard (`12–9999`) | Arch-Wizard (`10000–67999`) | God (`68000+`) |
| :--- | :--- | :--- | :--- | :--- |
| **In-Room Player Sprite** | Adventurer silhouette coloured by level tier (6 tiers) | Radiant Gold **Wizard sprite** (hat, robes, orb staff) | Celestial Cyan-Gold **Wizard sprite + dashed halo** | Solar White-Gold **Wizard sprite + solid halo** |
| **Active Users Popout (`user` / `users`)** | Player names + level colour dot/star | Names + **current room title & zone key** (`START1`) | Same as Wizard | Same as Wizard |
| **Objects in Room** | Visible objects only (sprite + name + `LIT`) | Also sees **invisible & destroyed objects** (`INVIS` / `INVIS · --`, violet dashed outline) | Same as Wizard | Same as Wizard |
| **Item `ATK` / `AC` Stats** | Hidden (only `(wielded)` / `(worn)` & point value) | Shown in **Inventory** & **Inspect Card** | Same as Wizard | Same as Wizard |
| **Combat Spell Buttons** | `Missile`, `Fireball`, `Shock`, `Frost` (★ if catalyst carried, disabled if HP < 10 or `NoMagic`), PvP `Cripple`/`Blind`, `Potion` | Same + **`Zap`** & **`Heal`** (100% cast rate, ignores `NoMagic` & HP floor) | Same as Wizard | Same as Wizard |
| **Interactive `? Help` / `✦ WizHelp`** | `? Help` (`help1` general commands) | `? Help` + **`✦ WizHelp`** (`help2` Wizard commands) | Same + **`help3` Arch-Wizard Commands** | Same + **`help4` God Commands** |
| **🎭 Mask Debug Overlay (`Ctrl+Shift+M`)** | Hidden | Hidden | **Enabled** (live mask overlay, 10% grid, `x%/y%` cursor, weather preview) | **Enabled** |
