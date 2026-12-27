#include <node_api.h>
#include <mach/mach_time.h>
#include <stdint.h>

static napi_value read_nanoseconds(napi_env env, napi_callback_info info) {
  (void)info;
  mach_timebase_info_data_t base;
  if (mach_timebase_info(&base) != KERN_SUCCESS || base.denom == 0) {
    napi_throw_error(env, NULL, "continuous clock unavailable");
    return NULL;
  }
  // Widen before multiplication: tick conversion must not wrap at long uptime.
  __uint128_t ns = (__uint128_t)mach_continuous_time() * base.numer / base.denom;
  if (ns > UINT64_MAX) {
    napi_throw_error(env, NULL, "continuous clock overflow");
    return NULL;
  }
  napi_value value;
  if (napi_create_bigint_uint64(env, (uint64_t)ns, &value) != napi_ok) {
    napi_throw_error(env, NULL, "continuous clock conversion failed");
    return NULL;
  }
  return value;
}
static napi_value initialize(napi_env env, napi_value exports) {
  napi_value reader;
  if (napi_create_function(env, "readNanoseconds", NAPI_AUTO_LENGTH, read_nanoseconds, NULL, &reader) != napi_ok ||
      napi_set_named_property(env, exports, "readNanoseconds", reader) != napi_ok) {
    napi_throw_error(env, NULL, "continuous clock initialization failed");
    return NULL;
  }
  return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME, initialize)
