// Bluetooth-modul az Arclighthoz (Node-API). Külön folyamatban fut, mert a hívásai másodpercekig tarthatnak.
// Keresés, párosítás, szolgáltatások, csatlakoztatás a hangmeghajtón át, töltöttség, alapértelmezett kimenet, rádió be- és kikapcsolása.
#define COBJMACROS
#define INITGUID
#define _WIN32_WINNT 0x0A00
#include <winsock2.h>
#include <windows.h>
#include <initguid.h>
#include <mmdeviceapi.h>
#include <devicetopology.h>
#include <functiondiscoverykeys_devpkey.h>
#include <ks.h>
#include <ksmedia.h>
#include <cfgmgr32.h>
#ifndef FILE_DEVICE_BLUETOOTH
#define FILE_DEVICE_BLUETOOTH 0x41
#endif
#include <bluetoothapis.h>
#include <hidsdi.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

typedef struct napi_env__ *napi_env; typedef struct napi_value__ *napi_value; typedef struct napi_callback_info__ *napi_callback_info;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
static int (*get_cb_info)(napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **);
static int (*get_uint32)(napi_env, napi_value, uint32_t *);
static int (*get_string)(napi_env, napi_value, wchar_t *, size_t, size_t *);
static int (*make_uint32)(napi_env, uint32_t, napi_value *);
static int (*make_string)(napi_env, const wchar_t *, size_t, napi_value *);
static int (*make_function)(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
static int (*set_named)(napi_env, napi_value, const char *, napi_value);

static const GUID kBtAudio = { 0x7fa06c40, 0xb8f6, 0x4c7e, { 0x85, 0x56, 0xe8, 0xc3, 0x3a, 0x12, 0xe5, 0x4d } };
static const GUID kTopology = { 0x2a07407e, 0x6497, 0x4a18, { 0x97, 0x87, 0x32, 0xf7, 0x9b, 0xd0, 0xd9, 0x8f } };
static const GUID kPart = { 0xae2de0e4, 0x5bca, 0x4f2d, { 0xaa, 0x46, 0x5d, 0x13, 0xf8, 0xfd, 0xb3, 0xa9 } };
static const GUID kKsControl = { 0x28f54685, 0x06fd, 0x11d2, { 0xb2, 0x7a, 0x00, 0xa0, 0xc9, 0x22, 0x31, 0x96 } };
static const PROPERTYKEY kContainer = { { 0x8c7ed206, 0x3f8a, 0x4827, { 0xb3, 0xab, 0xae, 0x9e, 0x1f, 0xae, 0xfc, 0x6c } }, 2 };
static const DEVPROPKEY kNodeContainer = { { 0x8c7ed206, 0x3f8a, 0x4827, { 0xb3, 0xab, 0xae, 0x9e, 0x1f, 0xae, 0xfc, 0x6c } }, 2 };
static const DEVPROPKEY kBattery = { { 0x104ea319, 0x6ee2, 0x4701, { 0xbd, 0x47, 0x8d, 0xdb, 0xf4, 0x25, 0xbb, 0xe5 } }, 2 };
static const GUID kServices[] = { // zene, kihangosító, távvezérlés, billentyűzet és egér
  { 0x110b, 0, 0x1000, { 0x80, 0, 0, 0x80, 0x5f, 0x9b, 0x34, 0xfb } }, { 0x111e, 0, 0x1000, { 0x80, 0, 0, 0x80, 0x5f, 0x9b, 0x34, 0xfb } },
  { 0x110e, 0, 0x1000, { 0x80, 0, 0, 0x80, 0x5f, 0x9b, 0x34, 0xfb } }, { 0x1124, 0, 0x1000, { 0x80, 0, 0, 0x80, 0x5f, 0x9b, 0x34, 0xfb } } };

static wchar_t text[65536]; static size_t used;
static void reset(void) { used = 0; text[0] = 0; }
static void put(const wchar_t *format, ...) {
  va_list a; va_start(a, format); int n = _vsnwprintf(text + used, 65535 - used, format, a); va_end(a);
  if (n > 0) used += (size_t)n;
}
static napi_value number(napi_env env, uint32_t n) { napi_value v = NULL; make_uint32(env, n, &v); return v; }
static napi_value result(napi_env env) { napi_value v = NULL; make_string(env, text, used, &v); return v; }
// Mindig: első paraméter szöveg, a következő kettő szám
static void args(napi_env env, napi_callback_info info, wchar_t *s, size_t max, uint32_t *a, uint32_t *b) {
  size_t n = 3, len = 0; napi_value v[3] = { NULL, NULL, NULL };
  if (s) s[0] = 0;
  if (get_cb_info(env, info, &n, v, NULL, NULL) != 0) return;
  if (s && n >= 1) get_string(env, v[0], s, max, &len);
  if (a && n >= 2) get_uint32(env, v[1], a);
  if (b && n >= 3) get_uint32(env, v[2], b);
}
static void clean(wchar_t *s) { for (; *s; s++) if (*s < 32) *s = L' '; }
static HANDLE radio(void) {
  BLUETOOTH_FIND_RADIO_PARAMS p = { sizeof p }; HANDLE h = NULL;
  HBLUETOOTH_RADIO_FIND f = BluetoothFindFirstRadio(&p, &h);
  if (f) BluetoothFindRadioClose(f);
  return h;
}
static bool device(HANDLE h, const wchar_t *address, BLUETOOTH_DEVICE_INFO *d) {
  ZeroMemory(d, sizeof *d); d->dwSize = sizeof *d; d->Address.ullLong = _wcstoui64(address, NULL, 16);
  return h && d->Address.ullLong && BluetoothGetDeviceInfo(h, d) == ERROR_SUCCESS;
}

static napi_value bt_radio(napi_env env, napi_callback_info info) {
  (void)info; reset();
  HANDLE h = radio(); BLUETOOTH_RADIO_INFO r = { 0 }; r.dwSize = sizeof r;
  if (h) { if (BluetoothGetRadioInfo(h, &r) == ERROR_SUCCESS) { clean(r.szName); put(L"%012I64x\t%u\t%ls", r.address.ullLong, r.manufacturer, r.szName); } else put(L"0\t0\t"); CloseHandle(h); }
  return result(env);
}
// Eszközök; a második paraméter: hány 1,28 mp-es körig keressen újakat (0: csak az ismertek)
static napi_value bt_devices(napi_env env, napi_callback_info info) {
  uint32_t rounds = 0; args(env, info, NULL, 0, &rounds, NULL); reset();
  HANDLE h = radio(); if (!h) return result(env);
  BLUETOOTH_DEVICE_SEARCH_PARAMS p = { sizeof p, TRUE, TRUE, rounds > 0, TRUE, rounds > 0, (UCHAR)(rounds > 48 ? 48 : rounds), h };
  BLUETOOTH_DEVICE_INFO d; ZeroMemory(&d, sizeof d); d.dwSize = sizeof d;
  HBLUETOOTH_DEVICE_FIND f = BluetoothFindFirstDevice(&p, &d);
  for (BOOL ok = f != NULL; ok; ok = BluetoothFindNextDevice(f, &d)) {
    uint32_t on = 0;
    if (d.fAuthenticated || d.fRemembered) {
      GUID list[32]; DWORD n = 32;
      if (BluetoothEnumerateInstalledServices(h, &d, &n, list) == ERROR_SUCCESS) for (DWORD i = 0; i < n && i < 32; i++) for (int s = 0; s < 4; s++) if (IsEqualGUID(&list[i], &kServices[s])) on |= 1u << s;
    }
    clean(d.szName);
    put(L"%012I64x\t%lu\t%d\t%d\t%d\t%u\t%ls\n", d.Address.ullLong, d.ulClassofDevice, d.fConnected != 0, d.fRemembered != 0, d.fAuthenticated != 0, on, d.szName);
  }
  if (f) BluetoothFindDeviceClose(f);
  CloseHandle(h);
  return result(env);
}

/* ---------- Párosítás a Windows ablakai nélkül ----------
   Külön szálon fut, mert a billentyűzeteknél közben ki kell írni a beírandó kódot. */
static volatile LONG pair_busy, pair_code, pair_key = -1, pair_digits = 6; // pair_key: a beírandó kód, -1: nincs
static wchar_t pair_address[32];
static BOOL CALLBACK answer(LPVOID unused, PBLUETOOTH_AUTHENTICATION_CALLBACK_PARAMS p) {
  (void)unused;
  BLUETOOTH_AUTHENTICATE_RESPONSE r; ZeroMemory(&r, sizeof r);
  r.bthAddressRemote = p->deviceInfo.Address; r.authMethod = p->authenticationMethod;
  bool keyboard = ((p->deviceInfo.ulClassofDevice >> 8) & 31) == 5 && (p->deviceInfo.ulClassofDevice & 0x40);
  if (p->authenticationMethod == BLUETOOTH_AUTHENTICATION_METHOD_LEGACY) {
    unsigned pin = 0; char digits[8]; // billentyűzeten be kell írni, minden másnál a szokásos 0000
    if (keyboard) { LARGE_INTEGER c; QueryPerformanceCounter(&c); pin = 1000 + (unsigned)((c.QuadPart ^ GetTickCount64()) % 9000); InterlockedExchange(&pair_digits, 4); InterlockedExchange(&pair_key, (LONG)pin); }
    snprintf(digits, sizeof digits, "%04u", pin); CopyMemory(r.pinInfo.pin, digits, 4); r.pinInfo.pinLength = 4;
  } else if (p->authenticationMethod == BLUETOOTH_AUTHENTICATION_METHOD_NUMERIC_COMPARISON) r.numericCompInfo.NumericValue = p->Numeric_Value;
  else { r.passkeyInfo.passkey = p->Passkey; if (p->authenticationMethod == BLUETOOTH_AUTHENTICATION_METHOD_PASSKEY_NOTIFICATION) { InterlockedExchange(&pair_digits, 6); InterlockedExchange(&pair_key, (LONG)p->Passkey); } }
  BluetoothSendAuthenticationResponseEx(NULL, &r);
  return TRUE;
}
static DWORD WINAPI pair_thread(LPVOID unused) {
  (void)unused;
  HANDLE h = radio(); BLUETOOTH_DEVICE_INFO d; HBLUETOOTH_AUTHENTICATION_REGISTRATION reg = NULL; HRESULT hr = ERROR_NOT_READY;
  if (h) {
    device(h, pair_address, &d); // ismeretlen eszköznél is elég a cím
    hr = ERROR_SUCCESS;
    if (!d.fAuthenticated) {
      hr = BluetoothRegisterForAuthenticationEx(&d, &reg, answer, NULL);
      if (hr == ERROR_SUCCESS) hr = BluetoothAuthenticateDeviceEx(NULL, h, &d, NULL, MITMProtectionNotRequiredGeneralBonding);
      if (reg) BluetoothUnregisterAuthentication(reg);
    }
    CloseHandle(h);
  }
  InterlockedExchange(&pair_code, HRESULT_FACILITY(hr) == FACILITY_WIN32 ? HRESULT_CODE(hr) : hr);
  InterlockedExchange(&pair_busy, 0);
  return 0;
}
static napi_value bt_pair(napi_env env, napi_callback_info info) {
  if (InterlockedCompareExchange(&pair_busy, 1, 0)) return number(env, ERROR_BUSY);
  args(env, info, pair_address, 32, NULL, NULL); pair_key = -1; pair_code = 0;
  HANDLE t = CreateThread(NULL, 0, pair_thread, NULL, 0, NULL);
  if (!t) { pair_busy = 0; return number(env, GetLastError()); }
  CloseHandle(t);
  return number(env, 0);
}
// Fut-e még, az eredmény kódja, a beírandó kód és a hossza
static napi_value bt_pair_state(napi_env env, napi_callback_info info) { (void)info; reset(); put(L"%ld\t%lu\t%ld\t%ld", pair_busy, (unsigned long)pair_code, pair_key, pair_digits); return result(env); }
static napi_value bt_service(napi_env env, napi_callback_info info) {
  wchar_t address[32]; uint32_t which = 0, on = 0; args(env, info, address, 32, &which, &on);
  HANDLE h = radio(); BLUETOOTH_DEVICE_INFO d; DWORD code = ERROR_NOT_READY;
  if (h && which < 4) { code = ERROR_NOT_FOUND; if (device(h, address, &d)) { GUID g = kServices[which]; code = BluetoothSetServiceState(h, &d, &g, on ? 1 : 0); } }
  if (h) CloseHandle(h);
  return number(env, code);
}
// Azonnal bontja a kapcsolatot (a kontroller ettől ki is kapcsol). A párosítás megmarad.
static napi_value bt_drop(napi_env env, napi_callback_info info) {
  wchar_t address[32]; args(env, info, address, 32, NULL, NULL);
  HANDLE h = radio(); ULONGLONG a = _wcstoui64(address, NULL, 16); DWORD n = 0, code = ERROR_NOT_READY;
  if (h) { code = DeviceIoControl(h, CTL_CODE(FILE_DEVICE_BLUETOOTH, 3, METHOD_BUFFERED, FILE_ANY_ACCESS), &a, sizeof a, NULL, 0, &n, NULL) ? 0 : GetLastError(); CloseHandle(h); } // IOCTL_BTH_DISCONNECT_DEVICE
  return number(env, code);
}
static napi_value bt_remove(napi_env env, napi_callback_info info) {
  wchar_t address[32]; args(env, info, address, 32, NULL, NULL);
  BLUETOOTH_ADDRESS a; a.ullLong = _wcstoui64(address, NULL, 16);
  return number(env, a.ullLong ? BluetoothRemoveDevice(&a) : ERROR_INVALID_PARAMETER);
}

/* ---------- Eszközcsomópontok: melyik cím melyik hangeszközhöz tartozik, és a töltöttség ---------- */
static napi_value bt_nodes(napi_env env, napi_callback_info info) {
  (void)info; reset();
  static const wchar_t *const roots[] = { L"BTHENUM", L"BTHHFENUM", L"BTHLE", L"BTHLEDEVICE" };
  for (int r = 0; r < 4; r++) {
    ULONG size = 0; if (CM_Get_Device_ID_List_SizeW(&size, roots[r], CM_GETIDLIST_FILTER_ENUMERATOR) != CR_SUCCESS || size < 2) continue;
    wchar_t *list = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (size + 1) * sizeof(wchar_t)); if (!list) continue;
    if (CM_Get_Device_ID_ListW(roots[r], list, size, CM_GETIDLIST_FILTER_ENUMERATOR) == CR_SUCCESS) for (wchar_t *id = list; *id; id += lstrlenW(id) + 1) {
      DEVINST node; bool here = CM_Locate_DevNodeW(&node, id, CM_LOCATE_DEVNODE_NORMAL) == CR_SUCCESS; // egy régi párosítás bejegyzése elavult töltöttséget mutatna
      if (!here && CM_Locate_DevNodeW(&node, id, CM_LOCATE_DEVNODE_PHANTOM) != CR_SUCCESS) continue;
      GUID c; BYTE level = 0; DEVPROPTYPE type = 0; ULONG n = sizeof c; wchar_t guid[64] = L""; int battery = -1;
      if (CM_Get_DevNode_PropertyW(node, &kNodeContainer, &type, (PBYTE)&c, &n, 0) == CR_SUCCESS) StringFromGUID2(&c, guid, 64);
      n = 1; if (here && CM_Get_DevNode_PropertyW(node, &kBattery, &type, &level, &n, 0) == CR_SUCCESS && level <= 100) battery = level;
      put(L"%ls\t%ls\t%d\n", id, guid, battery);
    }
    HeapFree(GetProcessHeap(), 0, list);
  }
  return result(env);
}

