// Kis Windows-modul az Arclighthoz (Node-API). Leütést nem rögzít és nem fog el:
// csak azt mondja meg, hogy egy adott billentyű éppen le van-e nyomva.
#define WIN32_LEAN_AND_MEAN
#define COBJMACROS
#define INITGUID
#include <windows.h>
#include <tlhelp32.h>
#include <initguid.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <shellapi.h>
#include <functiondiscoverykeys_devpkey.h>
#include <stdbool.h>
#include <stdio.h>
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
static int (*make_buffer)(napi_env, size_t, void **, napi_value *);
static int (*make_function)(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
static int (*set_named)(napi_env, napi_value, const char *, napi_value);

static uint32_t arg_uint(napi_env env, napi_callback_info info) {
  size_t n = 1; napi_value v = NULL; uint32_t out = 0;
  if (get_cb_info(env, info, &n, &v, NULL, NULL) == 0 && n >= 1) get_uint32(env, v, &out);
  return out;
}
static napi_value to_bool(napi_env env, bool b) { napi_value v = NULL; make_bool(env, b, &v); return v; }
static napi_value number(napi_env env, uint32_t n) { napi_value v = NULL; make_uint32(env, n, &v); return v; }
static HKL front_layout(void) { return GetKeyboardLayout(GetWindowThreadProcessId(GetForegroundWindow(), NULL)); }

static napi_value is_down(napi_env env, napi_callback_info info) { return to_bool(env, (GetAsyncKeyState((int)arg_uint(env, info)) & 0x8000) != 0); }
static napi_value caps_lock(napi_env env, napi_callback_info info) { (void)info; return to_bool(env, (GetKeyState(VK_CAPITAL) & 1) != 0); }
static napi_value layout(napi_env env, napi_callback_info info) { (void)info; return number(env, (uint32_t)(ULONG_PTR)front_layout()); }
static napi_value scan_to_key(napi_env env, napi_callback_info info) { return number(env, MapVirtualKeyExW(arg_uint(env, info), MAPVK_VSC_TO_VK_EX, front_layout()) & 0xff); }

// Folyamatok neve a Windows listájából. Más program folyamatát nem nyitja meg: a védett játékok ezt zokon vennék.
// want = 0: mind, soronként; különben csak az adott azonosítójú.
static size_t process_names(DWORD want, wchar_t *text, size_t max) {
  size_t used = 0; PROCESSENTRY32W e; e.dwSize = sizeof e;
  HANDLE list = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (list == INVALID_HANDLE_VALUE) return 0;
  for (BOOL ok = Process32FirstW(list, &e); ok; ok = Process32NextW(list, &e)) {
    size_t n = (size_t)lstrlenW(e.szExeFile);
    if ((want && e.th32ProcessID != want) || used + n + 1 > max) continue;
    CopyMemory(text + used, e.szExeFile, n * sizeof(wchar_t)); used += n;
    if (want) break;
    text[used++] = L'\n';
  }
  CloseHandle(list);
  return used;
}
static napi_value front_name(napi_env env, napi_callback_info info) {
  (void)info;
  DWORD pid = 0; wchar_t name[MAX_PATH + 1];
  GetWindowThreadProcessId(GetForegroundWindow(), &pid);
  napi_value v = NULL; make_string(env, name, pid ? process_names(pid, name, MAX_PATH + 1) : 0, &v); return v;
}
static napi_value processes(napi_env env, napi_callback_info info) {
  (void)info;
  static wchar_t text[65536];
  napi_value v = NULL; make_string(env, text, process_names(0, text, 65536), &v); return v;
}

// Legfeljebb 64 UTF-16 egység beírása; igaz, ha a Windows mindet elfogadta.
static napi_value type_units(napi_env env, napi_callback_info info) {
  size_t n = 1, len = 0; napi_value v = NULL; wchar_t text[65]; INPUT in[128];
  if (get_cb_info(env, info, &n, &v, NULL, NULL) != 0 || n < 1 || get_string(env, v, text, 65, &len) != 0) return to_bool(env, false);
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
  return to_bool(env, len == 0 || SendInput((UINT)(len * 2), in, sizeof(INPUT)) == len * 2);
}

/* ---------- A hangkimeneten szóló hang (WASAPI loopback) ----------
   Csak az utolsó pillanatok hullámformáját tartja memóriában, fájlba nem ment. */
#define RING 8192
static float ring[RING];
static unsigned ring_at;
static CRITICAL_SECTION audio_lock;
static HANDLE audio_thread;
static volatile LONG audio_run, audio_state; // állapot: 0 áll, 1 figyel, 2 hiba
static volatile LONG audio_error, audio_rate = 48000;
static wchar_t audio_id[512];
// A fordító fejlécéből hiányzik; csak az első négy függvényhelyre van szükség
typedef struct Meter { const struct MeterTable *lpVtbl; } Meter;
struct MeterTable { HRESULT (WINAPI *QueryInterface)(Meter *, REFIID, void **); ULONG (WINAPI *AddRef)(Meter *); ULONG (WINAPI *Release)(Meter *); HRESULT (WINAPI *GetPeakValue)(Meter *, float *); };
static const GUID kMeter = { 0xc02216f6, 0x8c67, 0x4b5b, { 0x9d, 0, 0xd0, 0x08, 0xe7, 0x3e, 0, 0x64 } };
static const GUID kFloat = { 3, 0, 0x10, { 0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71 } };

static void push(const BYTE *data, UINT32 frames, const WAVEFORMATEX *f, bool is_float) {
  const int bytes = f->wBitsPerSample / 8;
  EnterCriticalSection(&audio_lock);
  for (UINT32 i = 0; i < frames; i++) {
    float sum = 0;
    if (data) for (int c = 0; c < f->nChannels; c++) {
      const BYTE *p = data + (size_t)i * f->nBlockAlign + c * bytes;
      if (is_float && bytes == 4) { float v; CopyMemory(&v, p, 4); sum += v; }
      else if (bytes == 2) { INT16 v; CopyMemory(&v, p, 2); sum += v / 32768.0f; }
      else if (bytes == 3) sum += (float)((INT32)(((UINT32)p[0] << 8) | ((UINT32)p[1] << 16) | ((UINT32)p[2] << 24)) / 2147483648.0);
      else if (bytes == 4) { INT32 v; CopyMemory(&v, p, 4); sum += (float)(v / 2147483648.0); }
    }
    ring[ring_at++ % RING] = f->nChannels ? sum / f->nChannels : 0;
  }
  LeaveCriticalSection(&audio_lock);
}
static HRESULT open_device(IMMDeviceEnumerator *all, IMMDevice **dev) {
  return audio_id[0] ? IMMDeviceEnumerator_GetDevice(all, audio_id, dev) : IMMDeviceEnumerator_GetDefaultAudioEndpoint(all, eRender, eConsole, dev);
}
// Egy eszközt figyel, amíg le nem állítják, meg nem szűnik, vagy (alapértelmezett módban) másikra nem váltasz
static HRESULT listen(IMMDeviceEnumerator *all) {
  IMMDevice *dev = NULL; IAudioClient *client = NULL; IAudioCaptureClient *capture = NULL; WAVEFORMATEX *f = NULL; LPWSTR id = NULL;
  HRESULT hr = open_device(all, &dev);
  if (SUCCEEDED(hr)) hr = IMMDevice_GetId(dev, &id);
  if (SUCCEEDED(hr)) hr = IMMDevice_Activate(dev, &IID_IAudioClient, CLSCTX_ALL, NULL, (void **)&client);
  if (SUCCEEDED(hr)) hr = IAudioClient_GetMixFormat(client, &f);
  if (SUCCEEDED(hr)) hr = IAudioClient_Initialize(client, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, 2000000, 0, f, NULL);
  if (SUCCEEDED(hr)) hr = IAudioClient_GetService(client, &IID_IAudioCaptureClient, (void **)&capture);
  if (SUCCEEDED(hr)) hr = IAudioClient_Start(client);
  if (SUCCEEDED(hr)) {
    bool is_float = f->wFormatTag == WAVE_FORMAT_IEEE_FLOAT || (f->wFormatTag == WAVE_FORMAT_EXTENSIBLE && f->cbSize >= 22 && IsEqualGUID(&((WAVEFORMATEXTENSIBLE *)f)->SubFormat, &kFloat));
    audio_rate = (LONG)f->nSamplesPerSec; audio_error = 0; audio_state = 1;
    ULONGLONG heard = GetTickCount64(), checked = heard;
    while (audio_run) {
      Sleep(8);
      UINT32 frames = 0;
      while (SUCCEEDED(hr = IAudioCaptureClient_GetNextPacketSize(capture, &frames)) && frames) {
        BYTE *data = NULL; DWORD flags = 0;
        if (FAILED(hr = IAudioCaptureClient_GetBuffer(capture, &data, &frames, &flags, NULL, NULL))) break;
        push(flags & AUDCLNT_BUFFERFLAGS_SILENT ? NULL : data, frames, f, is_float);
        IAudioCaptureClient_ReleaseBuffer(capture, frames);
        heard = GetTickCount64();
      }
      if (FAILED(hr)) break;
      ULONGLONG now = GetTickCount64();
      if (now - heard > 60) { push(NULL, (UINT32)(f->nSamplesPerSec * 8 / 1000), f, is_float); } // csendben nem érkezik adat
      if (!audio_id[0] && now - checked > 1000) {
        checked = now;
        IMMDevice *main = NULL; LPWSTR other = NULL; bool changed = false;
        if (SUCCEEDED(IMMDeviceEnumerator_GetDefaultAudioEndpoint(all, eRender, eConsole, &main)) && SUCCEEDED(IMMDevice_GetId(main, &other))) changed = lstrcmpW(id, other) != 0;
        if (other) CoTaskMemFree(other);
        if (main) IMMDevice_Release(main);
        if (changed) break;
      }
    }
    IAudioClient_Stop(client);
  }
  if (capture) IAudioCaptureClient_Release(capture);
  if (client) IAudioClient_Release(client);
  if (f) CoTaskMemFree(f);
  if (id) CoTaskMemFree(id);
  if (dev) IMMDevice_Release(dev);
  return hr;
}
static DWORD WINAPI audio_main(LPVOID unused) {
  (void)unused;
  CoInitializeEx(NULL, COINIT_MULTITHREADED);
  IMMDeviceEnumerator *all = NULL;
  HRESULT hr = CoCreateInstance(&CLSID_MMDeviceEnumerator, NULL, CLSCTX_ALL, &IID_IMMDeviceEnumerator, (void **)&all);
  if (FAILED(hr)) { audio_error = hr; audio_state = 2; }
  while (all && audio_run) {
    hr = listen(all);
    if (FAILED(hr)) { audio_error = hr; audio_state = 2; for (int i = 0; i < 50 && audio_run; i++) Sleep(20); } // később újra
  }
  if (all) IMMDeviceEnumerator_Release(all);
  CoUninitialize();
  return 0;
}
static void audio_halt(void) {
  if (!audio_thread) return;
  audio_run = 0;
  WaitForSingleObject(audio_thread, 3000);
  CloseHandle(audio_thread); audio_thread = NULL; audio_state = 0;
}
static napi_value audio_stop(napi_env env, napi_callback_info info) { (void)info; audio_halt(); return to_bool(env, true); }
static napi_value audio_start(napi_env env, napi_callback_info info) {
  size_t n = 1, len = 0; napi_value v = NULL;
  audio_halt();
  audio_id[0] = 0;
  if (get_cb_info(env, info, &n, &v, NULL, NULL) == 0 && n >= 1) get_string(env, v, audio_id, 512, &len);
  ZeroMemory(ring, sizeof ring);
  audio_run = 1; audio_state = 0; audio_error = 0;
  audio_thread = CreateThread(NULL, 0, audio_main, NULL, 0, NULL);
  return to_bool(env, audio_thread != NULL);
}
// Az utolsó 2048 minta, 32 bites lebegőpontosan
static napi_value audio_read(napi_env env, napi_callback_info info) {
  (void)info;
  void *data = NULL; napi_value v = NULL;
  if (make_buffer(env, 2048 * sizeof(float), &data, &v) != 0 || !data) return v;
  EnterCriticalSection(&audio_lock);
  for (unsigned i = 0; i < 2048; i++) ((float *)data)[i] = ring[(ring_at - 2048 + i) % RING];
  LeaveCriticalSection(&audio_lock);
  return v;
}
static napi_value audio_status(napi_env env, napi_callback_info info) { (void)info; return number(env, (uint32_t)audio_state); }
static napi_value audio_fault(napi_env env, napi_callback_info info) { (void)info; return number(env, (uint32_t)audio_error); }
static napi_value audio_hz(napi_env env, napi_callback_info info) { (void)info; return number(env, (uint32_t)audio_rate); }
// Kimenetek soronként: azonosító, tab, 1 ha alapértelmezett, tab, pillanatnyi hangerő ezrelékben, tab, név
static napi_value audio_outputs(napi_env env, napi_callback_info info) {
  (void)info;
  static wchar_t text[16384];
  size_t used = 0; text[0] = 0;
  HRESULT init = CoInitializeEx(NULL, COINIT_MULTITHREADED);
  IMMDeviceEnumerator *all = NULL; IMMDeviceCollection *list = NULL; IMMDevice *main = NULL; LPWSTR main_id = NULL; UINT count = 0;
  if (SUCCEEDED(CoCreateInstance(&CLSID_MMDeviceEnumerator, NULL, CLSCTX_ALL, &IID_IMMDeviceEnumerator, (void **)&all))) {
    if (SUCCEEDED(IMMDeviceEnumerator_GetDefaultAudioEndpoint(all, eRender, eConsole, &main))) IMMDevice_GetId(main, &main_id);
    if (SUCCEEDED(IMMDeviceEnumerator_EnumAudioEndpoints(all, eRender, DEVICE_STATE_ACTIVE, &list))) IMMDeviceCollection_GetCount(list, &count);
  }
  for (UINT i = 0; i < count && i < 32; i++) {
    IMMDevice *dev = NULL; LPWSTR id = NULL; IPropertyStore *props = NULL; Meter *meter = NULL; PROPVARIANT name; float peak = 0;
    PropVariantInit(&name);
    if (SUCCEEDED(IMMDeviceCollection_Item(list, i, &dev)) && SUCCEEDED(IMMDevice_GetId(dev, &id))) {
      if (SUCCEEDED(IMMDevice_OpenPropertyStore(dev, STGM_READ, &props))) IPropertyStore_GetValue(props, &PKEY_Device_FriendlyName, &name);
      if (SUCCEEDED(IMMDevice_Activate(dev, &kMeter, CLSCTX_ALL, NULL, (void **)&meter))) meter->lpVtbl->GetPeakValue(meter, &peak);
      int wrote = _snwprintf(text + used, 16383 - used, L"%ls\t%d\t%d\t%.200ls\n", id, main_id && !lstrcmpW(id, main_id), (int)(peak * 1000), name.vt == VT_LPWSTR ? name.pwszVal : L"Ismeretlen kimenet");
      if (wrote > 0) used += (size_t)wrote;
    }
    PropVariantClear(&name);
    if (meter) meter->lpVtbl->Release(meter);
    if (props) IPropertyStore_Release(props);
    if (id) CoTaskMemFree(id);
    if (dev) IMMDevice_Release(dev);
  }
  if (main_id) CoTaskMemFree(main_id);
  if (main) IMMDevice_Release(main);
  if (list) IMMDeviceCollection_Release(list);
  if (all) IMMDeviceEnumerator_Release(all);
  if (SUCCEEDED(init)) CoUninitialize();
  napi_value v = NULL; make_string(env, text, used, &v); return v;
}

// Az alapértelmezett mikrofon némítása. 0: csak lekérdez, 1: némít, 2: visszakapcsol. Válasz: 0 él, 1 néma, 2 nincs mikrofon
typedef struct Volume { const struct VolumeTable *lpVtbl; } Volume;
struct VolumeTable { HRESULT (WINAPI *QueryInterface)(Volume *, REFIID, void **); ULONG (WINAPI *AddRef)(Volume *); ULONG (WINAPI *Release)(Volume *); void *others[11]; HRESULT (WINAPI *SetMute)(Volume *, BOOL, LPCGUID); HRESULT (WINAPI *GetMute)(Volume *, BOOL *); };
// A hívásokhoz és a minden máshoz használt mikrofon külön eszköz lehet: csak akkor néma, ha egyik sem él.
// Amit elnémított, azt megjegyzi, és visszakapcsoláskor azokat is visszaadja, amelyek közben már nem alapértelmezettek.
static wchar_t muted_mics[8][256];
static void mute_device(IMMDevice *dev, uint32_t want, uint32_t *out) {
  static const GUID iid = { 0x5cdf2c82, 0x841e, 0x4546, { 0x97, 0x22, 0x0c, 0xf7, 0x40, 0x78, 0x22, 0x9a } };
  Volume *v = NULL; BOOL mute = FALSE; LPWSTR id = NULL;
  if (FAILED(IMMDevice_Activate(dev, &iid, CLSCTX_ALL, NULL, (void **)&v))) return;
  if (want) v->lpVtbl->SetMute(v, want == 1, NULL);
  if (SUCCEEDED(v->lpVtbl->GetMute(v, &mute)) && out) { if (!mute) *out = 0; else if (*out == 2) *out = 1; }
  if (want == 1 && mute && SUCCEEDED(IMMDevice_GetId(dev, &id)) && lstrlenW(id) < 256) {
    int free_at = -1; for (int i = 0; i < 8; i++) { if (!lstrcmpW(muted_mics[i], id)) { free_at = -1; break; } if (!muted_mics[i][0] && free_at < 0) free_at = i; }
    if (free_at >= 0) lstrcpyW(muted_mics[free_at], id);
  }
  if (id) CoTaskMemFree(id);
  v->lpVtbl->Release(v);
}
static napi_value mic_mute(napi_env env, napi_callback_info info) {
  uint32_t want = arg_uint(env, info), out = 2; HRESULT init = CoInitializeEx(NULL, COINIT_MULTITHREADED); IMMDeviceEnumerator *all = NULL;
  if (SUCCEEDED(CoCreateInstance(&CLSID_MMDeviceEnumerator, NULL, CLSCTX_ALL, &IID_IMMDeviceEnumerator, (void **)&all))) {
    for (int i = 0; i < 2; i++) { IMMDevice *dev = NULL; if (SUCCEEDED(IMMDeviceEnumerator_GetDefaultAudioEndpoint(all, eCapture, i ? eConsole : eCommunications, &dev)) && dev) { mute_device(dev, want, &out); IMMDevice_Release(dev); } }
    if (want == 2) for (int i = 0; i < 8; i++) if (muted_mics[i][0]) { IMMDevice *dev = NULL; if (SUCCEEDED(IMMDeviceEnumerator_GetDevice(all, muted_mics[i], &dev)) && dev) { mute_device(dev, 2, NULL); IMMDevice_Release(dev); } muted_mics[i][0] = 0; }
    IMMDeviceEnumerator_Release(all);
  }
  if (SUCCEEDED(init)) CoUninitialize();
  return number(env, out);
}

/* ---------- Teljes képernyős játékok ---------- */
// Az egész képernyőt lefedi-e az ablak (a Windows asztala nem számít)
static bool covers(HWND h) {
  RECT r; MONITORINFO m; wchar_t cls[64] = L""; ZeroMemory(&m, sizeof m); m.cbSize = sizeof m;
  if (!h || !IsWindowVisible(h) || IsIconic(h) || !GetWindowRect(h, &r) || !GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &m)) return false;
  GetClassNameW(h, cls, 64); if (!lstrcmpW(cls, L"Progman") || !lstrcmpW(cls, L"WorkerW")) return false;
  return r.left <= m.rcMonitor.left && r.top <= m.rcMonitor.top && r.right >= m.rcMonitor.right && r.bottom >= m.rcMonitor.bottom;
}
// Állapot (3: kizárólagos Direct3D teljes képernyő), az előtérben lévő ablak, és hogy lefedi-e a képernyőt. A játékhoz magához nem nyúl.
static napi_value screen_state(napi_env env, napi_callback_info info) {
  (void)info; QUERY_USER_NOTIFICATION_STATE st = 0; if (FAILED(SHQueryUserNotificationState(&st))) st = 0;
  HWND top = GetForegroundWindow();
  wchar_t t[64]; int n = _snwprintf(t, 63, L"%d\t%lu\t%d", (int)st, (unsigned long)(uintptr_t)top, covers(top)); napi_value v = NULL;
  make_string(env, t, n > 0 ? (size_t)n : 0, &v); return v;
}
// Lekicsinyítették-e az ablakot
static napi_value window_iconic(napi_env env, napi_callback_info info) { HWND h = (HWND)(uintptr_t)arg_uint(env, info); return number(env, h && IsWindow(h) && IsIconic(h)); }
// A véletlenül kidobott játékot visszahozza
static napi_value window_raise(napi_env env, napi_callback_info info) { HWND h = (HWND)(uintptr_t)arg_uint(env, info); if (h && IsWindow(h)) { ShowWindowAsync(h, SW_RESTORE); SwitchToThisWindow(h, TRUE); } return number(env, 0); }

