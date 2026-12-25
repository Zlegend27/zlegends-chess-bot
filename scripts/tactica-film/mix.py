"""The opening's sound: real recordings placed on the picture's frames.  mix.py -> film/yes/refused, each as music, sounds and both."""
import subprocess,random,numpy as np,sys,os
A=os.environ.get('FILM_AUDIO','/tmp/aud'); SR=48000; S=A+'/s/'; T=lambda f:f/24
def rd(p,a=0,d=None,rate=1.0):
    c=['ffmpeg','-v','error']+(['-ss',str(a)] if a else [])+(['-t',str(d)] if d else [])+['-i',p]
    if rate!=1: c+=['-af',f'aresample={SR},asetrate={int(SR*rate)},aresample={SR}']
    x=np.frombuffer(subprocess.run(c+['-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32).reshape(-1,2).copy(); return x
def env(x,i=0,o=0):
    n=len(x)
    if i: k=min(n,int(i*SR)); x[:k]*=np.linspace(0,1,k)[:,None]**1
    if o: k=min(n,int(o*SR)); x[-k:]*=(np.cos(np.linspace(0,np.pi,k))*.5+.5)[:,None]
    return x
def norm(x): return x/max(1e-6,np.abs(x).max())
def flt(x,af):
    r=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-af',af,'-f','f32le','-'],input=x.astype(np.float32).tobytes(),capture_output=True,check=True).stdout; return np.frombuffer(r,np.float32).reshape(-1,2).copy()
class Tr:
    def __init__(s,n): s.a=np.zeros((int(n*SR),2),np.float32)
    def put(s,t,x,g=1,pan=0):
        i=int(t*SR); x=x*g*np.array([min(1,1-pan),min(1,1+pan)],np.float32)
        if i<0: x=x[-i:]; i=0
        x=x[:max(0,len(s.a)-i)]; s.a[i:i+len(x)]+=x
_c={}
def one(n,rate=1.0,peak=True):
    k=(n,round(rate,2))
    if k not in _c: x=rd(S+n,rate=rate); _c[k]=norm(x) if peak else x
    return _c[k].copy()
rng=np.random.default_rng(5)
def room(x,secs,g,lo=180,hi=5200):
    """A steel bin's echo: decaying noise, a few strong early bounces."""
    n=int(secs*SR); h=rng.standard_normal((n,2))*np.exp(-6.9*np.arange(n)/n)[:,None]
    for d in (.011,.019,.031,.047): h[int(d*SR)]+=(18*(1-d*12))
    h=flt(h.astype(np.float32),f'highpass=f={lo},lowpass=f={hi}'); h/=np.sqrt((h**2).sum(0))
    m=len(x)+n; q=np.fft.irfft(np.fft.rfft(x,m,axis=0)*np.fft.rfft(h,m,axis=0),m,axis=0)[:len(x)].astype(np.float32); return x+q*g
R=random.Random(12); W=[f'wood_hit_0{i}.ogg' for i in range(1,10)]; F=[f'wood_falling_0{i}.ogg' for i in range(1,7)]
def film(total):
    T=lambda f:(f-10)/24     # the numbers below were set when the first shot was 10 frames longer
    m=Tr(total); s=Tr(total); V=A+'/vanguard.mp3'; slam=T(95)
    a=env(rd(V,217.5-slam,7.0),.06,1.6); m.put(0,a*np.interp(np.arange(len(a))/SR,[0,slam-1.2,slam-.2],[.62,.66,.9])[:,None].astype(np.float32),.80)
    m.put(T(114)-.05,env(rd(V,1.42,5.15),.05,.9),.72)
    a=rd(V,71.60,total); L=min(len(a),int((total-9.413)*SR)); a=env(a[:L],.05,0); t=np.arange(L)/SR+9.413; g=np.interp(t,[0,9.4,15.8,17.2,total-2.6,total-.05],[1,.92,.95,.62,.34,0]); m.put(9.413,a*g[:,None].astype(np.float32))
    # The yard: night wind; then the board tips.
    s.put(0,env(rd(S+'amb_wind.mp3',4,4.6),.05,.7),1.1)
    for i in range(11): s.put(R.uniform(.02,1.0),one(R.choice(W),R.uniform(.92,1.25)),R.uniform(.12,.30),R.uniform(-.5,.5))
    s.put(.12,one('wood_squeak_01.ogg',.8),.22); s.put(.30,one('wood_cracking_02.ogg',.8),.2)
    for i in range(20):
        t=.55+1.15*(R.random()**.8); s.put(t,one(R.choice(W+F),R.uniform(.8,1.12)),R.uniform(.25,.55),R.uniform(-.6,.6))
    b=Tr(total)
    for i in range(30):     # into the bin
        t=.8+2.6*(R.random()**1.0); b.put(t,one(R.choice(W+F+['wood_slam_01.ogg','wood_slam_03.ogg']),R.uniform(.62,.95)),R.uniform(.28,.62),R.uniform(-.5,.5))
        if i%3==0: b.put(t+.01,one(R.choice(['metal_hit_01.ogg','metal_hit_03.ogg','metal_sheet_05.ogg','bfh1_metal_hit_04.ogg','metal_sheet_03.ogg']),R.uniform(.5,.72)),R.uniform(.16,.34),R.uniform(-.4,.4))
    for t,n in ((1.67,'Swish_3.wav'),(2.03,'Classic_Swish_3.wav'),(2.43,'Gentle_Swish.wav'),(2.8,'Swish_1.wav')): b.put(t,one(n,.62),.34,R.uniform(-.5,.5))
    b.put(2.63,env(one('metal_open_01.ogg',.55),.1,.3),.30)           # the lid comes over
    b.put(slam-.30,one('Swish_5.wav',.45),.6)
    for n,r,g in (('metal_slam_01.ogg',.62,1.0),('slam_07.ogg',.6,.8),('metal_close_01.ogg',.7,.6),('wood_slam_04.ogg',.6,.45)): b.put(slam-.01,one(n,r),g)
    # In the dark a last piece settles, then the light breaks in.
    for d,g in ((.62,.16),(.80,.10),(.92,.06)): b.put(slam+d-.25,one('wood_hit_06.ogg',.85),g,.3)
    lt=T(114)
    b.put(lt-.12,env(one('metal_open_01.ogg',.7),.03,.4),.34,-.2); b.put(lt+.1,env(one('metal_sheet_01.ogg',.8),0,.1),.14,-.3)
    for f,g in ((199,.13),(210,.10),(238,.0)): b.put(T(f),one('wood_squeak_02.ogg',1.35),g,.15)
    b.put(T(192),one('wood_hit_09.ogg',1.5),.10); b.put(T(195),one('wood_hit_09.ogg',1.6),.08); b.put(T(220),one('wood_hit_09.ogg',1.7),.07)
    b.put(T(229),one('wood_cracking_03.ogg',1),.16); b.put(T(232),one('wood_cracking_01.ogg',1.1),.18)
    # Up they come, each landing with the beat.
    for f0,land,r,g,p in ((235,244,1.12,.62,0),(259,269,1.0,.6,-.45),(262,272,1.06,.56,.45),(281,291,.84,.66,-.45),(284,294,.98,.58,.45),(304,313,.78,.9,0)):
        b.put(T(f0)-.02,one(R.choice(['Swish_3.wav','Classic_Swish_3.wav','Swish_1.wav']),R.uniform(.75,.95)),.34*g/.6,p*.8)
        b.put(T(land),one(R.choice(['wood_slam_01.ogg','wood_slam_02.ogg','wood_slam_03.ogg']),r),g,p); b.put(T(land)+.005,one(R.choice(W),r*.8),g*.6,p); b.put(T(land)+.13,one(R.choice(W),r),g*.18,p)
    dr=Tr(total)
    dr.put(slam-.012,env(one('bassdrum_hit_ff.wav'),0,2),.95); dr.put(slam-.01,env(rd(S+'gong_f.wav',0,7),.01,4),.55)
    dr.put(lt-.05,env(norm(rd(S+'susCymb1_bow_17.wav',.0,7)),.6,3),.10)
    for f,g in ((244,.40),(270.5,.42),(292.5,.46),(313,.85)): dr.put(T(f)-.012,env(one('bassdrum_hit_f.wav' if g<.8 else 'bdrum3_fff_rr1.wav'),0,2),g)
    for f,g,p in ((356,.16,-.4),(361,.12,.4)): b.put(T(f),one('blade_01.ogg',.9),g,p)
    s.a+=room(b.a,1.5,.42)+dr.a*.62; return m,s
def yes(n):
    m=Tr(n); s=Tr(n); m.put(0,env(rd(A+'/vanguard.mp3',225.95,n),.02,.55),1)
    b=Tr(n)
    for i,(t,p) in enumerate(((.16,-.5),(.27,.4),(.38,0))): b.put(t,one(f'blade_0{i+1}.ogg',.92),.3,p)
    b.put(.16,one('Swish_3.wav',.7),.5); 
    for i in range(6): b.put(T(2+i+11),one(R.choice(['wood_slam_01.ogg','wood_slam_02.ogg']),R.uniform(.85,1.05)),.28,R.uniform(-.5,.5))
    b.put(.64,one('slam_07.ogg',.6),.5); s.a+=room(b.a,1.2,.35)
    s.put(.64,one('bdrum3_fff_rr1.wav'),.8); s.put(.645,env(one('cymbal_crash1_ff2.wav'),0,1),.26); env(s.a,0,.5); return m,s
def refused(n):
    m=Tr(n); s=Tr(n); b=Tr(n); b.put(T(5)-.02,one('metal_sheet_03.ogg',.6),.3); b.put(T(10)-.02,one('metal_hit_01.ogg',.5),.3); s.a+=room(b.a,1.2,.5)
    s.put(T(15)-.02,one('bassdrum_hit_ff.wav'),1.0); s.put(T(15)-.1,env(one('gong_scrape_mf.wav',.6),.1,1),.5); s.put(T(16),env(one('gong_f.wav',.7),.02,3),.4)
    s.put(1.25,one('heartbeat.mp3'),.7); env(s.a,0,.3); return m,s
def save(name,x): 
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_s24le',f'{A}/out/{name}.wav'],input=x.astype(np.float32).tobytes(),check=True)
os.makedirs(A+'/out',exist_ok=True)
for name,(m,s),gm,gs in (('film',film(382/24+6),.66,.86),('yes',yes(2.5),.66,.62),('refused',refused(2.0),.6,.72)):
    lim=lambda x,l: flt(x,f'alimiter=limit={l}:attack=3:release=90:level=false')
    M=lim(m.a*gm,.66); X=lim(s.a*gs,.80); b=flt(M+X,'alimiter=limit=0.86:attack=3:release=90:level=false'); save(name+'-music',M); save(name+'-sounds',X); save(name,b)
    print(name,'sum peak',np.abs(M+X).max().round(2))