/* ---------- Hang ---------- */
static bool holds(const wchar_t *s, const wchar_t *part) { size_t n = lstrlenW(part); for (; *s; s++) if (!_wcsnicmp(s, part, n)) return true; return false; }
// is_bt: 0 nem bluetoothos, 1 zene (A2DP), 2 kihangosító (telefonos minőség)
static bool bluetooth_control(IMMDeviceEnumerator *all, IMMDevice *dev, IKsControl **out, int *is_bt) {
  IDeviceTopology *t = NULL, *t2 = NULL; IConnector *c = NULL, *other = NULL; IPart *part = NULL; LPWSTR id = NULL; IMMDevice *filter = NULL;
  *is_bt = 0;
  if (SUCCEEDED(IMMDevice_Activate(dev, &kTopology, CLSCTX_ALL, NULL, (void **)&t)) && SUCCEEDED(IDeviceTopology_GetConnector(t, 0, &c)) && SUCCEEDED(IConnector_GetConnectedTo(c, &other)) && other
      && SUCCEEDED(IConnector_QueryInterface(other, &kPart, (void **)&part)) && SUCCEEDED(IPart_GetTopologyObjects(part, &t2)) && SUCCEEDED(IDeviceTopology_GetDeviceId(t2, &id)) && id) {
    if (_wcsnicmp(id, L"{2}.\\\\?\\bth", 11) == 0) *is_bt = holds(id, L"bthhfenum") || holds(id, L"0000111e") || holds(id, L"00001108") ? 2 : 1;
    if (*is_bt && out && SUCCEEDED(IMMDeviceEnumerator_GetDevice(all, id, &filter))) IMMDevice_Activate(filter, &kKsControl, CLSCTX_ALL, NULL, (void **)out);
  }
  if (filter) IMMDevice_Release(filter);
  if (id) CoTaskMemFree(id);
  if (t2) IDeviceTopology_Release(t2);
  if (part) IPart_Release(part);
  if (other) IConnector_Release(other);
  if (c) IConnector_Release(c);
  if (t) IDeviceTopology_Release(t);
  return *is_bt != 0;
}
static IMMDeviceEnumerator *enumerator(void) {
  IMMDeviceEnumerator *all = NULL;
  CoInitializeEx(NULL, COINIT_MULTITHREADED);
  return SUCCEEDED(CoCreateInstance(&CLSID_MMDeviceEnumerator, NULL, CLSCTX_ALL, &IID_IMMDeviceEnumerator, (void **)&all)) ? all : NULL;
}
// Hangvégpontok: azonosító, irány (0 kimenet, 1 mikrofon), állapot (1 él, 8 nincs csatlakoztatva), fajta (0 más, 1 bluetoothos zene, 2 kihangosító), alapértelmezett-e, tároló, név
static napi_value bt_endpoints(napi_env env, napi_callback_info info) {
  (void)info; reset();
  IMMDeviceEnumerator *all = enumerator(); if (!all) return result(env);
  for (int flow = 0; flow < 2; flow++) {
    IMMDevice *main = NULL; LPWSTR main_id = NULL; IMMDeviceCollection *list = NULL; UINT count = 0;
    if (SUCCEEDED(IMMDeviceEnumerator_GetDefaultAudioEndpoint(all, flow ? eCapture : eRender, eConsole, &main))) IMMDevice_GetId(main, &main_id);
    if (SUCCEEDED(IMMDeviceEnumerator_EnumAudioEndpoints(all, flow ? eCapture : eRender, DEVICE_STATE_ACTIVE | DEVICE_STATE_UNPLUGGED, &list))) IMMDeviceCollection_GetCount(list, &count);
    for (UINT i = 0; i < count && i < 64; i++) {
      IMMDevice *dev = NULL; LPWSTR id = NULL; DWORD state = 0; IPropertyStore *props = NULL; PROPVARIANT name, box; wchar_t guid[64] = L""; int bt = 0;
      PropVariantInit(&name); PropVariantInit(&box);
      if (SUCCEEDED(IMMDeviceCollection_Item(list, i, &dev)) && SUCCEEDED(IMMDevice_GetId(dev, &id))) {
        IMMDevice_GetState(dev, &state);
        if (SUCCEEDED(IMMDevice_OpenPropertyStore(dev, STGM_READ, &props))) { IPropertyStore_GetValue(props, &PKEY_Device_FriendlyName, &name); IPropertyStore_GetValue(props, &kContainer, &box); }
        if (box.vt == VT_CLSID && box.puuid) StringFromGUID2(box.puuid, guid, 64);
        bluetooth_control(all, dev, NULL, &bt);
        put(L"%ls\t%d\t%lu\t%d\t%d\t%ls\t%.200ls\n", id, flow, state, bt, main_id && !lstrcmpW(id, main_id), guid, name.vt == VT_LPWSTR ? name.pwszVal : L"");
      }
      PropVariantClear(&name); PropVariantClear(&box);
      if (props) IPropertyStore_Release(props);
      if (id) CoTaskMemFree(id);
      if (dev) IMMDevice_Release(dev);
    }
    if (list) IMMDeviceCollection_Release(list);
    if (main_id) CoTaskMemFree(main_id);
    if (main) IMMDevice_Release(main);
  }
  IMMDeviceEnumerator_Release(all); CoUninitialize();
  return result(env);
}
// A hangmeghajtó egyszeri csatlakoztató (1) vagy leválasztó (0) kérése egy végponton
static napi_value bt_link(napi_env env, napi_callback_info info) {
  wchar_t id[512]; uint32_t on = 0; args(env, info, id, 512, &on, NULL);
  IMMDeviceEnumerator *all = enumerator(); IMMDevice *dev = NULL; IKsControl *ks = NULL; int bt = 0; HRESULT hr = E_FAIL;
  if (all && SUCCEEDED(hr = IMMDeviceEnumerator_GetDevice(all, id, &dev))) {
    hr = E_NOTIMPL;
    if (bluetooth_control(all, dev, &ks, &bt) && ks) {
      KSPROPERTY p; ZeroMemory(&p, sizeof p); p.Set = kBtAudio; p.Id = on ? 0 : 1; p.Flags = KSPROPERTY_TYPE_GET; ULONG got = 0;
      hr = ks->lpVtbl->KsProperty(ks, &p, sizeof p, NULL, 0, &got);
    }
  }
  if (ks) ks->lpVtbl->Release(ks);
  if (dev) IMMDevice_Release(dev);
  if (all) { IMMDeviceEnumerator_Release(all); CoUninitialize(); }
  return number(env, (uint32_t)hr);
}
// Alapértelmezett kimenet vagy mikrofon. Hivatalos hívás nincs rá; ezt a felületet használják a hangváltó programok.
typedef struct Policy { const struct PolicyTable *lpVtbl; } Policy;
struct PolicyTable { HRESULT (WINAPI *QueryInterface)(Policy *, REFIID, void **); ULONG (WINAPI *AddRef)(Policy *); ULONG (WINAPI *Release)(Policy *); void *others[10]; HRESULT (WINAPI *SetDefaultEndpoint)(Policy *, PCWSTR, ERole); };
static napi_value bt_default(napi_env env, napi_callback_info info) {
  static const GUID cls = { 0x870af99c, 0x171d, 0x4f9e, { 0xaf, 0x0d, 0xe6, 0x3d, 0xf4, 0x0c, 0x2b, 0xc9 } }, iid = { 0xf8679f50, 0x850a, 0x41cf, { 0x9c, 0x72, 0x43, 0x0f, 0x29, 0x02, 0x90, 0xc8 } };
  wchar_t id[512]; args(env, info, id, 512, NULL, NULL);
  Policy *p = NULL; HRESULT hr; CoInitializeEx(NULL, COINIT_MULTITHREADED);
  if (SUCCEEDED(hr = CoCreateInstance(&cls, NULL, CLSCTX_ALL, &iid, (void **)&p))) { hr = p->lpVtbl->SetDefaultEndpoint(p, id, eConsole); p->lpVtbl->SetDefaultEndpoint(p, id, eMultimedia); /* a hívásokhoz választott eszközt nem bántja */ p->lpVtbl->Release(p); }
  CoUninitialize();
  return number(env, (uint32_t)hr);
}

