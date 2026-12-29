"""3ds Max 파일(.max)을 풀어 안의 흐름(stream)들을 따로 놓습니다. Scene.bin에 모양이 들어 있습니다.

    python -I maxls.py KS_3010_max.max <흐름을 놓을 폴더>
"""
import sys, zlib, struct, olefile
src, out = sys.argv[1], sys.argv[2]
o = olefile.OleFileIO(src)
for e in o.listdir():
    s = o.openstream(e).read()
    head = s[:16].hex()
    print('/'.join(repr(x) for x in e), len(s), head)
    name = '_'.join(c if c.isalnum() else '_' for c in '/'.join(e))
    if s[:2] == b'\x1f\x8b' or s[4:6] == b'\x1f\x8b':
        try:
            s = zlib.decompress(s, zlib.MAX_WBITS | 32)
            print('   unpacked', len(s))
        except Exception as x: print('   ', x)
    open(out + '/' + name.replace('_', '') + '.bin', 'wb').write(s)
m = o.get_metadata()
for k in ('title','author','last_saved_by','create_time','last_saved_time','creating_application','comments','keywords','company'):
    print(k, '=', getattr(m, k, None))
