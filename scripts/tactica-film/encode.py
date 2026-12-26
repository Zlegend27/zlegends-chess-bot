"""Puts the graded frames together: encode.py <out folder>  -> film, hold, yes and refused .mp4, no sound, and preview.mp4 frames."""
import sys,subprocess,numpy as np
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
from comp import grade
CLIPS=dict(climb=(('rim',62),('down',66),('away',76)),film=(('pour',40),('fall',54),('light',78),('eyes',48),('rise1',29),('rise2',22),('rise3',22),('rise4',21),('group',68)),hold=(('hold',48),),yes=(('yes',60),),refused=(('refused',48),))
def one(a): return grade(*a).tobytes()
if __name__=='__main__':
    out=sys.argv[1]
    with ProcessPoolExecutor(4,mp_context=get_context('spawn')) as P:
        for name,shots in CLIPS.items():
            if len(sys.argv)>2 and name not in sys.argv[2:]: continue
            p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r','24','-i','-','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-profile:v','high','-preset','slow','-crf','24' if name == 'climb' else '21','-g','48','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',f'{out}/{name}.mp4'],stdin=subprocess.PIPE)
            for b in P.map(one,[(s,f) for s,n in shots for f in range(n)],chunksize=4): p.stdin.write(b)
            p.stdin.close(); p.wait(); print(name,p.returncode)
