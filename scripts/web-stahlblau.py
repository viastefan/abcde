# Graublau #5d7a98 → Stahlblau #3f6fae (Stefan, 26.12.2026, 15:21). Mehrfach ausführbar. Logo bleibt.
import re,sys,colorsys,pathlib
def f(r,g,b):
    if (r,g,b) in {(93,122,152),(94,123,153),(93,122,151),(93,121,152),(93,121,151),(93,121,153)}: return (63,111,174)
    h,l,s=colorsys.rgb_to_hls(r/255,g/255,b/255);h*=360
    if max(r,g,b)>255 or not(208<=h<=214.6 and .22<=s<=.39 and .2<=l<=.9): return None
    n=l*.97 if l<.6 else l
    return tuple(round(v*255) for v in colorsys.hls_to_rgb(216/360,n,.47))
def hx(m):
    x=m[1];c=f(*(int(x[i:i+2],16) for i in (0,2,4)));return m[0] if not c else '#%02x%02x%02x'%c+x[6:]
def rg(m):
    c=f(int(m[2]),int(m[4]),int(m[6]));return m[0] if not c else f'{m[1]}{c[0]}{m[3]}{c[1]}{m[5]}{c[2]}'
n=0
for q in pathlib.Path(sys.argv[1]).rglob('*'):
    if q.suffix not in('.css','.tsx','.ts') or q.name in('BrandLogo.tsx','Logo.tsx','LogoMark.tsx'):continue
    t=o=q.read_text()
    t=re.sub(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6})(?![0-9a-zA-Z_-])',hx,t)
    t=re.sub(r'(rgba?\(\s*)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(?=[\s,/)])',rg,t)
    t=re.sub(r'(:\s*)(\d{1,3})( )(\d{1,3})( )(\d{1,3})(?=\s*[;}])',rg,t)
    if t!=o:q.write_text(t);n+=1
print('geändert',n)
