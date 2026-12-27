#import "host-transport.h"
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <time.h>

static NSData *GAJSON(id value) { return [NSJSONSerialization dataWithJSONObject:value options:0 error:NULL]; }
int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc != 4) return 64;
    char *end = NULL;
    unsigned long uidValue = strtoul(argv[2], &end, 10);
    if (!end || *end || uidValue == 0 || uidValue > UINT32_MAX) return 64;
    uid_t uid = (uid_t)uidValue;
    SecRequirementRef requirement = GACreateRequirement(@(argv[3]));
    if (!requirement) return 64;
    signal(SIGPIPE, SIG_IGN); umask(077);
    if (fcntl(STDIN_FILENO, F_SETFL, O_NONBLOCK) < 0 || fcntl(STDOUT_FILENO, F_SETFL, O_NONBLOCK) < 0) return 66;
    int listener = GAListen(@(argv[1]));
    if (listener < 0) return 65;
    if (!GAWriteFrame(STDOUT_FILENO, GAJSON(@{@"type": @"ready"}), GADeadline())) return 66;
    for (;;) {
      @autoreleasepool {
        struct pollfd waiting[2] = {{ .fd = listener, .events = POLLIN }, { .fd = STDIN_FILENO, .events = POLLIN }};
        int n = poll(waiting, 2, 30000);
        if (n < 0) return 66;
        if (waiting[1].revents) return 66; // Parent closed or sent unsolicited data.
        if (!(waiting[0].revents & POLLIN)) continue;
        int peer = accept(listener, NULL, NULL);
        if (peer < 0) continue;
        if (fcntl(peer, F_SETFD, FD_CLOEXEC) < 0 || fcntl(peer, F_SETFL, O_NONBLOCK) < 0) { close(peer); continue; }
        uint64_t deadline = GADeadline();
        if (!GAVerifyPeer(peer, uid, requirement)) { close(peer); continue; }
        NSDictionary *request = GAParseHostRequest(GAReadFrame(peer, deadline));
        if (!request || !GAVerifyPeer(peer, uid, requirement) || clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW) >= deadline) { close(peer); continue; }
        NSString *requestId = NSUUID.UUID.UUIDString;
        NSDictionary *envelope = @{@"type": @"request", @"requestId": requestId, @"peerUid": @(uid), @"deadlineMs": @(deadline / 1000000ULL), @"call": request[@"call"]};
        if (!GAWriteFrame(STDOUT_FILENO, GAJSON(envelope), deadline)) { close(peer); return 66; }
        NSData *data = GAReadFrame(STDIN_FILENO, deadline);
        id reply = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL] : nil;
        if (![reply isKindOfClass:NSDictionary.class] || ![reply[@"requestId"] isEqual:requestId] || ![reply[@"result"] isKindOfClass:NSDictionary.class]) { close(peer); return 66; }
        // Response loss never triggers replay: durable service records are authority.
        if (GAVerifyPeer(peer, uid, requirement)) GAWriteFrame(peer, GAJSON(reply[@"result"]), deadline);
        // Keep the connection identity queryable until the client has verified
        // the reply and closed, bounded by the original request deadline.
        uint64_t now = clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW);
        if (now < deadline) {
          struct pollfd finished = { .fd = peer, .events = POLLIN };
          if (poll(&finished, 1, (int)((deadline - now) / 1000000ULL)) > 0) { char byte; (void)read(peer, &byte, 1); }
        }
        close(peer);
      }
    }
  }
}
