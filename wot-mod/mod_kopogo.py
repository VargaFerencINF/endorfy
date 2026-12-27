# -*- coding: utf-8 -*-
# Kopogo: a SAJAT tankod allapotat kuldi el erre a gepre (127.0.0.1), hogy a billentyuzet kovethesse.
# Nem jelenit meg semmit a jatekban, nem avatkozik be, nem csatlakozik az internetre,
# es az ellenfelekrol semmit nem kuld. Barmilyen hiba eseten csendben kimarad.
import json
import socket

import BigWorld

ADDRESS = ('127.0.0.1', 38273)
PERIOD = 0.1
FIRE = 1  # VEHICLE_VIEW_STATE.FIRE
BLOCKED, HIT, KILL = 5, 7, 8  # BATTLE_EVENT_TYPE: TANKING, DAMAGE, KILL
BATTLE = 3  # ARENA_PERIOD.BATTLE


def _quiet(default=None):
    def wrap(fn):
        def safe(*args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except Exception:
                return default
        return safe
    return wrap


class Kopogo(object):

    def __init__(self):
        self.socket = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.socket.setblocking(0)
        self.timer = None
        self.feedback = None
        self.pointer = ()
        self.reset(None)

    def reset(self, arena):
        self.arena = arena
        self.win = None
        self.shells = None
        self.counts = {'shot': 0, 'hit': 0, 'kill': 0, 'block': 0, 'seen': 0}

    @_quiet()
    def start(self):
        self.listen()
        self.loop()

    @_quiet()
    def listen(self):
        from PlayerEvents import g_playerEvents
        g_playerEvents.onObservedByEnemy += self.onSeen
        g_playerEvents.onRoundFinished += self.onFinished
        from constants import DIRECT_DETECTION_TYPE as kinds
        # Ezekhez a jatek mas jelzest mutat, nem a lampat
        self.pointer = (getattr(kinds, 'SIGHT_POINTER_IN_SECTOR', None), getattr(kinds, 'SIGHT_POINTER_DETECTION', None))

    @_quiet()
    def stop(self):
        if self.timer is not None:
            BigWorld.cancelCallback(self.timer)
            self.timer = None
        self.socket.close()

    def loop(self):
        self.timer = BigWorld.callback(PERIOD, self.loop)
        self.send(self.read() or {'state': 'hangar'})

    @_quiet()
    def send(self, data):
        self.socket.sendto(json.dumps(data).encode('utf-8'), ADDRESS)

    @_quiet()
    def onSeen(self, kind, visible=True, *args, **kwargs):
        if visible and kind not in self.pointer:
            self.counts['seen'] += 1

    @_quiet()
    def onFinished(self, winner, *args, **kwargs):
        team = BigWorld.player().team
        self.win = 'draw' if not winner else ('win' if winner == team else 'loss')

    @_quiet()
    def onFeedback(self, events):
        for event in events:
            name = {HIT: 'hit', KILL: 'kill', BLOCKED: 'block'}.get(event.getBattleEventType())
            if name:
                self.counts[name] += 1

    @_quiet()
    def follow(self, feedback):
        if feedback is not None and feedback is not self.feedback:
            self.feedback = feedback
            feedback.onPlayerFeedbackReceived += self.onFeedback

    @_quiet()
    def gun(self, shared, period):
        ammo = shared.ammo
        reload = ammo.getGunReloadingState()
        out = {'reload': round(reload.getTimeLeft(), 2), 'reloadBase': round(reload.getBaseValue(), 2)}
        kind = ammo.getCurrentShellCD()
        total, clip = ammo.getCurrentShells()
        out['ammo'], out['clip'], out['clipSize'] = total, clip, ammo.getGunSettings().clip.size
        if self.shells is not None and self.shells[0] == kind and period == BATTLE and 0 <= total < self.shells[1]:
            self.counts['shot'] += 1
        self.shells = (kind, total)
        return out

    @_quiet()
    def read(self):
        player = BigWorld.player()
        arena = getattr(player, 'arena', None)
        own = getattr(player, 'playerVehicleID', None)
        if arena is None or not own:
            return None
        if arena is not self.arena:
            self.reset(arena)
        out = {'state': 'battle', 'period': arena.period, 'left': round(max(0, arena.periodEndTime - BigWorld.serverTime()), 1), 'win': self.win}
        vehicle = BigWorld.entity(own)
        if vehicle is not None:
            out['health'] = max(0, vehicle.health)
            out['maxHealth'] = vehicle.maxHealth
            out['speed'] = self.speed(vehicle)
        shared = player.guiSessionProvider.shared
        self.follow(shared.feedback)
        out.update(self.gun(shared, arena.period) or {})
        out['fire'] = bool(self.burning(shared))
        out['count'] = self.counts
        return out

    @_quiet(0)
    def speed(self, vehicle):
        return round(vehicle.getSpeed(), 1)

    @_quiet(False)
    def burning(self, shared):
        return shared.vehicleState.getStateValue(FIRE)


_kopogo = None


@_quiet()
def init():
    global _kopogo
    _kopogo = Kopogo()
    _kopogo.start()


@_quiet()
def fini():
    if _kopogo is not None:
        _kopogo.stop()
