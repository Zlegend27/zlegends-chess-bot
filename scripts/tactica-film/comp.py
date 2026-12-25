"""Puts a shot together: the picture, its haze and dust, a soft glow, the edges, a little grain."""
import sys,glob,os,numpy as np
HERE=os.environ.get('FILM_DIR','/tmp/film')
from PIL import Image,ImageFilter
def grade(shot,f,W=720,H=1280,fx=1.0,glow=.24,vig=.42,grain=2.2):
    a=Image.open(f'{HERE}/fr/{shot}/{f:04d}.png').convert('RGB')
    if shot=='light': fx*=min(1,max(0,(f-9)/14))**.5     # no light, no dust to see
    if shot=='refused': fx*=1 if f<5 else max(.25,1-(f-5)/8)
    p=f'{HERE}/fr/{shot}_fx/{(48-f if shot=="hold" and f>24 else f):04d}.png'     # the loop's dust drifts out and back
    if os.path.exists(p):
        b=np.asarray(Image.open(p).convert('RGB').filter(ImageFilter.GaussianBlur(.8)).resize(a.size,Image.BICUBIC),np.uint16); q=np.asarray(a,np.uint16); b=(b*fx).astype(np.uint16)
        a=Image.fromarray((255-(255-q)*(255-np.minimum(b,255))//255).astype(np.uint8))
    if a.size!=(W,H): a=a.resize((W,H),Image.LANCZOS)
    s=a.resize((W//4,H//4),Image.BOX); lut=[int(max(0,(i-150)/105)**1.3*i) if i>150 else 0 for i in range(256)]*3
    g=s.point(lut); g=np.asarray(g.filter(ImageFilter.GaussianBlur(5)),np.float32)*.8+np.asarray(g.filter(ImageFilter.GaussianBlur(20)),np.float32)*1.0
    g=Image.fromarray(np.clip(g*glow*2,0,255).astype(np.uint8)).resize((W,H),Image.BILINEAR)
    q=255-(255-np.asarray(a,np.int32))*(255-np.asarray(g,np.int32))//255
    global VIG
    if 'VIG' not in globals() or VIG.shape[:2]!=(H,W):
        y,x=np.mgrid[0:H,0:W]; r=np.hypot((x/W-.5)*1.15,(y/H-.5)*1.0)*1.41; VIG=(256*(1-vig*np.clip((r-.45)/.6,0,1)**1.7)).astype(np.int32)[...,None]
    n=np.random.default_rng(f*7+hash(shot)%97).integers(-3,4,(H,W,1),np.int32)
    return np.clip((q*VIG>>8)+n*(1+(q.mean()>8))//2,0,255).astype(np.uint8)
if __name__=='__main__':
    # comp.py sheet.jpg shot:f,f,f ...
    ims=[]
    for a in sys.argv[2:]:
        s,fr=a.split(':')
        for f in fr.split(','): ims.append(Image.fromarray(grade(s,int(f))).resize((288,512)))
    n=min(len(ims),6); r=-(-len(ims)//n); o=Image.new('RGB',(n*292,r*516))
    for i,m in enumerate(ims): o.paste(m,(i%n*292,i//n*516))
    o.save(sys.argv[1],quality=88)
