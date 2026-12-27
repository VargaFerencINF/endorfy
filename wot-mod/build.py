# Python 2.7-tel futtasd: a jatek csak ezzel a valtozattal leforditott modot tolti be.
#   python2.7 wot-mod/build.py   ->  desktop/kopogo.wotmod
# A .pyc fejlecebe ido helyett a forras CRC-je kerul, igy a teszt eszreveszi, ha a ketto elter.
import imp, marshal, os, struct, sys, zipfile, zlib
here = os.path.dirname(os.path.abspath(__file__))
assert sys.version_info[:2] == (2, 7), 'Python 2.7 kell'
source = open(os.path.join(here, 'mod_kopogo.py'), 'rb').read()
code = imp.get_magic() + struct.pack('<I', zlib.crc32(source) & 0xffffffff) + marshal.dumps(compile(source, 'mod_kopogo.py', 'exec'))
meta = '<root>\n  <id>kopogo.lights</id>\n  <version>1.0.0</version>\n  <name>Kopogo</name>\n  <description>A sajat tankod allapota a billentyuzet fenyeihez</description>\n</root>\n'
with zipfile.ZipFile(os.path.join(here, '..', 'desktop', 'kopogo.wotmod'), 'w', zipfile.ZIP_STORED) as z:
    for name, data in (('meta.xml', meta), ('res/scripts/client/gui/mods/mod_kopogo.pyc', code)):
        z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), data)
print('kesz')
