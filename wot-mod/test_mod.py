# A modot a jatek helyett utanzott modulokkal futtatja (Python 2.7 es 3 alatt is).
import json, os, socket, sys, types
sys.dont_write_bytecode = True
class Ev(object):
    def __init__(self): self.h = []
    def __iadd__(self, f): self.h.append(f); return self
    def __call__(self, *a): [f(*a) for f in self.h]
class O(object):
    def __init__(self, **k): self.__dict__.update(k)
later, now = [], [0.0]
player = [None]
tank = O(health=1500, maxHealth=1500, getSpeed=lambda: 12.34)
bw = types.ModuleType('BigWorld')
bw.callback = lambda t, f: later.append(f) or len(later); bw.cancelCallback = lambda i: None
bw.player = lambda: player[0]; bw.entity = lambda i: tank if i == 7 else None; bw.serverTime = lambda: 100.0
pe = types.ModuleType('PlayerEvents'); pe.g_playerEvents = O(onObservedByEnemy=Ev(), onRoundFinished=Ev())
co = types.ModuleType('constants'); co.DIRECT_DETECTION_TYPE = O(SIGHT_POINTER_IN_SECTOR=90, SIGHT_POINTER_DETECTION=91)
sys.modules.update({'BigWorld': bw, 'PlayerEvents': pe, 'constants': co})
rx = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); rx.bind(('127.0.0.1', 0)); rx.settimeout(2)
if len(sys.argv) > 1:
    import zipfile, marshal
    code = zipfile.ZipFile(sys.argv[1]).read('res/scripts/client/gui/mods/mod_kopogo.pyc'); mod = types.ModuleType('mod_kopogo'); exec(marshal.loads(code[8:]), mod.__dict__)
else:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import mod_kopogo as mod
mod.ADDRESS = rx.getsockname()
def step(): later.pop(0)(); return json.loads(rx.recv(4096).decode())
mod.init(); assert json.loads(rx.recv(4096).decode()) == {'state': 'hangar'}
shells = [[30, 1]]; left = [0.0]
fb = O(onPlayerFeedbackReceived=Ev())
ammo = O(getGunReloadingState=lambda: O(getTimeLeft=lambda: left[0], getBaseValue=lambda: 8.0), getCurrentShellCD=lambda: 5, getCurrentShells=lambda: tuple(shells[0]), getGunSettings=lambda: O(clip=O(size=1)))
player[0] = O(team=1, playerVehicleID=7, arena=O(period=3, periodEndTime=160.0), guiSessionProvider=O(shared=O(feedback=fb, ammo=ammo, vehicleState=O(getStateValue=lambda i: i == 1))))
a = step(); assert (a['health'], a['speed'], a['left'], a['fire'], a['count']['shot']) == (1500, 12.3, 60.0, True, 0), a
shells[0] = [29, 1]; left[0] = 7.5; a = step(); assert a['count']['shot'] == 1 and a['reload'] == 7.5 and a['reloadBase'] == 8.0
fb.onPlayerFeedbackReceived([O(getBattleEventType=lambda: 7), O(getBattleEventType=lambda: 8), O(getBattleEventType=lambda: 5), O(getBattleEventType=lambda: 0)])
pe.g_playerEvents.onObservedByEnemy(1, True); pe.g_playerEvents.onObservedByEnemy(90, True); pe.g_playerEvents.onRoundFinished(1, 2)
a = step(); assert a['count'] == {'shot': 1, 'hit': 1, 'kill': 1, 'block': 1, 'seen': 1} and a['win'] == 'win', a
assert len(fb.onPlayerFeedbackReceived.h) == 1
del player[0].guiSessionProvider.shared.ammo; a = step(); assert a['health'] == 1500 and 'reload' not in a  # ha a jatek valtozik, a tobbi megy tovabb
player[0].guiSessionProvider = None; assert step() == {'state': 'hangar'}
player[0] = None; assert step() == {'state': 'hangar'}
mod.fini(); print('mod rendben, Python %d.%d' % sys.version_info[:2])
