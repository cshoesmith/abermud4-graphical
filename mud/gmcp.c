/*
**  Telnet GMCP (Option 201) real-time state telemetry for graphical clients.
**  Only emitted when the connecting client negotiates IAC DO 201;
**  completely invisible to classic Telnet clients.
*/

#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "kernel.h"
#include "macros.h"
#include "oflags.h"
#include "pflags.h"
#include "objects.h"
#include "mobiles.h"
#include "locations.h"
#include "loctable.h"
#include "support.h"
#include "objsys.h"
#include "blood.h"
#include "extra.h"
#include "weather.h"
#include "bprintf.h"
#include "zones.h"
#include "gmcp.h"

int gmcp_enabled = 0;

static char gmcp_buf[16384];
static char gmcp_last[16384];

static void json_append_str(char **p, char *end, const char *s)
{
  char *out = *p;
  if (!s) s = "";
  if (out < end) *out++ = '"';
  for (; *s && out < end - 6; s++) {
    unsigned char c = (unsigned char)*s;
    if (c == '"' || c == '\\') {
      *out++ = '\\';
      *out++ = (char)c;
    } else if (c == '\n') {
      *out++ = '\\';
      *out++ = 'n';
    } else if (c == '\r' || c == '\t') {
      *out++ = ' ';
    } else if (c >= 32 && c < 127) {
      *out++ = (char)c;
    }
  }
  if (out < end) *out++ = '"';
  *out = '\0';
  *p = out;
}

static void json_appendf(char **p, char *end, const char *fmt, ...)
{
  va_list ap;
  int n;
  size_t avail = (size_t)(end - *p);
  if (avail <= 1) return;
  va_start(ap, fmt);
  n = vsnprintf(*p, avail, fmt, ap);
  va_end(ap);
  if (n > 0) {
    if ((size_t)n >= avail)
      *p = end - 1;
    else
      *p += n;
  }
}

