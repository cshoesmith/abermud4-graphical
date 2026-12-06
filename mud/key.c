/*
**  Keyboard input functions
*/

#include <stdlib.h>
#include <unistd.h>
#include <termios.h>
#include <sys/socket.h>
#include "kernel.h"
#include "key.h"
#include "bprintf.h"
#include "pflags.h"
#include "macros.h"
#include "gmcp.h"

static char *pr_bf;
static tcflag_t save_flag = 0;
static int save_valid = 0;
static int key_last_cr = 0;
static int telnet_inited = 0;
int key_echo = False;

#define HIST_MAX  50
#define HIST_LINE 256
static char hist_buf[HIST_MAX][HIST_LINE];
static int hist_count = 0;

static void hist_add(const char *cmd)
{
  const char *p = cmd;
  int i;

  if (!cmd || !*cmd)
    return;
  while (*p == ' ' || *p == '\t')
    p++;
  if (!*p)
    return;
  if (hist_count > 0 && strcmp(hist_buf[hist_count - 1], cmd) == 0)
    return;
  if (hist_count >= HIST_MAX) {
    for (i = 1; i < HIST_MAX; i++)
      strcpy(hist_buf[i - 1], hist_buf[i]);
    hist_count = HIST_MAX - 1;
  }
  strncpy(hist_buf[hist_count], cmd, HIST_LINE - 1);
  hist_buf[hist_count][HIST_LINE - 1] = '\0';
  hist_count++;
}

static void key_replace_line(int *len_cur, int len_max, const char *text)
{
  int tmp;
  int n;

  if (key_echo) {
    for (tmp = *len_cur; tmp > 0; tmp--)
      dcprnt("\b \b", stdout);
  }
  n = (int)strlen(text);
  if (n > len_max)
    n = len_max;
  memcpy(key_buff, text, (size_t)n);
  key_buff[n] = '\0';
  *len_cur = n;
  if (key_echo && n > 0)
    dcprnt(key_buff, stdout);
}

static int is_net_socket(void)
{
  struct sockaddr sa;
  socklen_t len = sizeof(sa);
  return (!isatty(fileno(stdin)) && getpeername(fileno(stdin), &sa, &len) == 0);
}

static void telnet_init_once(void)
{
  if (telnet_inited || !is_net_socket())
    return;
  telnet_inited = 1;
  /* RFC 854: Offer ECHO, SGA, and GMCP (option 201) telemetry */
  fputs("\377\373\001\377\373\003\377\373\311", stdout);
  fflush(stdout);
}

void keysetup()
{
  struct termios x;

  if (tcgetattr(fileno(stdin), &x) == 0) {
    save_flag = x.c_lflag;
    save_valid = 1;
    x.c_lflag &= ~(ECHO | ICANON);
    tcsetattr(fileno(stdin), TCSANOW, &x);
  }
}

void keysetback()
{
  struct termios x;

  if (save_valid && tcgetattr(fileno(stdin), &x) == 0) {
    x.c_lflag = save_flag;
    tcsetattr(fileno(stdin), TCSANOW, &x);
  }
}

int keyecho(int n)
{
  if (isatty(fileno(stdin)) || is_net_socket())
    return (key_echo = n);
  else {
    key_echo = False;
    return (True);
  }
}

void keyinit(void)
{
  telnet_init_once();
  keyecho (True);
}

char hilite[] = "\001A\033[36m\377";
char lolite[] = "\001A\033[37m\377";

static void key_prompt(void)
{
  dcprnt (hilite, stdout);
  dcprnt (pr_bf, stdout);
  dcprnt (lolite, stdout);
}

void key_reprint()
{
  int tmp;

  if (pr_due && key_mode) {
    tmp = snoopd;
    snoopd = 0;
    key_prompt();
    dcprnt(key_buff, stdout);
    fflush(stdout);
    snoopd = tmp;
  }
  pr_due = False;
}

