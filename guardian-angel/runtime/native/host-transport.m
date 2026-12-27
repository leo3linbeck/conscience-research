#import "host-transport.h"
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/stat.h>
#include <bsm/libbsm.h>
#include <poll.h>
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <time.h>

static const uint32_t GAMaxPayload = 65536;
uint64_t GADeadline(void) { return clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW) + 3000000000ULL; }
SecRequirementRef GACreateRequirement(NSString *text) {
  SecRequirementRef requirement = NULL;
  if (text.length == 0 || SecRequirementCreateWithString((__bridge CFStringRef)text, kSecCSDefaultFlags, &requirement) != errSecSuccess) return NULL;
  return requirement;
}
BOOL GAVerifyPeer(int fd, uid_t expectedUid, SecRequirementRef requirement) {
  if (expectedUid == 0 || !requirement) return NO;
  uid_t uid; gid_t gid;
  if (getpeereid(fd, &uid, &gid) != 0 || uid != expectedUid) return NO;
  audit_token_t token;
  socklen_t length = sizeof(token);
  if (getsockopt(fd, SOL_LOCAL, LOCAL_PEERTOKEN, &token, &length) != 0 || length != sizeof(token) || audit_token_to_euid(token) != expectedUid) return NO;
  NSData *audit = [NSData dataWithBytes:&token length:sizeof(token)];
  NSDictionary *attributes = @{(__bridge NSString *)kSecGuestAttributeAudit: audit};
  SecCodeRef code = NULL;
  OSStatus status = SecCodeCopyGuestWithAttributes(NULL, (__bridge CFDictionaryRef)attributes, kSecCSDefaultFlags, &code);
  if (status != errSecSuccess || !code) return NO;
  status = SecCodeCheckValidity(code, kSecCSStrictValidate, requirement);
  CFRelease(code);
  return status == errSecSuccess;
}
static BOOL GATransfer(int fd, void *bytes, size_t count, BOOL writing, uint64_t deadline) {
  while (count) {
    uint64_t now = clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW);
    if (now >= deadline) return NO;
    struct pollfd pollfd = { .fd = fd, .events = writing ? POLLOUT : POLLIN };
    int ready = poll(&pollfd, 1, (int)((deadline - now) / 1000000ULL));
    if (ready < 0 && errno == EINTR) continue;
    if (ready <= 0 || (pollfd.revents & (POLLERR | POLLNVAL))) return NO;
    ssize_t n = writing ? send(fd, bytes, count, 0) : recv(fd, bytes, count, 0);
    if (n < 0 && (errno == EINTR || errno == EAGAIN)) continue;
    if (n <= 0) return NO;
    bytes = (char *)bytes + n; count -= (size_t)n;
  }
  return clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW) < deadline;
}
NSData *GAReadFrame(int fd, uint64_t deadline) {
  uint32_t length;
  if (!GATransfer(fd, &length, sizeof(length), NO, deadline)) return nil;
  length = ntohl(length);
  if (length == 0 || length > GAMaxPayload) return nil;
  NSMutableData *data = [NSMutableData dataWithLength:length];
  return GATransfer(fd, data.mutableBytes, length, NO, deadline) ? data : nil;
}
BOOL GAWriteFrame(int fd, NSData *data, uint64_t deadline) {
  if (!data || data.length == 0 || data.length > GAMaxPayload) return NO;
  uint32_t length = htonl((uint32_t)data.length);
  return GATransfer(fd, &length, sizeof(length), YES, deadline) && GATransfer(fd, (void *)data.bytes, data.length, YES, deadline);
}
NSDictionary *GAParseHostRequest(NSData *data) {
  if (!data || data.length > GAMaxPayload) return nil;
  id request = [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
  NSSet *keys = [request isKindOfClass:NSDictionary.class] ? [NSSet setWithArray:[request allKeys]] : nil;
  if (![keys isEqualToSet:[NSSet setWithArray:@[@"schemaVersion", @"method", @"call"]]] ||
      CFGetTypeID((__bridge CFTypeRef)request[@"schemaVersion"]) == CFBooleanGetTypeID() ||
      ![request[@"schemaVersion"] isEqual:@1] || ![request[@"method"] isEqual:@"submit"] ||
      ![request[@"call"] isKindOfClass:NSDictionary.class]) return nil;
  return request;
}
static int GASocket(NSString *path, struct sockaddr_un *address) {
  const char *name = path.fileSystemRepresentation;
  if (!name || strlen(name) >= sizeof(address->sun_path)) return -1;
  memset(address, 0, sizeof(*address)); address->sun_family = AF_UNIX; address->sun_len = sizeof(*address);
  strlcpy(address->sun_path, name, sizeof(address->sun_path));
  int fd = socket(AF_UNIX, SOCK_STREAM, 0);
  if (fd < 0) return -1;
  int yes = 1;
  if (fcntl(fd, F_SETFD, FD_CLOEXEC) < 0 || setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, sizeof(yes)) != 0) { close(fd); return -1; }
  return fd;
}
int GAListen(NSString *path) {
  struct sockaddr_un address;
  int fd = GASocket(path, &address);
  if (fd < 0) return -1;
  // Never unlink an existing path or take over an existing listener.
  if (bind(fd, (struct sockaddr *)&address, sizeof(address)) != 0 || listen(fd, 8) != 0) { close(fd); return -1; }
  return fd;
}
int GAConnect(NSString *path) {
  struct sockaddr_un address;
  int fd = GASocket(path, &address);
  if (fd < 0) return -1;
  if (fcntl(fd, F_SETFL, O_NONBLOCK) < 0) { close(fd); return -1; }
  if (connect(fd, (struct sockaddr *)&address, sizeof(address)) != 0 && errno != EINPROGRESS) { close(fd); return -1; }
  struct pollfd p = { .fd = fd, .events = POLLOUT };
  int error = 0; socklen_t length = sizeof(error);
  if (poll(&p, 1, 3000) <= 0 || getsockopt(fd, SOL_SOCKET, SO_ERROR, &error, &length) != 0 || error) { close(fd); return -1; }
  return fd;
}
