#import <Foundation/Foundation.h>
#import <Security/Security.h>
#include <sys/types.h>

// All identity evidence comes from the connected kernel socket.
BOOL GAVerifyPeer(int fd, uid_t expectedUid, SecRequirementRef requirement);
SecRequirementRef GACreateRequirement(NSString *text);
NSData *GAReadFrame(int fd, uint64_t deadline);
BOOL GAWriteFrame(int fd, NSData *data, uint64_t deadline);
NSDictionary *GAParseHostRequest(NSData *data);
uint64_t GADeadline(void);
int GAConnect(NSString *path);
int GAListen(NSString *path);