void gmcp_send_state(void)
{
  char *p = gmcp_buf;
  char *end = gmcp_buf + sizeof(gmcp_buf) - 1;
  char zname[64];
  char rkey[80];
  int zidx;
  int loc;
  int dark;
  int blind;
  int wpn;
  int atk;
  int armour = 0;
  int cth;
  int hp, maxhp;
  int opp;
  int w;
  const char *wname = "sunny";
  int i, first;

  if (!gmcp_enabled || !iamon || mynum < 0 || mynum >= MAX_CHARS) {
    gmcp_last[0] = '\0';
    return;
  }

  loc = ploc(mynum);
  dark = isdark() ? 1 : 0;
  blind = ptstflg(mynum, pfl(Blind)) ? 1 : 0;

  zidx = findzone(loc, zname);
  snprintf(rkey, sizeof(rkey), "%s%d", zname, zidx);
  lowercase(rkey);

  wpn = pwpn(mynum);
  atk = dambyitem(wpn);
  if (atk < 0) atk = 8;

  cth = 4 * plev(mynum) + 30;
  if (iscarrby(OBJ_HORSESHOE, mynum))
    cth += 13;

  for (i = 0; i < numobs; i++) {
    if (!otstbit(i, ofl(Destroyed)) && iswornby(i, mynum) && otstbit(i, ofl(Armour))) {
      armour += obyte(i, 1);
    }
  }

  hp = pstr(mynum);
  maxhp = (mynum < MAX_USERS) ? maxstrength(mynum) : hp;
  if (maxhp < 1) maxhp = 1;

  opp = pfighting(mynum);
  if (opp < 0 || opp >= MAX_CHARS || EMPTY(pname(opp)) || ploc(opp) != loc || pstr(opp) < 0) {
    opp = -1;
  }

  w = modifwthr(state(OBJ_WEATHER));
  switch (w) {
  case rainy:    wname = "rainy"; break;
  case stormy:   wname = "stormy"; break;
  case snowing:  wname = "snowing"; break;
  case blizzard: wname = "blizzard"; break;
  case hailing:  wname = "hailing"; break;
  default:       wname = "sunny"; break;
  }

  json_appendf(&p, end, "{\"room\":{\"id\":%d,\"key\":", loc);
  json_append_str(&p, end, rkey);
  json_appendf(&p, end, ",\"title\":");
  json_append_str(&p, end, exists(loc) ? sdesc(loc) : "Unknown");
  json_appendf(&p, end, ",\"dark\":%s,\"blind\":%s,\"peaceful\":%s,\"weather\":\"%s\",\"exits\":{",
               dark ? "true" : "false",
               blind ? "true" : "false",
               testpeace() ? "true" : "false",
               wname);
  {
    static const char *dir_names[6] = { "north", "east", "south", "west", "up", "down" };
    int secret_dest[6] = { 0, 0, 0, 0, 0, 0 };
    int is_wiz = (plev(mynum) >= LVL_WIZARD) ? 1 : 0;

    if (!dark && !blind && exists(loc)) {
      first = 1;
      for (i = 0; i < 6; i++) {
        int newch = getexit(loc, i);
        if (newch == 10200) {
          if (state(OBJ_PIT) == 0)
            newch = -162;
          else if (is_wiz)
            secret_dest[i] = -162;
        } else if (newch == 10000) {
          newch = -2445;
        } else if (newch == 10001) {
          newch = -2444;
        } else if (newch > 999 && newch < 2000) {
          int drnum = newch - 1000;
          int droff = drnum ^ 1;
          if (drnum >= 0 && drnum < numobs && droff >= 0 && droff < numobs) {
            if (state(drnum) == 0) {
              newch = oloc(droff);
            } else if (is_wiz && oloc(droff) < 0) {
              secret_dest[i] = oloc(droff);
            }
          }
        }
        if (newch == RM_OPERA8 && i == 0 && state(OBJ_RUBBLE) == 0) {
          if (is_wiz) secret_dest[i] = RM_OPERA8;
          newch = 0;
        }
        if (newch >= 0)
          continue;
        if (!first) json_appendf(&p, end, ",");
        first = 0;
        json_appendf(&p, end, "\"%s\":%d", dir_names[i], newch);
      }
    }
    json_appendf(&p, end, "},\"secretExits\":{");
    if (is_wiz && !dark && !blind && exists(loc)) {
      first = 1;
      for (i = 0; i < 6; i++) {
        if (secret_dest[i] >= 0) continue;
        if (!first) json_appendf(&p, end, ",");
        first = 0;
        json_appendf(&p, end, "\"%s\":%d", dir_names[i], secret_dest[i]);
      }
    }
    json_appendf(&p, end, "}}");
  }

  json_appendf(&p, end, ",\"vitals\":{\"name\":");
  json_append_str(&p, end, pname(mynum));
  json_appendf(&p, end, ",\"level\":%d,\"score\":%d,\"hp\":%d,\"maxHp\":%d,\"attack\":%d,\"hitChance\":%d,\"armour\":%d,\"weapon\":",
               plev(mynum), pscore(mynum), hp, maxhp, atk, cth, armour);
  if (wpn >= 0 && wpn < numobs)
    json_append_str(&p, end, oname(wpn));
  else
    json_appendf(&p, end, "null");

  json_appendf(&p, end, ",\"sitting\":%s,\"inCombat\":%s,\"opponent\":",
               psitting(mynum) ? "true" : "false",
               opp >= 0 ? "true" : "false");
  if (opp >= 0) {
    json_appendf(&p, end, "{\"slot\":%d,\"name\":", opp);
    json_append_str(&p, end, pname(opp));
    json_appendf(&p, end, ",\"hp\":%d,\"damage\":%d}", pstr(opp), opp >= MAX_USERS ? damof(opp) : 8);
  } else {
    json_appendf(&p, end, "null");
  }
  json_appendf(&p, end, "}");

  /* Room Objects */
  json_appendf(&p, end, ",\"objects\":[");
  if (!dark && !blind) {
    int is_wiz = (plev(mynum) >= LVL_WIZARD) ? 1 : 0;
    first = 1;
    for (i = 0; i < numobs; i++) {
      int destroyed = otstbit(i, ofl(Destroyed)) ? 1 : 0;
      int hidden_desc = (state(i) > 3 || EMPTY(olongt(i, state(i)))) ? 1 : 0;
      int invisible = (destroyed || hidden_desc) ? 1 : 0;
      if (i == OBJ_WEATHER || !ishere(i))
        continue;
      if (!is_wiz && invisible)
        continue;
      if (!first) json_appendf(&p, end, ",");
      first = 0;
      json_appendf(&p, end, "{\"id\":%d,\"name\":", i);
      json_append_str(&p, end, oname(i));
      json_appendf(&p, end, ",\"state\":%d,\"invisible\":%s,\"destroyed\":%s,\"fixed\":%s,\"weapon\":%s,\"armour\":%s,\"wearable\":%s,\"openable\":%s,\"food\":%s,\"lightable\":%s,\"lit\":%s,\"dmg\":%d,\"ac\":%d}",
                   state(i),
                   invisible ? "true" : "false",
                   destroyed ? "true" : "false",
                   oflannel(i) ? "true" : "false",
                   otstbit(i, ofl(Weapon)) ? "true" : "false",
                   otstbit(i, ofl(Armour)) ? "true" : "false",
                   otstbit(i, ofl(Wearable)) ? "true" : "false",
                   otstbit(i, ofl(Openable)) ? "true" : "false",
                   otstbit(i, ofl(Food)) ? "true" : "false",
                   otstbit(i, ofl(Lightable)) ? "true" : "false",
                   otstbit(i, ofl(Lit)) ? "true" : "false",
                   otstbit(i, ofl(Weapon)) ? (obyte(i, 0) + 8) : 0,
                   otstbit(i, ofl(Armour)) ? obyte(i, 1) : 0);
    }
  }
  json_appendf(&p, end, "]");

  /* Room Mobiles & Other Players */
  json_appendf(&p, end, ",\"mobs\":[");
  if (!dark && !blind) {
    first = 1;
    for (i = 0; i < numchars; i++) {
      if (i == mynum || EMPTY(pname(i)) || ploc(i) != loc || pstr(i) < 0)
        continue;
      if (!seeplayer(i))
        continue;
      if (!first) json_appendf(&p, end, ",");
      first = 0;
      {
        int aggro = 0;
        if (i >= MAX_USERS && !ptstflg(i, pfl(Possessed)) && !testpeace()) {
          int mlev = plev(i);
          int is_passive = (mlev >= -199 && mlev < -1);
          int pct = abs(mlev % 100);
          if (!is_passive && pct > 0) {
            aggro = 1;
            if (mlev >= -999 && mlev <= -900 && iscarrby(OBJ_CROSS, mynum))
              aggro = 0;
            if (i == MOB_YETI && ohany((1 << 13)) && pfighting(i) == -1)
              aggro = 0;
          }
        }
        json_appendf(&p, end, "{\"slot\":%d,\"name\":", i);
        json_append_str(&p, end, pname(i));
        json_appendf(&p, end, ",\"isMob\":%s,\"level\":%d,\"hp\":%d,\"fighting\":%s,\"aggressive\":%s}",
                     i >= MAX_USERS ? "true" : "false",
                     i < MAX_USERS ? plev(i) : 0,
                     pstr(i),
                     (pfighting(i) == mynum || opp == i) ? "true" : "false",
                     aggro ? "true" : "false");
      }
    }
  }
  json_appendf(&p, end, "]");

  /* Player Inventory */
  json_appendf(&p, end, ",\"inventory\":[");
  first = 1;
  for (i = 0; i < numobs; i++) {
    if (otstbit(i, ofl(Destroyed)) || !iscarrby(i, mynum))
      continue;
    if (!first) json_appendf(&p, end, ",");
    first = 0;
    json_appendf(&p, end, "{\"id\":%d,\"name\":", i);
    json_append_str(&p, end, oname(i));
    json_appendf(&p, end, ",\"wielded\":%s,\"worn\":%s,\"weapon\":%s,\"armour\":%s,\"wearable\":%s,\"food\":%s,\"dmg\":%d,\"ac\":%d}",
                 (wpn == i) ? "true" : "false",
                 iswornby(i, mynum) ? "true" : "false",
                 otstbit(i, ofl(Weapon)) ? "true" : "false",
                 otstbit(i, ofl(Armour)) ? "true" : "false",
                 otstbit(i, ofl(Wearable)) ? "true" : "false",
                 otstbit(i, ofl(Food)) ? "true" : "false",
                 otstbit(i, ofl(Weapon)) ? (obyte(i, 0) + 8) : 0,
                 otstbit(i, ofl(Armour)) ? obyte(i, 1) : 0);
  }
  json_appendf(&p, end, "]");

  /* Active Visible Users (respects seeplayer() invisibility rules) */
  json_appendf(&p, end, ",\"users\":[");
  {
    int is_wiz = (plev(mynum) >= LVL_WIZARD) ? 1 : 0;
    first = 1;
    for (i = 0; i < MAX_USERS; i++) {
      if (EMPTY(pname(i)) || !seeplayer(i))
        continue;
      if (!first) json_appendf(&p, end, ",");
      first = 0;
      json_appendf(&p, end, "{\"name\":");
      json_append_str(&p, end, pname(i));
      json_appendf(&p, end, ",\"self\":%s,\"invis\":%s,\"level\":%d",
                   (i == mynum) ? "true" : "false",
                   pvis(i) ? "true" : "false",
                   plev(i));
      if (is_wiz) {
        int uloc = ploc(i);
        char uzname[64];
        char urkey[80];
        int uzidx = findzone(uloc, uzname);
        snprintf(urkey, sizeof(urkey), "%s%d", uzname, uzidx);
        json_appendf(&p, end, ",\"room\":");
        json_append_str(&p, end, exists(uloc) ? sdesc(uloc) : "Unknown");
        json_appendf(&p, end, ",\"roomKey\":");
        json_append_str(&p, end, urkey);
      }
      json_appendf(&p, end, "}");
    }
  }
  json_appendf(&p, end, "]}");

  if (strcmp(gmcp_buf, gmcp_last) == 0)
    return;
  strcpy(gmcp_last, gmcp_buf);

  /* Send Telnet IAC SB 201 <json> IAC SE */
  fputs("\377\372\311", stdout);
  fputs(gmcp_buf, stdout);
  fputs("\377\360", stdout);
  fflush(stdout);
}
