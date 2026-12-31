# Rechnet die gemalten Hintergründe (public/media/gemalt). Erst: gcc -O3 -march=native -ffast-math -fopenmp scripts/malen.c -o scripts/malen -lm, dann: python3 scripts/malen.py public/media/gemalt
import subprocess,sys,cv2,numpy as np,os
# kräftig: für weiße Schrift und hinter App-Fenstern. hell: für dunkle Schrift. tief: durchgehend blau, für Kästen mit viel weißer Schrift.
A='0:2a71cc .17:3785e2 .38:4b9bf0 .55:86bffa .70:c6e1fe .84:ffffff .94:fcf6e8 1:f5e8c9'
HELL='0:a9d2fd .26:c8e1fe .5:e2effe .72:f6faff .86:ffffff .95:fcf7ea 1:f6eedd'
TIEF='0:2a71cc .22:3480de .46:4391ec .7:5ba5f4 .88:7ab6f9 1:93c6fb'
ROSA='0:f6b4cc .22:f9c9da .46:fcdfe9 .7:fef2f6 .86:ffffff 1:fdf6ee'
SAND='0:ecdfc5 .16:f2e7d2 .36:f6eedd .56:fbf6ea .74:f8f1e2 .88:edf2f8 1:d8e5f7'
Z=sys.argv[1]; NUR=sys.argv[2:]
B={'morgen':'187 .35 1.7 .34 260 .8 .02','fluss':'151 .1 1.3 .34 260 .85 0','seide':'71 .25 1.0 .34 260 .85 0','segel':'58 -.7 1.8 .36 220 1 0','quelle':'7 .5 1.3 .34 200 1 -.03','fluegel':'104 .8 2 .36 260 .8 0','duene':'133 -.2 2 .36 260 .9 -.02','muschel':'166 -.5 1.4 .34 240 .9 0'}
L={'luft':'205 .3 1.2 .26 260 .7 .04','nebel':'214 -.5 1.5 .26 240 .75 -.02','perle':'262 .9 1.2 .26 240 .75 .02','feder':'238 -.15 1.8 .28 260 .75 0','licht':'247 .55 1.1 .26 280 .65 .04'}
S={'sand':'83 .6 1.7 .3 260 .8 .02'}
R={'rose':'366 .5 1.3 .28 260 .75 .02'}
T={'meer':'311 .3 1.4 .34 260 .8 .02','strom':'327 -.6 1.6 .34 240 .85 .02','tinte':'342 .9 1.3 .34 240 .85 0'}
W,H=2200,1375
for n,p in {**B,**L,**T,**R,**S}.items():
    if NUR and n not in NUR: continue
    F=ROSA if n in R else SAND if n in S else HELL if n in L else TIEF if n in T else A
    p=p.split();roh=subprocess.run([os.path.join(os.path.dirname(os.path.abspath(__file__)),'malen'),p[0],str(W),str(H),F,*p[1:]],stdout=subprocess.PIPE).stdout
    a=np.frombuffer(roh[-W*H*3:],np.uint8).reshape(H,W,3)[:,:,::-1].copy()
    rs=np.random.RandomState(int(p[0]));m=cv2.resize(rs.rand(4,6).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC);m=np.clip((m-.46)/.3,0,1);m=(m*m*(3-2*m)*255).astype(np.uint8)
    k=cv2.resize(cv2.GaussianBlur(cv2.resize(a,(W//4,H//4),interpolation=cv2.INTER_AREA),(0,0),7),(W,H),interpolation=cv2.INTER_CUBIC)
    m3=cv2.merge([m]*3);o=cv2.add(cv2.multiply(a,255-m3,scale=1/255.),cv2.multiply(k,m3,scale=1/255.))
    cv2.imwrite(f'{Z}/{n}.webp',o,[cv2.IMWRITE_WEBP_QUALITY,86 if n in {**L,**R,**S} else 76]);cv2.imwrite(f'{Z}/{n}-m.webp',cv2.resize(o,(1000,625),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,84 if n in {**L,**R,**S} else 74])
    print(n,os.path.getsize(f'{Z}/{n}.webp')//1024,os.path.getsize(f'{Z}/{n}-m.webp')//1024,flush=True)