/* ---------- PlayStation-kontroller fénysávja ---------- */
// A csomagok felépítése a Linux hid-playstation meghajtójából való. A végükön CRC-32 van, a 0xA2 fejléccel együtt számolva.
static uint32_t crc32(const BYTE *b, int n) {
  uint32_t c = 0xffffffff; const BYTE head = 0xa2;
  for (int i = -1; i < n; i++) { c ^= i < 0 ? head : b[i]; for (int j = 0; j < 8; j++) c = c & 1 ? (c >> 1) ^ 0xedb88320 : c >> 1; }
  return ~c;
}
static DWORD pad_send(HANDLE h, BYTE *b, int size) {
  uint32_t c = crc32(b, 74); for (int i = 0; i < 4; i++) b[74 + i] = (BYTE)(c >> (8 * i));
  OVERLAPPED o; ZeroMemory(&o, sizeof o); o.hEvent = CreateEventW(NULL, TRUE, FALSE, NULL); DWORD n = 0, code = 0;
  if (!WriteFile(h, b, (DWORD)size, NULL, &o)) code = GetLastError();
  if (code == ERROR_IO_PENDING) { code = 0; if (WaitForSingleObject(o.hEvent, 1000) != WAIT_OBJECT_0) { CancelIoEx(h, &o); code = ERROR_TIMEOUT; } if (!GetOverlappedResult(h, &o, &n, TRUE) && !code) code = GetLastError(); }
  CloseHandle(o.hEvent);
  if (code && HidD_SetOutputReport(h, b, 78)) code = 0; // némelyik illesztőprogram csak így fogadja
  return code;
}
// Cím szerint keresi meg a kontrollert (Bluetoothon a sorozatszáma a címe), és beállítja a színét
static napi_value bt_padcolor(napi_env env, napi_callback_info info) {
  wchar_t address[32]; uint32_t rgb = 0; args(env, info, address, 32, &rgb, NULL);
  GUID hid; HidD_GetHidGuid(&hid); ULONG size = 0; DWORD code = ERROR_NOT_FOUND;
  if (CM_Get_Device_Interface_List_SizeW(&size, &hid, NULL, CM_GET_DEVICE_INTERFACE_LIST_PRESENT) != CR_SUCCESS || size < 2) return number(env, code);
  wchar_t *list = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, (size + 1) * sizeof(wchar_t)); if (!list) return number(env, ERROR_OUTOFMEMORY);
  if (CM_Get_Device_Interface_ListW(&hid, NULL, list, size, CM_GET_DEVICE_INTERFACE_LIST_PRESENT) == CR_SUCCESS) for (wchar_t *p = list; *p; p += lstrlenW(p) + 1) {
    HANDLE h = CreateFileW(p, 0, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING, 0, NULL); if (h == INVALID_HANDLE_VALUE) continue;
    HIDD_ATTRIBUTES a; ZeroMemory(&a, sizeof a); a.Size = sizeof a; wchar_t serial[128] = L"", plain[32] = L""; int n = 0; PHIDP_PREPARSED_DATA pre = NULL; HIDP_CAPS caps; ZeroMemory(&caps, sizeof caps);
    bool ours = HidD_GetAttributes(h, &a) && a.VendorID == 0x054c && HidD_GetSerialNumberString(h, serial, sizeof serial - 2);
    if (ours && HidD_GetPreparsedData(h, &pre)) { HidP_GetCaps(pre, &caps); HidD_FreePreparsedData(pre); }
    CloseHandle(h);
    for (wchar_t *s = serial; *s && n < 31; s++) if (*s != L':' && *s != L'-') plain[n++] = *s;
    if (!ours || _wcsicmp(plain, address)) continue;
    h = CreateFileW(p, GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING, FILE_FLAG_OVERLAPPED, NULL);
    if (h == INVALID_HANDLE_VALUE) { code = GetLastError(); continue; }
    BYTE b[1024]; ZeroMemory(b, sizeof b); int length = caps.OutputReportByteLength > 78 && caps.OutputReportByteLength <= 1024 ? caps.OutputReportByteLength : 78; BYTE r = (BYTE)(rgb >> 16), g = (BYTE)(rgb >> 8), bl = (BYTE)rgb;
    if (a.ProductID == 0x0ce6 || a.ProductID == 0x0df2) { // PS5: előbb a saját induló fényét kell lekapcsolni
      b[0] = 0x31; b[2] = 0x10; b[3 + 38] = 0x02; b[3 + 41] = 0x02; code = pad_send(h, b, length);
      ZeroMemory(b, sizeof b); b[0] = 0x31; b[1] = 0x10; b[2] = 0x10; b[4] = 0x04; b[3 + 44] = r; b[3 + 45] = g; b[3 + 46] = bl; if (!code) code = pad_send(h, b, length);
    } else { b[0] = 0x11; b[1] = 0xc4; b[3] = 0x02; b[8] = r; b[9] = g; b[10] = bl; code = pad_send(h, b, length); }
    CloseHandle(h); break;
  }
  HeapFree(GetProcessHeap(), 0, list);
  return number(env, code);
}

