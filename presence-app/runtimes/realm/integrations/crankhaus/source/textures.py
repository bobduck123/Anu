"""Surface maps for the Crankhaus place.

  python source/textures.py <cc0 map folder> <output folder>

Photographs were used only to choose colour, scale and wear. No photograph is read or copied here.
Base detail comes from Poly Haven CC0 maps; patterns, rugs, artwork and lettering are drawn by this script.
"""
import sys,math,os
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
SRC,OUT=sys.argv[1:3];os.makedirs(OUT,exist_ok=True)
R=np.random.default_rng(41)

def load(n,size=None):
    im=Image.open(f'{SRC}/{n}.webp').convert('RGB')
    if size:im=im.resize((size,size),Image.LANCZOS)
    return np.asarray(im,np.float32)/255
def save(n,a,q=86,lossless=False):
    Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f'{OUT}/{n}.webp',quality=q,method=6,lossless=lossless)
def noise(h,w,cell,octaves=5,seed=0,wrap=True):
    r=np.random.default_rng(seed);out=np.zeros((h,w),np.float32);amp=1;tot=0
    for o in range(octaves):
        gh,gw=max(1,round(h/cell)),max(1,round(w/cell));g=r.random((gh,gw)).astype(np.float32)
        g=np.pad(g,2,mode='wrap' if wrap else 'reflect')
        y,x=np.mgrid[0:h,0:w].astype(np.float32);out+=amp*nd.map_coordinates(g,[y*gh/h+2,x*gw/w+2],order=3,mode='nearest');tot+=amp;amp*=.55;cell=max(2,cell/2)
    return out/tot
def step(x,a,b):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def mix(a,b,t):t=t[...,None] if np.ndim(t)==2 else t;return a*(1-t)+np.asarray(b,np.float32)*t
def normal(height,strength,wrap=True):
    m='wrap' if wrap else 'nearest';dx=nd.sobel(height,1,mode=m)*strength/8;dy=nd.sobel(height,0,mode=m)*strength/8
    n=np.stack([-dx,dy,np.ones_like(dx)],-1);return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5
def cracks(h,w,cells,seed,wrap=True):
    r=np.random.default_rng(seed);p=r.random((cells,2))*[h,w];pts=np.concatenate([p+[a*h,b*w] for a in(-1,0,1) for b in(-1,0,1)]) if wrap else p
    from scipy.spatial import cKDTree
    y,x=np.mgrid[0:h,0:w].astype(np.float32);k=h/14
    y+=(noise(h,w,h/9,5,seed+1)-.5)*k*2.2;x+=(noise(h,w,h/9,5,seed+2)-.5)*k*2.2
    d,_=cKDTree(pts).query(np.stack([y,x],-1).reshape(-1,2),k=2,workers=-1);return (d[:,1]-d[:,0]).reshape(h,w)
def srgb(*c):return np.array(c,np.float32)/255
def tiled(tex,h,w,ppm,size,seed):
    """Fill a large unique surface from a repeating map, blending two offset copies so that the repeat does not show."""
    n=tex.shape[0];y,x=np.mgrid[0:h,0:w].astype(np.float32);k=n/(size*ppm)
    def s(a,ox,oy):c,q=math.cos(a),math.sin(a);u=(x*c-y*q)*k+ox;v=(x*q+y*c)*k+oy;return tex[(v.astype(int))%n,(u.astype(int))%n]
    return mix(s(0,0,0),s(1.1,390,170),step(noise(h,w,ppm*1.3,3,seed,False),.44,.56))

