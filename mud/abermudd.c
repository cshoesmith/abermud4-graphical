/*
**  Accept connections to a socket and run a program using the socket
**  for I/O.
**
**  Another fine hack by Mycroft The Maintainer (Charles Hannum)
*/

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <time.h>
#include <errno.h>
#include <sys/ioctl.h>
#include <sys/types.h>
#include <sys/file.h>
#include <sys/time.h>
#include <signal.h>
#include <sys/wait.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <netdb.h>

#define	DEF_PORT	6715
#define	DEF_PROG	"Exec"
#define	EXEC_TRIES	6
#define	EXEC_DELAY	10
#define	MAX_CONNS	64
#define	LOGFILE		"DATA/logs/socket.log"

static volatile sig_atomic_t active_children = 0;

static void
reapchild(int sig)
{
  pid_t pid;
  (void)sig;
  while (1)
    {
      pid = waitpid(-1, NULL, WNOHANG);
      if (pid > 0)
        {
          if (active_children > 0)
            active_children--;
          continue;
        }
      if (pid == 0)
        return;
      if (errno == ECHILD)
        {
          active_children = 0;
          return;
        }
      if (errno == EINTR)
        continue;
      perror("waitpid()");
      return;
    }
}


int
main (int argc, char **argv)
{
  int s, ns, opt, rc, t;
  struct sockaddr_in name;
  char *host;
  struct hostent *hinfo;
  time_t now;
  int port;
  char *prog;

  argc--;

  if (argc)
    {
      prog = *++argv;
      argc--;
    }
  else
    prog = DEF_PROG;

  if (argc)
    {
      port = atoi(*++argv);
      argc--;
    }
  else
    port = DEF_PORT;

  printf ("Using port %d to run %s ...\n", port, prog);

  /* Who cares about children?  Let's kill 'em! */
  signal(SIGCHLD, reapchild);

  /* Create a socket */
  s = socket(AF_INET, SOCK_STREAM, 0);
  if (s == -1)
    {
      perror("socket()");
      exit(errno);
    }
#ifdef DEBUG
  printf("Socket %d, error %d\n",s,errno);
#endif

  /* Make it reusable */
  opt = 1;
  setsockopt (s, SOL_SOCKET, SO_REUSEADDR, (char *)&opt, sizeof(opt));

  /* Assign it to a port */
  name.sin_family = AF_INET;
  name.sin_addr.s_addr = INADDR_ANY;
  name.sin_port = htons(port);

  /* Bind it to the port */
  rc = bind(s, (struct sockaddr *) & name, sizeof(name));
  if (rc == -1)
    {
      perror("bind()");
      exit(errno);
    }

  /* Listen */
  rc = listen(s, 5);
  if (rc == -1)
    {
      perror("listen()");
      exit(errno);
    }

  /* Open the log file */
  t = open(LOGFILE, O_RDWR|O_CREAT|O_APPEND, 0644);
  if (t == -1)
    {
      perror("open(logfile)");
      exit(errno);
    }

  /* Redirect stdout and stderr to the log file */
  dup2(t, fileno(stdout));
  dup2(t, fileno(stderr));
  close(t);

  /* Put us in the background */
  switch (fork())
    {
    case -1 :
      perror("fork(server)");
      exit(errno);
    case 0 :
      break;
    default :
      now = time(NULL);
      printf("Server started at %.24s\n", ctime(&now));
      exit(0);
    }

  /* Get rid of our control terminal */
  setsid();
  signal(SIGHUP, SIG_IGN);
  t = open("/dev/tty", O_RDWR);
  if (t >= 0)
    {
      ioctl(t, TIOCNOTTY, 0);
      close(t);
    }

  /* Okay, I'm sick of <defunct> processes.  We're going to do something
     REALLY disgusting here. */

  /* Make the socket non-blocking so we won't hang inside the following loop */
  {
    int opt = 1;
    ioctl(s, FIONBIO, &opt);
  }

  /* Wait for connections */
  while (1)
    {
      socklen_t addrlen = sizeof(name);
      struct timeval timeout;
      fd_set fds;

      timeout.tv_sec = 15;
      timeout.tv_usec = 0;
      FD_ZERO(&fds);
      FD_SET(s, &fds);

    reselect:
      switch (select(s + 1, &fds, NULL, NULL, &timeout))
	{
	case -1 :
	  if (errno == EINTR)
	    goto reselect;
	  perror("select()");
	  exit(errno);
	case 0 :
	  reapchild(0);
	  continue;
	default :
	  do {
	    ns = accept(s, (struct sockaddr *)&name, &addrlen);
	  } while ((ns == -1) && (errno == EINTR));
	  if (ns == -1 && (errno == EWOULDBLOCK || errno == EAGAIN))
	    continue;
	  if (ns == -1)
	    {
	      perror("accept()");
	      exit(errno);
	    }
	}

      /* We want our new socket to do blocking I/O by default */
      {
	int opt = 0;
	ioctl(ns, FIONBIO, &opt);
      }

      /* I told you it was disgusting.  But it should reap all the <defunct>
	 processes every 15 seconds.  Trust me, it's worth it.  - Mycroft */

#ifdef DEBUG
      printf("New socket %d, error %d\n", ns, errno);
#endif

      /* Reap any exited children before checking concurrency limit */
      reapchild(0);

      /* Log numeric client IP directly (avoid blocking reverse-DNS lookups) */
      host = inet_ntoa(name.sin_addr);
      now = time(NULL);

      if (active_children >= MAX_CONNS)
	{
	  const char *busy = "Server is currently full. Please try again shortly.\r\n";
	  printf("rejected at %.24s from %s (max %d connections)\n", ctime(&now), host, MAX_CONNS);
	  fflush(stdout);
	  (void)write(ns, busy, strlen(busy));
	  close(ns);
	  continue;
	}

      printf("connect at %.24s from %s\n", ctime(&now), host);
      fflush(stdout);

      /* Fork a new process and hand off the socket */
      if ((rc = fork()) == -1)
	perror("fork(client)");
      else if (rc > 0)
	{
	  active_children++;
	}
      else
	{
	  int tries = EXEC_TRIES;

	  /* We care about children! */
	  signal(SIGCHLD, SIG_DFL);

	  /* Close listening socket so children never hold port 6715 open */
	  close(s);

	  /* Make the socket stdin, stdout, and stderr */
	  dup2(ns, fileno(stdin));
	  dup2(ns, fileno(stdout));
	  dup2(ns, fileno(stderr));
	  if (ns > 2)
	    close(ns);

	  while (tries--)
	    {
	      /* exec() a program using the socket for I/O */
	      execl(prog, prog, (char *)NULL);

	      /* Program didn't run; try again in a few seconds */
	      if (tries)
		{
		  printf("We are experiencing technical difficulties; please hold.  (%d)\n", tries);
		  fflush(stdout);
		  sleep(EXEC_DELAY);
		}
	    }

	  /* Couldn't run the program!  Oh well! */
	  printf("\nWe seem to be having trouble right now.\nTry again later.\n\n");
	  fflush(stdout);
	  exit(1);
	}

      /* Wait for another connection */
      close(ns);
    }
}