/* ---------- Windows-szolgáltatások és a rádió kapcsolója ---------- */
static napi_value bt_winservice(napi_env env, napi_callback_info info) {
  wchar_t name[128]; args(env, info, name, 128, NULL, NULL); SERVICE_STATUS st; DWORD out = 0; ZeroMemory(&st, sizeof st);
  SC_HANDLE m = OpenSCManagerW(NULL, NULL, SC_MANAGER_CONNECT), s = m ? OpenServiceW(m, name, SERVICE_QUERY_STATUS) : NULL;
  if (s && QueryServiceStatus(s, &st)) out = st.dwCurrentState;
  if (s) CloseServiceHandle(s);
  if (m) CloseServiceHandle(m);
  return number(env, out); // 4: fut, 1: áll, 0: nincs ilyen
}
// WinRT kézzel: a táblák sorrendje a Windows.Devices.Radios leírásából való
typedef struct Rt { void *const *v; } Rt;
#define VCALL(o, i, types, ...) ((HRESULT (WINAPI *) types)(o)->v[i])(__VA_ARGS__)
#define FREE(o) do { if (o) ((ULONG (WINAPI *)(Rt *))(o)->v[2])(o); } while (0)
static bool finish(Rt *op) { // megvárja az aszinkron műveletet, legfeljebb 5 mp-ig
  static const GUID async = { 0x36, 0, 0, { 0xc0, 0, 0, 0, 0, 0, 0, 0x46 } };
  Rt *i = NULL; int status = 0; if (FAILED(VCALL(op, 0, (Rt *, REFIID, void **), op, &async, (void **)&i))) return false;
  for (int n = 0; n < 250 && status == 0; n++) { if (FAILED(VCALL(i, 7, (Rt *, int *), i, &status))) break; if (status == 0) Sleep(20); }
  FREE(i); return status == 1;
}
// Paraméter: 0 lekérdez, 1 bekapcsol, 2 kikapcsol. Válasz: 0 nincs rádió, 1 be, 2 ki, 3 letiltva, 9 nem elérhető
static napi_value bt_power(napi_env env, napi_callback_info info) {
  uint32_t want = 0; args(env, info, NULL, 0, &want, NULL);
  static const GUID statics = { 0x5fb6a12e, 0x67cb, 0x46ae, { 0xaa, 0xe9, 0x65, 0x91, 0x9f, 0x86, 0xef, 0xf4 } };
  HMODULE m = LoadLibraryExW(L"combase.dll", NULL, LOAD_LIBRARY_SEARCH_SYSTEM32); uint32_t out = 9; if (!m) return number(env, out);
  HRESULT (WINAPI *init)(int) = (void *)GetProcAddress(m, "RoInitialize"); HRESULT (WINAPI *factory)(void *, REFIID, void **) = (void *)GetProcAddress(m, "RoGetActivationFactory");
  HRESULT (WINAPI *string)(const wchar_t *, UINT32, void **) = (void *)GetProcAddress(m, "WindowsCreateString"); HRESULT (WINAPI *drop)(void *) = (void *)GetProcAddress(m, "WindowsDeleteString");
  if (!init || !factory || !string || !drop) return number(env, out);
  init(1);
  static const wchar_t cls[] = L"Windows.Devices.Radios.Radio"; void *name = NULL; Rt *f = NULL, *op = NULL, *list = NULL; UINT32 count = 0;
  string(cls, sizeof cls / 2 - 1, &name);
  if (SUCCEEDED(factory(name, &statics, (void **)&f)) && SUCCEEDED(VCALL(f, 9, (Rt *, Rt **), f, &op))) { finish(op); FREE(op); op = NULL; }
  if (f && SUCCEEDED(VCALL(f, 6, (Rt *, Rt **), f, &op)) && finish(op) && SUCCEEDED(VCALL(op, 8, (Rt *, Rt **), op, &list)) && list) {
    out = 0; VCALL(list, 7, (Rt *, UINT32 *), list, &count);
    for (UINT32 i = 0; i < count; i++) {
      Rt *r = NULL, *set = NULL; int kind = -1, state = 0; if (FAILED(VCALL(list, 6, (Rt *, UINT32, Rt **), list, i, &r)) || !r) continue;
      VCALL(r, 11, (Rt *, int *), r, &kind);
      if (kind == 3) { if (want && SUCCEEDED(VCALL(r, 6, (Rt *, int, Rt **), r, (int)want, &set)) && set) { finish(set); FREE(set); } VCALL(r, 9, (Rt *, int *), r, &state); out = (uint32_t)state; }
      FREE(r);
    }
  }
  FREE(list); FREE(op); FREE(f); if (name) drop(name);
  return number(env, out);
}

