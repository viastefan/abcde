import cairosvg, io
from PIL import Image
S=open('/tmp/brand/s-path2.txt').read().strip()
VH=124.49799196787149
def svg(size, sh, rounded=0, bg=True, fg='#fff', mono=False):
    # S centered; sh = S height as fraction of size
    h=size*sh; sc=h/VH; w=100*sc
    tx=(size-w)/2; ty=(size-h)/2
    rx=size*rounded
    bgs=''
    if bg:
        bgs=f'''<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#030f45"/><stop offset=".55" stop-color="#06256c"/><stop offset="1" stop-color="#0a5a8c"/></linearGradient>
<radialGradient id="b" cx=".92" cy=".98" r=".78"><stop offset="0" stop-color="#18a8a2"/><stop offset=".45" stop-color="#0c8697" stop-opacity=".75"/><stop offset="1" stop-color="#0a5a8c" stop-opacity="0"/></radialGradient>
<radialGradient id="c" cx=".05" cy=".02" r=".5"><stop offset="0" stop-color="#2a0f6e" stop-opacity=".5"/><stop offset="1" stop-color="#2a0f6e" stop-opacity="0"/></radialGradient>
<clipPath id="k"><rect width="{size}" height="{size}" rx="{rx}"/></clipPath></defs>
<g clip-path="url(#k)"><rect width="{size}" height="{size}" fill="url(#a)"/><rect width="{size}" height="{size}" fill="url(#b)"/><rect width="{size}" height="{size}" fill="url(#c)"/></g>'''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{bgs}<g transform="translate({tx},{ty}) scale({sc})"><path fill="{fg}" d="{S}"/></g></svg>'
def png(path,size,sh,rounded=0,bg=True,fg='#fff'):
    cairosvg.svg2png(bytestring=svg(size,sh,rounded,bg,fg).encode(),write_to=path,output_width=size,output_height=size)
import os
os.makedirs('out',exist_ok=True)
png('out/icon-1024.png',1024,.56)                       # iOS, vollflaechig
png('out/icon-512.png',512,.56); png('out/icon-192.png',192,.56)
png('out/icon-maskable-512.png',512,.46)
png('out/apple-touch-icon.png',180,.56)
png('out/desktop-icon.png',1024,.56,rounded=.2237)
# Favicons: abgerundet
for n in (16,32,48,64,192): png(f'out/fav-{n}.png',n,.60 if n<=48 else .56,rounded=.2237)
# Android: Foreground (nur S, Safe-Zone 66%) 432px, Hintergrund = Verlauf (PNG)
png('out/ic_launcher_foreground.png',432,.40,bg=False)
png('out/ic_launcher_bg.png',432,.40,rounded=0)
# favicon svg
open('out/favicon.svg','w').write(svg(100,.60,rounded=.2237).replace('width="100" height="100"','width="100" height="100"'))
