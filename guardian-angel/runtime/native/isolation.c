#include <node_api.h>
#include <sys/acl.h>
#include <stdlib.h>
#include <string.h>

// An absent/unsupported ACL query is UNKNOWN, never assumed equivalent to no ACL.
static napi_value acl_status(napi_env env, napi_callback_info info) {
  size_t argc = 1, length = 0;
  napi_value args[1], result;
  const char *status = "unknown";
  if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc != 1 ||
      napi_get_value_string_utf8(env, args[0], NULL, 0, &length) != napi_ok) {
    napi_throw_type_error(env, NULL, "path required"); return NULL;
  }
  char *path = malloc(length + 1);
  if (path == NULL) { napi_throw_error(env, NULL, "allocation failed"); return NULL; }
  if (napi_get_value_string_utf8(env, args[0], path, length + 1, &length) != napi_ok) {
    free(path); napi_throw_error(env, NULL, "invalid path"); return NULL;
  }
  if (strlen(path) != length) { free(path); napi_throw_type_error(env, NULL, "NUL in path"); return NULL; }
  acl_t acl = acl_get_link_np(path, ACL_TYPE_EXTENDED);
  free(path);
  if (acl != NULL) {
    acl_entry_t entry;
    int found = acl_get_entry(acl, ACL_FIRST_ENTRY, &entry);
    if (found == 0) status = "present";
    else {
      acl_t empty = acl_init(0);
      if (empty != NULL) {
        ssize_t actual_size = acl_size(acl), empty_size = acl_size(empty);
        if (acl_valid(acl) == 0 && actual_size > 0 && actual_size == empty_size) status = "none";
        acl_free(empty);
      }
    }
    acl_free(acl);
  }
  if (napi_create_string_utf8(env, status, NAPI_AUTO_LENGTH, &result) != napi_ok) return NULL;
  return result;
}
static napi_value initialize(napi_env env, napi_value exports) {
  napi_value fn;
  if (napi_create_function(env, "aclStatus", NAPI_AUTO_LENGTH, acl_status, NULL, &fn) != napi_ok ||
      napi_set_named_property(env, exports, "aclStatus", fn) != napi_ok) return NULL;
  return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME, initialize)