#define LOAD(var, name) if (!(var = (void *)GetProcAddress(host, name))) return exports
__declspec(dllexport) int32_t node_api_module_get_api_version_v1(void) { return 8; }
__declspec(dllexport) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  HMODULE host = GetModuleHandleW(NULL);
  LOAD(get_cb_info, "napi_get_cb_info"); LOAD(get_uint32, "napi_get_value_uint32"); LOAD(get_string, "napi_get_value_string_utf16");
  LOAD(make_uint32, "napi_create_uint32"); LOAD(make_string, "napi_create_string_utf16"); LOAD(make_function, "napi_create_function"); LOAD(set_named, "napi_set_named_property");
  const struct { const char *name; napi_callback fn; } list[] = { { "radio", bt_radio }, { "devices", bt_devices }, { "pair", bt_pair }, { "pairState", bt_pair_state }, { "service", bt_service }, { "remove", bt_remove }, { "drop", bt_drop }, { "padColor", bt_padcolor }, { "nodes", bt_nodes }, { "endpoints", bt_endpoints }, { "link", bt_link }, { "setDefault", bt_default }, { "winService", bt_winservice }, { "power", bt_power } };
  for (size_t i = 0; i < sizeof list / sizeof *list; i++) { napi_value f = NULL; if (make_function(env, list[i].name, (size_t)-1, list[i].fn, NULL, &f) == 0) set_named(env, exports, list[i].name, f); }
  return exports;
}
