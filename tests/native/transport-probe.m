#import "host-transport.h"
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
#include <fcntl.h>
#include <poll.h>
#include <time.h>

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc < 5) return 64;
    NSString *mode = @(argv[1]), *socketPath = @(argv[2]);
    uid_t expectedUid = (uid_t)strtoul(argv[3], NULL, 10);
    SecRequirementRef requirement = GACreateRequirement(@(argv[4]));
    if (!requirement) return 64;
    umask(077);
    if ([mode isEqualToString:@"server"]) {
      int listener = GAListen(socketPath);
      if (listener < 0) { perror("listen"); return 65; }
      puts("ready"); fflush(stdout);
      struct pollfd p = { .fd = listener, .events = POLLIN };
      if (poll(&p, 1, 10000) <= 0) { close(listener); return 3; }
      int peer = accept(listener, NULL, NULL); close(listener);
      if (peer < 0) return 3;
      int yes = 1; setsockopt(peer, SOL_SOCKET, SO_NOSIGPIPE, &yes, sizeof(yes));
      fcntl(peer, F_SETFD, FD_CLOEXEC); fcntl(peer, F_SETFL, O_NONBLOCK);
      uint64_t deadline = GADeadline();
      BOOL accepted = NO;
      if (GAVerifyPeer(peer, expectedUid, requirement)) {
        NSDictionary *request = GAParseHostRequest(GAReadFrame(peer, deadline));
        if (request && GAVerifyPeer(peer, expectedUid, requirement) && clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW) < deadline) {
          puts("accepted"); fflush(stdout); accepted = YES;
          NSData *response = [NSJSONSerialization dataWithJSONObject:@{@"disposition": @"pending", @"peerUid": @(expectedUid)} options:0 error:NULL];
          GAWriteFrame(peer, response, deadline);
          // Keep the peer alive while the client verifies the response identity.
          struct pollfd closed = { .fd = peer, .events = POLLIN };
          if (poll(&closed, 1, 3000) > 0) { char byte; (void)recv(peer, &byte, 1, 0); }
        }
      }
      close(peer); CFRelease(requirement); return accepted ? 0 : 2;
    }
    if ((! [mode isEqualToString:@"client"] && ![mode isEqualToString:@"rawclient"]) || argc != 6) return 64;
    int fd = GAConnect(socketPath);
    if (fd < 0 || !GAVerifyPeer(fd, expectedUid, requirement)) { if (fd >= 0) close(fd); return 2; }
    uint64_t deadline = GADeadline();
    NSData *request = [NSData dataWithContentsOfFile:@(argv[5])];
    BOOL sent = [mode isEqualToString:@"rawclient"] ? send(fd, request.bytes, request.length, 0) == (ssize_t)request.length : GAWriteFrame(fd, request, deadline);
    NSData *response = sent ? GAReadFrame(fd, deadline) : nil;
    BOOL verified = response && GAVerifyPeer(fd, expectedUid, requirement);
    if (verified) { fwrite(response.bytes, 1, response.length, stdout); fputc('\n', stdout); }
    close(fd); CFRelease(requirement); return verified ? 0 : 2;
  }
}
