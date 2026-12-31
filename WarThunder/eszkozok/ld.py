import zipfile,io,struct,numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
Z='MUNKA/wtdl/'
def load(n,f):
    b=zipfile.ZipFile(Z+n+'/a.zip').read(f)
    if f.endswith('.dds') and b[84:88]==b'\0\0\0\0':
        H,W=struct.unpack('<II',b[12:20]); print(f,'maszkok',[hex(v) for v in struct.unpack('<5I',b[88:108])])
        return Image.fromarray(np.frombuffer(b,np.uint8,W*H*4,128).reshape(H,W,4)[...,[2,1,0,3]].copy())
    return Image.open(io.BytesIO(b))
