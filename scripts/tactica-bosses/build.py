"""The four Chess Tactica bosses, and Zlegend2700 and the cats of Puzzle Rush (zlegend.py, cat.py),
sculpted and painted in Blender.

  blender -b --factory-startup -P scripts/tactica-bosses/build.py -- pizza out.glb
  npx @gltf-transform/cli meshopt out.glb public/tactica/bosses/pizza.glb
(the cat goes to public/tactica/worlds/space/cat.glb)

Add --look <file> to draw the sculpt instead (a quick check, no game file).
Made with Blender 5.2.6; about 15 seconds each. pizza.py, bear.py, dragon.py
and demon.py hold the shapes, colours and bones; kit.py the sculpting, painting
and baking; face.py the eyes and teeth. How they move is in the game:
src/tactica/sets/bossRig.js and each boss's own file next to it."""
import sys, os, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from kit import Boss, picture, finish
a = sys.argv[sys.argv.index("--") + 1:]; name = a[0]; t = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); mod = importlib.import_module(name); b = Boss(name)
if a[1] == "--look":
    b.quick = "--fast" in a; mod.build(b); print("sculpted", round(time.time() - t), "s", flush=True)
    picture(b.fine(), a[2], [(0, .1, 1), (.75, .25, 1)], **getattr(mod, "LOOK", {}))
else:
    mod.build(b); print("sculpted", round(time.time() - t), "s", flush=True); finish(b, a[1])
print("DONE", name, round(time.time() - t), "s", flush=True)