void
key_input (char *ppt, int len_max)
{
  int len_cur, x, tmp;
  int use_hist = (iamon && key_echo && len_max >= 20);
  int hist_pos = hist_count;
  char hist_draft[HIST_LINE];

  hist_draft[0] = '\0';
  bflush();
  key_mode = True;
  pr_bf = ppt;
  key_prompt();
  key_buff[len_cur = 0] = '\0';

  while (1)
    {
      pr_due = False;
      fflush(stdout);

      if (feof(stdin))
	{
	  loseme();
	  exit(2);
	}

      switch (x = getchar()) {

      case EOF:
	loseme();
	exit(2);

      case 'H' & 0x1F:
      case 127:
	key_last_cr = 0;
	if (len_cur)
	  {
	    if (key_echo)
	      dcprnt("\b \b", stdout);
	    key_buff[--len_cur] = '\0';
	  }
	continue;

      /* SOCKET HACK: handle \r\n, \r\0 (RFC 854 telnet CR), and bare \n */
      case '\r':
	if (use_hist && key_buff[0] != '\0')
	  hist_add(key_buff);
	if (key_echo)
	  {
	    dcprnt("\n", stdout);
	    bflush();
	    fflush(stdout);
	  }
	key_mode = False;
	key_last_cr = 1;
	return;

      case '\n':
	if (key_last_cr)
	  {
	    key_last_cr = 0;
	    continue;
	  }
	if (use_hist && key_buff[0] != '\0')
	  hist_add(key_buff);
	if (key_echo)
	  {
	    dcprnt("\n", stdout);
	    bflush();
	    fflush(stdout);
	  }
	key_mode = False;
#ifdef FLUSH_INPUT		/* disables mouse/file buffered input */
	if (stdin->_cnt > FLUSH_INPUT)
	  stdin->_cnt = 0;
#endif
	return;

      case 'P' & 0x1F:
	key_last_cr = 0;
	if (use_hist && hist_count > 0 && hist_pos > 0)
	  {
	    if (hist_pos == hist_count)
	      {
		strncpy(hist_draft, key_buff, HIST_LINE - 1);
		hist_draft[HIST_LINE - 1] = '\0';
	      }
	    hist_pos--;
	    key_replace_line(&len_cur, len_max, hist_buf[hist_pos]);
	  }
	continue;

      case 'N' & 0x1F:
	key_last_cr = 0;
	if (use_hist && hist_pos < hist_count)
	  {
	    hist_pos++;
	    if (hist_pos == hist_count)
	      key_replace_line(&len_cur, len_max, hist_draft);
	    else
	      key_replace_line(&len_cur, len_max, hist_buf[hist_pos]);
	  }
	continue;

      case 27: /* ESC: ANSI/VT100 arrow keys (Up/Down command history) */
	key_last_cr = 0;
	{
	  int c1 = getchar();
	  int c2 = 0;
	  if (c1 == EOF)
	    {
	      loseme();
	      exit(2);
	    }
	  if (c1 == '[')
	    {
	      while ((c2 = getchar()) != EOF && !(c2 >= 0x40 && c2 <= 0x7E))
		;
	    }
	  else if (c1 == 'O')
	    {
	      c2 = getchar();
	    }
	  if (c2 == EOF)
	    {
	      loseme();
	      exit(2);
	    }
	  if (c2 == 'A' && use_hist && hist_count > 0 && hist_pos > 0)
	    {
	      if (hist_pos == hist_count)
		{
		  strncpy(hist_draft, key_buff, HIST_LINE - 1);
		  hist_draft[HIST_LINE - 1] = '\0';
		}
	      hist_pos--;
	      key_replace_line(&len_cur, len_max, hist_buf[hist_pos]);
	    }
	  else if (c2 == 'B' && use_hist && hist_pos < hist_count)
	    {
	      hist_pos++;
	      if (hist_pos == hist_count)
		key_replace_line(&len_cur, len_max, hist_draft);
	      else
		key_replace_line(&len_cur, len_max, hist_buf[hist_pos]);
	    }
	}
	continue;

      case 'R' & 0x1F:
	if (key_echo)
	  {
	    for (tmp = len_cur; tmp; tmp--)
	      dcprnt("\b \b", stdout);
	    dcprnt(key_buff, stdout);
	  }
	continue;

      case 'W' & 0x1F:
	while (len_cur && key_buff[len_cur - 1] == ' ')
	  {
	    if (key_echo)
	      dcprnt("\b \b", stdout);
	    key_buff[--len_cur] = '\0';
	  }
	while (len_cur && key_buff[len_cur - 1] != ' ')
	  {
	    if (key_echo)
	      dcprnt("\b \b", stdout);
	    key_buff[--len_cur] = '\0';
	  }
	continue;

      case 'U' & 0x1F:
	if (key_echo)
	  for (tmp = len_cur; tmp; tmp--)
	    dcprnt("\b \b", stdout);
	key_buff[len_cur = 0] = '\0';
	continue;

      case 255:
	/* RFC 854 Telnet IAC sequence handling */
	x = getchar();
	if (x == EOF)
	  {
	    loseme();
	    exit(2);
	  }
	if (x == 250) /* SB subnegotiation: skip until IAC SE (255 240) */
	  {
	    int prev = 0;
	    while ((x = getchar()) != EOF)
	      {
		if (prev == 255 && x == 240)
		  break;
		prev = x;
	      }
	    continue;
	  }
	if (x >= 251 && x <= 254) /* WILL / WONT / DO / DONT + option byte */
	  {
	    int opt = getchar();
	    if (x == 253 && opt == 201)
	      gmcp_enabled = 1;
	    else if (x == 254 && opt == 201)
	      gmcp_enabled = 0;
	    continue;
	  }
	if (x != 255)
	  continue;

      default:
	key_last_cr = 0;
	if (x < 32)
	  continue;

	if (len_cur < len_max)
	  {
	    key_buff[len_cur++] = x;
	    key_buff[len_cur] = '\0';
	    if (key_echo)
	      dcprnt(&key_buff[len_cur-1], stdout);
	  }
	else
	  dcprnt("\a", stdout);
      }
    }
}
