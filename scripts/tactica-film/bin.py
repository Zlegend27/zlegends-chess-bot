"""The bin's inside, from the game's own world script, light enough to film: saves bin.blend."""
import sys,re,os
REPO=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); HERE=os.environ.get('FILM_DIR','/tmp/film')
R=f'{REPO}/scripts/tactica-worlds.py'
src=open(R).read(); src=src[:src.index('lows = {"ice"')]
# a lighter copy: fewer points, and none of the game's own baking steps
src=src.replace("nn = 80;","nn = 30;")
i=src.index('    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); lid.hide_viewport = True')
src=src[:i]+"    return stuff\n"
sys.argv=['x','--','bin',f'{HERE}/tmp','q']
g={'__name__':'w','__file__':R}
exec(compile(src,R,'exec'),g)
g['Q']=.36
g['bin_']()
import bpy
print(len(bpy.data.objects))
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=f'{HERE}/bin.blend')
for o in bpy.data.objects:
    if o.type=='LIGHT': print(o.name,o.data.type,o.data.energy,o.location[:])