#define LOAD(var, name) if (!(var = (void *)GetProcAddress(host, name))) return exports
__declspec(dllexport) int32_t node_api_module_get_api_version_v1(void) { return 8; }
__declspec(dllexport) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  HMODULE host = GetModuleHandleW(NULL);
  LOAD(get_cb_info, "napi_get_cb_info"); LOAD(get_uint32, "napi_get_value_uint32"); LOAD(get_string, "napi_get_value_string_utf16");
  LOAD(make_uint32, "napi_create_uint32"); LOAD(make_bool, "napi_get_boolean"); LOAD(make_string, "napi_create_string_utf16");
  LOAD(make_buffer, "napi_create_arraybuffer"); LOAD(make_function, "napi_create_function"); LOAD(set_named, "napi_set_named_property");
  const struct { const char *name; napi_callback fn; } list[] = { { "isDown", is_down }, { "capsLock", caps_lock }, { "layout", layout }, { "scanToKey", scan_to_key }, { "frontName", front_name }, { "processes", processes }, { "typeUnits", type_units },
    { "audioStart", audio_start }, { "audioStop", audio_stop }, { "audioRead", audio_read }, { "audioStatus", audio_status }, { "audioFault", audio_fault }, { "audioRate", audio_hz }, { "audioOutputs", audio_outputs }, { "micMute", mic_mute }, { "screenState", screen_state }, { "windowIconic", window_iconic }, { "windowRaise", window_raise } };
  InitializeCriticalSection(&audio_lock);
  for (size_t i = 0; i < sizeof list / sizeof *list; i++) {
    napi_value f = NULL;
    if (make_function(env, list[i].name, (size_t)-1, list[i].fn, NULL, &f) == 0) set_named(env, exports, list[i].name, f);
  }
  return exports;
}