# --- Facade paint: cream over ochre render, with hairline cracks and flaked islands. 3 m repeat.
n=2048;base=load('painted_plaster_wall_diff',n).mean(-1);base=(base-base.mean());big=noise(n,n,700,5,3);fine=noise(n,n,60,5,4)
c1=cracks(n,n,34,11);c2=cracks(n,n,150,12);area=step(noise(n,n,520,4,13),.50,.66)
line=(1-step(c1,1.2,4.2))*step(noise(n,n,260,4,14),.40,.56)+(1-step(c2,.8,3.0))*area*.8
flake=step(noise(n,n,74,6,15)-.20*(1-area)+.05*(c1<14),.722,.735)
col=mix(np.ones((n,n,3),np.float32)*srgb(240,238,229),srgb(226,219,200),step(big,.42,.72)*.5);col+=base[...,None]*.35+(fine-.5)[...,None]*.035
under=mix(np.ones((n,n,3),np.float32)*srgb(206,184,146),srgb(160,150,134),step(noise(n,n,90,4,16),.45,.6))
rim=np.clip(nd.gaussian_filter(flake,5)-flake,0,1);col=mix(col,under,flake);col=mix(col,srgb(120,104,84),np.clip(line,0,1)*.46);col*=1-rim[...,None]*.5
streak=step(nd.gaussian_filter1d(noise(n,n,26,3,17),150,axis=0,mode='wrap'),.515,.56);col=mix(col,srgb(176,164,140),streak*.10)
save('paint-diff',col);save('paint-nor',normal(nd.gaussian_filter(-flake*2.2-np.clip(line,0,1)*1.6+fine*.8,1),2.4),90)
# Interior plaster: the same age, warmer and dirtier.
g=load('grey_plaster_02_diff',1024);gm=g.mean(-1);m=step(noise(1024,1024,170,6,21),.615,.64)
p=np.ones((1024,1024,3),np.float32)*srgb(214,208,194)+(load('painted_plaster_wall_diff',1024).mean(-1)-.68)[...,None]*.5;p=mix(p,g*srgb(205,190,165)*1.15,m);p*=1-.35*np.clip(nd.gaussian_filter(m,6)-m,0,1)[...,None]
save('plaster-diff',p);save('plaster-nor',normal(nd.gaussian_filter(-m*2+gm*m*3,1),2.5),90)

# --- Brick. 1.2 m repeat. One colour-graded for the interior, one painted for the lane wall.
b=load('brick_wall_001_diff',1024);lum=b.mean(-1,keepdims=True);d=lum+(b-lum)*.26;d=d*srgb(240,214,200)*1.42
res=step(noise(1024,1024,120,6,31),.50,.68)*.5+step(noise(1024,1024,18,3,32),.62,.75)*.25;d=mix(d,srgb(186,174,158),np.clip(res,0,1)*.62)
save('brick-diff',d);save('brick-nor',load('brick_wall_001_nor',1024),90)
save('brickpaint-diff',mix(srgb(224,212,190)*(.80+.34*lum),srgb(150,130,108),step(noise(1024,1024,90,5,33),.64,.72)*.5))

