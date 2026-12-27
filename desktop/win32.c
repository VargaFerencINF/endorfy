// Kis Windows-modul a Kopogóhoz (Node-API). Leütést nem rögzít és nem fog el:
// csak azt mondja meg, hogy egy adott billentyű éppen le van-e nyomva.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// A Node-API szükséges része. A függvényeket futáskor a gazdaprogramból kéri el, mert annak a neve nem node.exe.
typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_info__ *napi_callback_info;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
static int (*get_cb_info)(napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **);
static int (*get_uint32)(napi_env, napi_value, uint32_t *);
static int (*get_string)(napi_env, napi_value, wchar_t *, size_t, size_t *);
static int (*make_uint32)(napi_env, uint32_t, napi_value *);
static int (*make_bool)(napi_env, bool, napi_value *);
static int (*make_string)(napi_env, const wchar_t *, size_t, napi_value *);
static int (*make_function)(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
static int (*set_named)(napi_env, napi_value, const char *, napi_value);

static uint32_t arg_uint(napi_env env, napi_callback_info info) {
  size_t n = 1; napi_value v = NULL; uint32_t out = 0;
  if (get_cb_info(env, info, &n, &v, NULL, NULL) == 0 && n >= 1) get_uint32(env, v, &out);
  return out;
}
static napi_value boolean(napi_env env, bool b) { napi_value v = NULL; make_bool(env, b, &v); return v; }
static napi_value number(napi_env env, uint32_t n) { napi_value v = NULL; make_uint32(env, n, &v); return v; }
static HKL front_layout(void) { return GetKeyboardLayout(GetWindowThreadProcessId(GetForegroundWindow(), NULL)); }

static napi_value is_down(napi_env env, napi_callback_info info) { return boolean(env, (GetAsyncKeyState((int)arg_uint(env, info)) & 0x8000) != 0); }
static napi_value caps_lock(napi_env env, napi_callback_info info) { (void)info; return boolean(env, (GetKeyState(VK_CAPITAL) & 1) != 0); }
static napi_value layout(napi_env env, napi_callback_info info) { (void)info; return number(env, (uint32_t)(ULONG_PTR)front_layout()); }
static napi_value scan_to_key(napi_env env, napi_callback_info info) { return number(env, MapVirtualKeyExW(arg_uint(env, info), MAPVK_VSC_TO_VK_EX, front_layout()) & 0xff); }

static napi_value front_path(napi_env env, napi_callback_info info) {
  (void)info;
  DWORD pid = 0, size = 0; wchar_t path[1024];
  GetWindowThreadProcessId(GetForegroundWindow(), &pid);
  HANDLE p = pid ? OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid) : NULL;
  if (p) { size = 1024; if (!QueryFullProcessImageNameW(p, 0, path, &size)) size = 0; CloseHandle(p); }
  napi_value v = NULL; make_string(env, path, size, &v); return v;
}

// Legfeljebb 64 UTF-16 egység beírása; igaz, ha a Windows mindet elfogadta.
static napi_value type_units(napi_env env, napi_callback_info info) {
  size_t n = 1, len = 0; napi_value v = NULL; wchar_t text[65]; INPUT in[128];
  if (get_cb_info(env, info, &n, &v, NULL, NULL) != 0 || n < 1 || get_string(env, v, text, 65, &len) != 0) return boolean(env, false);
  ZeroMemory(in, sizeof in);
  for (size_t i = 0; i < len; i++) {
    bool enter = text[i] == L'\n';
    for (int up = 0; up < 2; up++) {
      INPUT *k = &in[i * 2 + up];
      k->type = INPUT_KEYBOARD;
      if (enter) k->ki.wVk = VK_RETURN; else { k->ki.wScan = text[i]; k->ki.dwFlags = KEYEVENTF_UNICODE; }
      if (up) k->ki.dwFlags |= KEYEVENTF_KEYUP;
    }
  }
  return boolean(env, len == 0 || SendInput((UINT)(len * 2), in, sizeof(INPUT)) == len * 2);
}

#define LOAD(var, name) if (!(var = (void *)GetProcAddress(host, name))) return exports
__declspec(dllexport) int32_t node_api_module_get_api_version_v1(void) { return 8; }
__declspec(dllexport) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  HMODULE host = GetModuleHandleW(NULL);
  LOAD(get_cb_info, "napi_get_cb_info"); LOAD(get_uint32, "napi_get_value_uint32"); LOAD(get_string, "napi_get_value_string_utf16");
  LOAD(make_uint32, "napi_create_uint32"); LOAD(make_bool, "napi_get_boolean"); LOAD(make_string, "napi_create_string_utf16");
  LOAD(make_function, "napi_create_function"); LOAD(set_named, "napi_set_named_property");
  const struct { const char *name; napi_callback fn; } list[] = { { "isDown", is_down }, { "capsLock", caps_lock }, { "layout", layout }, { "scanToKey", scan_to_key }, { "frontPath", front_path }, { "typeUnits", type_units } };
  for (size_t i = 0; i < sizeof list / sizeof *list; i++) {
    napi_value f = NULL;
    if (make_function(env, list[i].name, (size_t)-1, list[i].fn, NULL, &f) == 0) set_named(env, exports, list[i].name, f);
  }
  return exports;
}