# --- Glazed wall tiles, 152 x 76 mm running bond, 8 x 16 tiles.
def tiles(name,tone,vary,w=1216,h=1216):
    H=np.ones((h,w),np.float32);C=np.zeros((h,w,3),np.float32);th,tw=76,152
    for r_ in range(h//th):
        for c_ in range(w//tw):
            t=srgb(*tone)*(1+R.normal(0,vary))+R.normal(0,vary*.05,3);x0=c_*tw+(tw//2 if r_%2 else 0)
            for x in (x0,x0-w):
                a,b_=max(0,x+2),min(w,x+tw-2)
                if b_>a:C[r_*th+2:(r_+1)*th-2,a:b_]=t;H[r_*th+2:(r_+1)*th-2,a:b_]=2
    grout=H<1.5;dirt=step(noise(h,w,160,5,41),.5,.75);C=mix(C,srgb(96,90,80),grout.astype(np.float32));C=mix(C,srgb(110,100,86),dirt*.16)
    chip=step(noise(h,w,40,4,42),.865,.877);C=mix(C,srgb(170,160,142),chip)
    save(name+'-diff',C);save('tile-nor',normal(nd.gaussian_filter(H,2.2)+nd.gaussian_filter(R.random((h,w)),9)*1.1,2.2),90);save('tile-rough',np.repeat(np.clip(.13+grout*.7+dirt*.18+chip*.6,0,1)[...,None],3,-1))
tiles('tileblue',(22,35,76),.16)

# --- Interior floor, unique. x -5.2..5.4, z -6.5..0 (image top is the back wall).
PPM=386;w,h=4096,2512;X=lambda x:(x+5.2)*PPM;Zp=lambda z:(z+6.5)*PPM;yy,xx=np.mgrid[0:h,0:w].astype(np.float32);px=xx/PPM-5.2;pz=yy/PPM-6.5
f=tiled(load('smooth_concrete_floor_diff'),h,w,PPM,2.6,51);fl=f.mean(-1,keepdims=True);f=(fl+(f-fl)*.22);f=f/f.mean()*srgb(119,112,101)*.94
spk=R.random((h,w)).astype(np.float32);spk=nd.gaussian_filter(spk,1.3);spk=(spk-spk.mean())/spk.std();f+=np.clip(spk-1.6,0,2)[...,None]*.075-np.clip(-spk-1.9,0,2)[...,None]*.06
f=mix(f,srgb(146,139,127),step(noise(h,w,700,4,52,False),.50,.70)*.40);traffic=np.exp(-((px-.1)/2.1)**2);f=mix(f,f*1.18,traffic*.8)
red=noise(h,w,150,6,53,False)+.07*step(-px,1.9,3.2)+.015*step(px,1.7,2.4)-.10*traffic;mask=step(red,.625,.655)*(1-step(noise(h,w,22,4,54,False),.55,.64)*.75)
for cx,cz,rx,rz in [(-.20,-2.10,.22,.10),(.05,-2.02,.10,.06),(-.98,-2.6,.1,.3)]:mask=np.maximum(mask,step(1.15-np.hypot((px-cx)/rx,(pz-cz)/rz)+(noise(h,w,24,4,55,False)-.5)*1.6,.05,.2))
f=mix(f,srgb(98,42,34)*(.75+fl*.55),mask*.70);f=mix(f,srgb(186,48,38),step(mask,.7,1)*np.exp(-((px+.2)/.5)**2-((pz+2.1)/.35)**2)*.7)
def jointed(f,pts,width,dark,seed):
    im=Image.new('L',(f.shape[1],f.shape[0]));dr=ImageDraw.Draw(im);q=[]
    r=np.random.default_rng(seed)
    for (a,b),(c,d_) in zip(pts,pts[1:]):
        k=max(2,int(np.hypot(c-a,d_-b)/12));q+=[(a+(c-a)*i/k+r.normal(0,1.6),b+(d_-b)*i/k+r.normal(0,1.6)) for i in range(k)]
    dr.line(q+[pts[-1]],fill=255,width=width);return mix(f,dark,np.asarray(im.filter(ImageFilter.GaussianBlur(1)),np.float32)/255)
f=jointed(f,[(X(-.45),Zp(-2.4)),(X(-.48),Zp(-1.5)),(X(-.40),Zp(-.35))],7,srgb(150,44,34),1);f=jointed(f,[(X(1.28),Zp(-6.4)),(X(1.30),Zp(-.3))],4,srgb(70,60,50),2);f=jointed(f,[(X(-5.2),Zp(-4.45)),(X(1.3),Zp(-4.5))],3,srgb(84,74,62),3)
for s in range(5):
    a=np.array([R.uniform(0,w),R.uniform(0,h)]);q=[tuple(a)];t=R.uniform(0,6.28)
    for _ in range(60):t+=R.normal(0,.35);a=a+[math.cos(t)*16,math.sin(t)*16];q.append(tuple(a))
    f=jointed(f,q,2,srgb(66,56,47),s+9)
def pad(f,cx,cz,r,tone,ppm,fx,fz):
    d=np.hypot(xx-fx(cx),yy-fz(cz))/ppm;f=mix(f,tone,step(r-d,0,.006)*.75);return mix(f,srgb(60,52,44),(np.abs(d-r)<.005).astype(np.float32)*.8)
f=pad(f,-.33,-1.55,.062,srgb(176,164,142),PPM,X,Zp);f=pad(f,.28,-.89,.115,srgb(178,168,150),PPM,X,Zp)
oil=step(noise(h,w,210,5,57,False),.60,.72)*step(px,1.4,2.2);f=mix(f,f*.52,oil*.6);save('floor-diff',f,84)
save('floor-rough',np.repeat(np.clip(.70-mask*.22-oil*.20-traffic*.08+(fl[...,0]-.5)*.25,0,1)[::2,::2,None],3,-1),80)
save('concrete-nor',load('smooth_concrete_floor_nor',1024),88)

# --- Forecourt, unique. x -7.6..6.0, z 0..7.4 (image top is the facade).
PPM=301;w,h=4096,2228;X=lambda x:(x+7.6)*PPM;Zp=lambda z:z*PPM;yy,xx=np.mgrid[0:h,0:w].astype(np.float32);px=xx/PPM-7.6;pz=yy/PPM
f=tiled(load('concrete_floor_02_diff'),h,w,PPM,3.1,61);fl=f.mean(-1,keepdims=True);f=fl+(f-fl)*.55;f=f/f.mean()*srgb(140,129,110)*.94;f=mix(f,f*srgb(255,240,220),step(noise(h,w,900,4,62,False),.45,.6)*.6)
f=mix(f,f*.60,step(noise(h,w,260,6,63,False),.56,.70)*.62);f=mix(f,srgb(176,168,152),step(noise(h,w,120,6,64,False),.64,.70)*step(px,2.6,3.6)*.6)
for a in [[(-7.6,4.25),(-1,4.15),(3.4,4.1)],[(-7.6,2.1),(3.4,2.05)],[(3.4,0),(3.42,7.2)],[(4.25,0),(4.22,7.2)],[(-.9,0),(-.95,7.2)],[(1.3,2.05),(1.28,7.2)],[(-4.2,0),(-4.25,7.2)],[(-7.6,6.15),(3.4,5.9)]]:f=jointed(f,[(X(a_),Zp(b_)) for a_,b_ in a],4,srgb(58,52,45),int(abs(a[0][0])*9+3))
for s in range(11):
    a=np.array([R.uniform(.3,1)*w,R.uniform(0,h)]);q=[tuple(a)];t=R.uniform(0,6.28)
    for _ in range(70):t+=R.normal(0,.33);a=a+[math.cos(t)*14,math.sin(t)*14];q.append(tuple(a))
    f=jointed(f,q,3 if s%3 else 5,srgb(52,46,40),s+40)
d=np.hypot(xx-X(3.83),yy-Zp(3.01))/PPM;f=mix(f,srgb(62,56,50)*(1+.25*((np.sin(px*95)>0)^(np.sin(pz*95)>0))[...,None]),step(.30-d,0,.01));f=mix(f,srgb(34,30,27),(np.abs(d-.30)<.012).astype(np.float32))
f=pad(f,.66,4.55,.13,srgb(170,160,140),PPM,X,Zp)
gum=np.zeros((h,w),np.float32)
for _ in range(220):cx,cy,r=R.uniform(0,w),R.uniform(h*.3,h),R.uniform(2,5);gum[int(cy-r):int(cy+r)+1,int(cx-r):int(cx+r)+1]=1
f=mix(f,srgb(52,48,44),nd.gaussian_filter(gum,1)*.5);save('forecourt-diff',f,84)

# --- Street surfaces.
a=load('asphalt_02_diff',1024);save('asphalt-diff',a*.82);save('asphalt-nor',load('asphalt_02_nor',1024),86)
hb=load('herringbone_brick_03_diff',1024);save('pavers-diff',hb*srgb(214,190,160)*.9);save('pavers-nor',load('herringbone_brick_03_nor',1024),86)
blue=np.ones((1024,1024,3),np.float32)*srgb(62,61,60)+(load('concrete_floor_worn_001-diff',1024).mean(-1)-.33)[...,None]*.5;blue=mix(blue,srgb(84,84,84),step(noise(1024,1024,200,5,71),.55,.7)*.3)
for i in range(0,1024,341):blue[:,i:i+2]*=.55
for i in range(0,1024,512):blue[i:i+2,:]*=.55
save('bluestone-diff',blue)

# --- Timber: counter and bench tops, dark platform boards, red bench slats.
wt=load('wood_table_001_diff',1024);wl=wt.mean(-1,keepdims=True);wl=wl/wl.mean();save('timber-diff',np.clip(srgb(112,74,50)*(.45+.55*wl),0,1));save('timber-nor',load('wood_table_001_nor',1024),86)
n=1024;by=np.mgrid[0:n,0:n][0];board=(by//146);dark=srgb(30,28,27)*(.8+.35*wl)
wear=step(noise(n,n,90,6,81),.56,.66);scr=step(noise(n,n,9,2,82),.80,.86);dark=mix(dark,srgb(112,100,88),np.clip(wear*.75+scr,0,1)*.7);dark[(by%146)<4]*=.25
save('boards-diff',dark);save('boards-nor',normal(nd.gaussian_filter(((by%146)>=4).astype(np.float32),1.5)*1.5-wear*.5,2.5),86)
redb=srgb(112,50,40)*(.62+.40*wl);redb=mix(redb,srgb(70,42,34),step(noise(n,n,160,5,83),.55,.7)*.5);save('redwood-diff',redb)
# Concrete block and steel.
gr=R.random((n,n)).astype(np.float32);gr=nd.gaussian_filter(gr,1.5);gr=(gr-gr.mean())/gr.std();bk=np.ones((n,n,3),np.float32)*srgb(186,184,176)*(1+.045*gr[...,None])+(noise(n,n,200,4,84)-.5)[...,None]*.08;bk=mix(bk,srgb(96,94,88),step(-gr,1.9,2.4)*.8)
save('block-diff',bk);save('block-nor',normal(gr*.55,2.2),86)
sh=load('painted_metal_shutter_diff',1024);save('shutter-diff',sh*srgb(225,222,214)*.92);save('shutter-nor',load('painted_metal_shutter_nor',1024),86)
brush=nd.gaussian_filter1d(R.random((512,512)).astype(np.float32),60,axis=1,mode='wrap');brush=(brush-brush.mean())/brush.std();save('brushed-rough',np.repeat(np.clip(.34+brush*.06,0,1)[...,None],3,-1))

# --- Pegboard, 25.4 mm grid, transparent holes are drawn dark.
for name,tone in [('peggreen',(20,62,46)),('pegcream',(226,218,196)),('pegwhite',(222,220,212))]:
    im=Image.new('RGB',(1024,1024),tone);dr=ImageDraw.Draw(im)
    for i in range(16):
        for j in range(16):cx,cy=i*64+32,j*64+32;dr.ellipse([cx-8,cy-8,cx+8,cy+8],fill=tuple(int(t*.16) for t in tone))
    a=np.asarray(im.filter(ImageFilter.GaussianBlur(1)),np.float32)/255;save(name+'-diff',a*(1+.05*(noise(1024,1024,200,4,91)-.5)[...,None]))

# --- Rugs. Original drawings in traditional octagon and medallion idioms, faded like the originals.
def oct_(d,cx,cy,r,fill):k=r*.41;d.polygon([(cx-k,cy-r),(cx+k,cy-r),(cx+r,cy-k),(cx+r,cy+k),(cx+k,cy+r),(cx-k,cy+r),(cx-r,cy+k),(cx-r,cy-k)],fill=fill)
def weave(im,fade,seed,q):
    a=np.asarray(im,np.float32)/255;h,w,_=a.shape;a*=(.90+.10*np.sin(np.arange(h)*math.pi/2))[:,None,None];a*=1+.10*(R.random((h,w,1))-.5);a=mix(a,fade,step(noise(h,w,170,5,seed,False),.46,.70)*q);return a
W,H=1400,1200;im=Image.new('RGB',(W,H),(118,28,26));d=ImageDraw.Draw(im);ink,ivory,rust=(28,18,24),(214,190,158),(160,62,40)
for i in range(7):
    for j in range(6):
        cx,cy=160+i*180,150+j*180;oct_(d,cx,cy,78,ink);oct_(d,cx,cy,72,(136,36,30));oct_(d,cx,cy,50,ivory);oct_(d,cx,cy,44,(70,20,28))
        for a in range(8):t=a*math.pi/4;d.line([cx,cy,cx+math.cos(t)*40,cy+math.sin(t)*40],fill=ivory,width=4)
        oct_(d,cx,cy,18,rust);oct_(d,cx,cy,9,ink)
        if i<6 and j<5:
            x,y=cx+90,cy+90;d.polygon([(x,y-30),(x+30,y),(x,y+30),(x-30,y)],fill=ink);d.polygon([(x,y-20),(x+20,y),(x,y+20),(x-20,y)],fill=ivory);d.polygon([(x,y-10),(x+10,y),(x,y+10),(x-10,y)],fill=rust)
for k,(a,b) in enumerate([(0,ink),(14,(128,34,30)),(46,ivory),(52,ink)]):
    for e in (0,):d.rectangle([a,a,W-1-a,H-1-a],outline=b,width=14 if k!=2 else 5)
for t in range(34,W-30,38):
    for y in (36,H-37):d.polygon([(t,y-9),(t+12,y),(t,y+9),(t-12,y)],fill=ivory)
for t in range(34,H-30,38):
    for x in (36,W-37):d.polygon([(x,t-9),(x+9,t),(x,t+9),(x-9,t)],fill=ivory)
save('rugred-diff',weave(im,srgb(150,96,78),101,.25))
W,H=1300,1180;im=Image.new('RGB',(W,H),(140,138,120));d=ImageDraw.Draw(im);sage,sand,slate,wine=(126,130,114),(190,178,150),(88,96,92),(132,96,82)
for x in range(0,W,52):
    for y in range(0,H,52):
        o=26 if (y//52)%2 else 0;cx,cy=x+o,y+26;d.ellipse([cx-11,cy-11,cx+11,cy+11],fill=sand);d.ellipse([cx-5,cy-5,cx+5,cy+5],fill=wine)
        for a in range(4):t=a*math.pi/2+math.pi/4;d.line([cx+math.cos(t)*11,cy+math.sin(t)*11,cx+math.cos(t)*24,cy+math.sin(t)*24],fill=slate,width=3)
for i in range(4):
    for j in range(4):
        cx,cy=240+i*274,230+j*240;d.polygon([(cx,cy-80),(cx+80,cy),(cx,cy+80),(cx-80,cy)],fill=sage);d.polygon([(cx,cy-64),(cx+64,cy),(cx,cy+64),(cx-64,cy)],outline=sand,width=5)
        for a in range(8):t=a*math.pi/4;d.ellipse([cx+math.cos(t)*34-9,cy+math.sin(t)*34-9,cx+math.cos(t)*34+9,cy+math.sin(t)*34+9],fill=sand)
for a,b,wd in [(0,slate,10),(12,sand,8),(22,(116,118,104),62),(86,sand,7),(96,slate,6),(106,wine,16),(124,sand,5)]:d.rectangle([a,a,W-1-a,H-1-a],outline=b,width=wd)
for t in range(54,W-40,58):
    for y in (53,H-54):d.ellipse([t-17,y-17,t+17,y+17],fill=sand);d.ellipse([t-8,y-8,t+8,y+8],fill=slate)
for t in range(54,H-40,58):
    for x in (53,W-54):d.ellipse([x-17,t-17,x+17,t+17],fill=sand);d.ellipse([x-8,t-8,x+8,t+8],fill=slate)
save('ruggrey-diff',weave(im,srgb(170,160,138),102,.62))

# --- Stained glass fanlight, upper half of a circle. Alternating amber and green segments with an outer band.
im=Image.new('RGB',(1024,512),(60,58,52));d=ImageDraw.Draw(im);S=R.random(40);amber,green=[(196,132,48),(214,160,72),(176,104,40)],[(142,150,58),(164,168,78),(120,128,48)]
for i in range(11):
    a0,a1=180+i*180/11,180+(i+1)*180/11;pal=amber if i%2 else green;d.pieslice([8,8,1016,1016],a0,a1,fill=(74,72,70) if i%2 else (96,92,84));d.pieslice([78,78,946,946],a0,a1,fill=pal[i%3]);d.pieslice([212,212,812,812],a0,a1,fill=pal[(i+1)%3])
d.pieslice([400,400,624,624],180,360,fill=(84,40,52))
for i in range(12):t=math.pi+i*math.pi/11;d.line([512+112*math.cos(t),512+112*math.sin(t),512+504*math.cos(t),512+504*math.sin(t)],fill=(30,28,26),width=7)
for r in (112,300,434,504):d.arc([512-r,512-r,512+r,512+r],180,360,fill=(30,28,26),width=8)
save('fanlight',np.asarray(im,np.float32)/255*(1+.16*(noise(512,1024,36,3,111)-.5)[...,None]))

# --- Artwork. Original abstract cycling prints, so that no photographed poster or photograph is reproduced.
CW,CH=384,512;sheet=Image.new('RGB',(CW*4,CH*3),(240,236,224))
def wheel_(d,cx,cy,r,c,w=6,n=16):
    d.ellipse([cx-r,cy-r,cx+r,cy+r],outline=c,width=w)
    for i in range(n):t=i*2*math.pi/n;d.line([cx,cy,cx+r*math.cos(t),cy+r*math.sin(t)],fill=c,width=1)
def bike_(d,x,y,s,c,w=7):
    p=lambda a,b:(x+a*s,y-b*s);wheel_(d,*p(-.5,0),.33*s,c,w);wheel_(d,*p(.5,0),.33*s,c,w)
    for a,b in [((-.5,0),(-.08,-.02)),((-.5,0),(-.2,.5)),((-.2,.5),(-.08,-.02)),((-.08,-.02),(.32,.42)),((-.2,.5),(.3,.5)),((.28,.58),(.5,0)),((-.22,.58),(-.2,.5)),((-.3,.6),(-.12,.6)),((.28,.58),(.42,.60)),((.42,.60),(.40,.46))]:d.line([p(*a),p(*b)],fill=c,width=w)
def art(i,bg,fn,border=16):
    c=Image.new('RGB',(CW*2,CH*2),bg);fn(ImageDraw.Draw(c),CW*2,CH*2);c=c.resize((CW,CH),Image.LANCZOS);sheet.paste(c,((i%4)*CW,(i//4)*CH))
def a0(d,w,h):
    for i in range(13):t0=180+i*180/13;d.pieslice([w/2-620,h*.62-620,w/2+620,h*.62+620],t0,t0+180/26,fill=(222,150,60))
    d.rectangle([0,h*.62,w,h],fill=(150,58,40));bike_(d,w/2,h*.78,330,(38,30,28),12)
def a1(d,w,h):
    for k in range(9):d.ellipse([w/2-380+k*40,h*.46-380+k*40,w/2+380-k*40,h*.46+380-k*40],fill=[(188,52,40),(238,226,200)][k%2])
    wheel_(d,w/2,h*.46,400,(30,30,34),16,32)
def a2(d,w,h):
    for k in range(7):d.polygon([(0,h*(.35+k*.1)),(w,h*(.2+k*.11)),(w,h),(0,h)],fill=(int(30+k*9),int(64+k*16),int(130+k*12)))
    for k in range(4):bike_(d,170+k*140,h*.66-k*64,150,(236,206,96),6)
def a3(d,w,h):
    d.polygon([(0,0),(w,0),(0,h)],fill=(178,40,38));wheel_(d,w*.72,h*.62,360,(34,40,66),18,24)
def a4(d,w,h):
    d.rectangle([0,0,w,h*.5],fill=(196,204,196));d.polygon([(w*.42,h*.5),(w*.56,h*.5),(w*1.1,h),(-.1*w,h)],fill=(62,62,64));d.polygon([(w*.49,h*.5),(w*.505,h*.5),(w*.60,h),(w*.48,h)],fill=(230,178,60))
    for k in range(6):d.rectangle([k*w/6+6,h*.36+(k%3)*22,(k+1)*w/6-8,h*.5],fill=(150-k*8,120-k*6,96))
def a5(d,w,h):
    for k in range(18):t=k*math.pi/9;d.polygon([(w/2,h*.42),(w/2+700*math.cos(t),h*.42+700*math.sin(t)),(w/2+700*math.cos(t+.17),h*.42+700*math.sin(t+.17))],fill=(26,92,70))
    bike_(d,w/2,h*.62,360,(240,222,184),14)
def a6(d,w,h):
    d.rectangle([0,h*.55,w,h],fill=(60,110,96));d.ellipse([w*.28,h*.12,w*.72,h*.46],fill=(226,94,58));bike_(d,w/2,h*.70,300,(246,240,226),12)
def a7(d,w,h):
    for k in range(5):bike_(d,w*.5,h*(.18+k*.17),180,[(40,70,130),(180,50,44),(40,110,84),(214,150,60),(50,50,54)][k],9)
for i,(bg,fn) in enumerate([((234,196,120),a0),((238,226,200),a1),((150,176,196),a2),((236,230,214),a3),((122,132,118),a4),((34,112,84),a5),((228,206,170),a6),((240,236,224),a7)]):art(i,bg,fn)
def mono(i,seed):
    def fn(d,w,h):
        r=np.random.default_rng(seed);d.rectangle([60,130,w-60,h-130],fill=(58,58,58))
        for k in range(40):y=r.uniform(140,h*.55);x=r.uniform(60,w-120);v_=int(r.uniform(60,150));d.rectangle([x,y,x+r.uniform(30,140),h*.55],fill=(v_,)*3)
        d.polygon([(60,h*.55),(w-60,h*.5),(w-60,h-130),(60,h-130)],fill=(120,)*3)
        for k in range(6):bike_(d,130+k*100,h*.66+r.uniform(-30,40),r.uniform(110,170),(int(r.uniform(16,50)),)*3,6)
        for box in ([0,0,59,h],[w-59,0,w,h],[0,0,w,129],[0,h-129,w,h]):d.rectangle(box,fill=(238,237,232))
    art(i,(238,237,232),fn)
mono(8,1);mono(9,2);mono(10,3)
sheet.save(f'{OUT}/artwork.webp',quality=88,method=6)
print('done',sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT))/1e6,'MB')
