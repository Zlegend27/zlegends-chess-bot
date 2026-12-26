"""More places for Chess Tactica, run by tactica-worlds.py with its helpers:

  alley, cave, hoard, throne, moon        where each bot plays (sets/places.js)
  opera, cafe, club, roads                where the memories happened
  room                                    the ending's sunny room

Rooms are drawn at their real size round the board (one unit is about 4.5 cm,
a pawn about 5 cm tall), so a table top is wide and the walls are far away.
The table is the only ground; the floor is part of the picture, and
places.js lays that picture on the room's real walls."""
MATS = {}

# ---------- Materials ----------
def tex(name, a, b, kind="noise", scale=1., rough=.7, metal=0, axis="x", bump=.35, depth=.06, coat=0, size=(9, 3), mortar=None, contrast=1.6):
    """a, b: the two colours. axis: which way the face looks along ("x": a wall across
    the view, "y": a side wall, "z": a floor)."""
    if name in MATS: return MATS[name]
    m = MATS[name] = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; N, K = T.nodes, T.links.new
    p = N["Principled BSDF"]; p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal; p.inputs["Coat Weight"].default_value = coat
    g = N.new("ShaderNodeNewGeometry"); s = N.new("ShaderNodeSeparateXYZ"); K(g.outputs["Position"], s.inputs[0]); u = N.new("ShaderNodeCombineXYZ")
    for i, o in enumerate({"x": "XZY", "y": "YZX", "z": "XYZ", "d": "YXZ"}[axis]): K(s.outputs[o], u.inputs[i])
    mp = N.new("ShaderNodeMapping"); K(u.outputs[0], mp.inputs[0]); mp.inputs["Scale"].default_value = (scale*(.12 if kind in ("wood", "plank") else 1), scale, scale)
    n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 1; n.inputs["Detail"].default_value = 7; n.inputs["Roughness"].default_value = .62; n.inputs["Distortion"].default_value = 1.6 if kind == "marble" else .3; K(mp.outputs[0], n.inputs["Vector"])
    r = N.new("ShaderNodeMapRange"); r.inputs[1].default_value = .5-.5/contrast/1.6; r.inputs[2].default_value = .5+.5/contrast/1.6; K(n.outputs[0], r.inputs[0])
    mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.inputs[6].default_value = (*C(a), 1); mx.inputs[7].default_value = (*C(b), 1); K(r.outputs[0], mx.inputs[0]); col, height = mx.outputs[2], n.outputs[0]
    if kind in ("brick", "plank", "tile"):
        k = N.new("ShaderNodeTexBrick"); K(u.outputs[0], k.inputs["Vector"]); k.inputs["Scale"].default_value = 1; k.inputs["Brick Width"].default_value = size[0]; k.inputs["Row Height"].default_value = size[1]; k.inputs["Mortar Size"].default_value = {"brick": .16, "plank": .05, "tile": .08}[kind]; k.inputs["Mortar Smooth"].default_value = .3; k.offset = 0 if kind == "tile" else .5
        k.inputs["Color1"].default_value = (1, 1, 1, 1); k.inputs["Color2"].default_value = (.5, .46, .44, 1) if kind != "tile" else (.2, .2, .2, 1); k.inputs["Mortar"].default_value = (*(C(mortar) if mortar else np.array([.05, .04, .035])), 1)
        q = N.new("ShaderNodeMix"); q.data_type = "RGBA"; q.blend_type = "MULTIPLY"; q.inputs[0].default_value = 1; K(col, q.inputs[6]); K(k.outputs["Color"], q.inputs[7]); col = q.outputs[2]
        sub = N.new("ShaderNodeMath"); sub.operation = "MULTIPLY_ADD"; K(k.outputs["Fac"], sub.inputs[0]); sub.inputs[1].default_value = -2; K(n.outputs[0], sub.inputs[2]); height = sub.outputs[0]
    K(col, p.inputs["Base Color"])
    if bump: w = N.new("ShaderNodeBump"); w.inputs["Strength"].default_value = bump; w.inputs["Distance"].default_value = depth*6; K(height, w.inputs["Height"]); K(w.outputs[0], p.inputs["Normal"])
    return m
def light_mat(name, c, power):
    if name not in MATS: m = MATS[name] = material(name, (0, 0, 0)); b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Emission Color"].default_value = (*C(c), 1); b.inputs["Emission Strength"].default_value = power
    return MATS[name]
def plain(name, c, rough=.7, metal=0, coat=0):
    if name not in MATS: MATS[name] = material(name, C(c), rough, metal, coat=coat)
    return MATS[name]
def velvet(name, c):
    if name not in MATS: m = MATS[name] = material(name, C(c), .9, bump=(3, .3, .1)); b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Sheen Weight"].default_value = .9; b.inputs["Sheen Tint"].default_value = (*np.clip(C(c)*3+.05, 0, 1), 1)
    return MATS[name]

# ---------- Shapes, in the game's axes ----------
def box(c, s, m, turn=0, bevel=0, tip=0, roll=0):
    """c: the middle. s: width, height, depth. turn: about the upright, in radians."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=W(c)); o = bpy.context.object; o.scale = (s[0], s[2], s[1]); o.rotation_euler = (tip, roll, turn); put(o, m)
    if bevel:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); d = o.modifiers.new("b", "BEVEL"); d.width = bevel; d.segments = 2
    return o
def lathe(profile, c, m, n=24, smooth=True, squash=1):
    """profile: (radius, height) from the bottom up."""
    r, y = (np.array(q, float)[:, None] for q in zip(*profile)); b = np.linspace(0, 2*math.pi, n, endpoint=False)[None, :]
    o = put(grid_mesh("lathe", c[0]+np.sin(b)*r, c[1]+y+0*b, c[2]+np.cos(b)*r*squash, wrap=True), m)
    if not smooth:
        for f in o.data.polygons: f.use_smooth = False
    return o
def ball(c, r, m): return lathe([(max(1e-3, math.sin(t)*r), -math.cos(t)*r) for t in np.linspace(0, math.pi, 13)], c, m, 20)
def tube(points, r, m, n=8):
    k = bpy.data.curves.new("tube", "CURVE"); k.dimensions = "3D"; k.bevel_depth = r; k.bevel_resolution = 2; s = k.splines.new("POLY"); s.points.add(len(points)-1)
    for q, p in zip(s.points, points): q.co = (*W(p), 1)
    return put(link(bpy.data.objects.new("tube", k)), m)
def copy(objects, by, turn=0, about=(0, 0, 0), scale=1):
    """The same things again somewhere else, sharing their shapes."""
    from mathutils import Matrix
    bpy.context.view_layer.update(); M = Matrix.Translation(W(np.array(about)+by)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector(W(about))); out = []
    for o in objects: q = o.copy(); link(q); q.matrix_world = M @ o.matrix_world; out.append(q)
    return out
def made(f, *a, **k):
    """Runs f and says which objects it made."""
    was = set(bpy.data.objects); f(*a, **k); return [o for o in bpy.data.objects if o not in was]
def drape(x0, x1, top, bottom, z, m, folds=9, depth=.8, axis="x", gather=0):
    """A curtain hanging in folds, drawn in at the middle of its height by `gather`."""
    t, h = np.meshgrid(np.linspace(0, 1, folds*14), np.linspace(0, 1, 40), indexing="ij"); pull = 1-gather*np.exp(-((h-.38)/.22)**2); f = np.sin(t*folds*2*math.pi+.6*np.sin(h*5))*depth*(.45+.55*(1-h))
    u = x0+(x1-x0)*t*pull if gather >= 0 else x0+(x1-x0)*(1-(1-t)*(1+gather*np.exp(-((h-.38)/.22)**2))); y = bottom+(top-bottom)*h; w = z+f
    return put(grid_mesh("drape", u, y, w) if axis == "x" else grid_mesh("drape", w, y, u), m)
def roof(x, z, height=1.):
    """How high the ceiling is over a spot (a ray straight up)."""
    dg = bpy.context.evaluated_depsgraph_get(); h, p, *_ = SC.ray_cast(dg, W((x, height, z)), Vector((0, 0, 1))); return p[2] if h else None
def backdrop(power, colour="#000000"):
    wd = bpy.data.worlds.new("w"); SC.world = wd; wd.use_nodes = True; b = wd.node_tree.nodes["Background"]; b.inputs[0].default_value = (*C(colour), 1); b.inputs[1].default_value = power
def slab(half, y=-.45, round_=1.2, drop=9):
    """The height of a table top with softened corners."""
    hx, hz = half
    def f(x, z):
        q = np.hypot(np.maximum(np.abs(x)-hx+round_, 0), np.maximum(np.abs(z)-hz+round_, 0))-round_; return y-ss(-.22, .02, q)*.16-(q > .02)*drop
    return f
def patch_of(x, z, cx, cz, w, d, turn):
    """Where (x, z) falls on something lying flat: (on it, across, along)."""
    c, s = math.cos(turn), math.sin(turn); u, v = ((x-cx)*c+(z-cz)*s)/w, (-(x-cx)*s+(z-cz)*c)/d; return (np.abs(u) < .5) & (np.abs(v) < .5), u, v
def table(H, look, mat):
    """The table the board stands on, and everything else kept out of its picture from above."""
    NO_MID.add(WORLD); FAR_ONLY.extend(o for o in bpy.data.objects if o.type in ("MESH", "CURVE")); lows = ground(H, look, mat, -2.2, clip=True, mid=False); board(); return lows
def grain(x, z, a, b, along="x", board=3.1):
    u, v = (x, z) if along == "x" else (z, x); k = np.floor(v/board); n = fbm(u*.22+k*7.7, v*2.6+k*3.1, n=6); fine = fbm(u*1.1+k, v*14, n=3); seam = ss(.03, .0, np.abs((v/board) % 1-.5)-.485+.0)*0
    c = mix(C(a), C(b), np.clip(n*1.7-.35+(h3(k.astype(np.int64), 3, 9)-.5)*.35+(fine-.5)*.3, 0, 1)); edge = np.minimum((v/board) % 1, 1-(v/board) % 1)*board; return c*(1-.7*ss(.05, .0, edge))[..., None]
none = lambda x: np.zeros((*x.shape, 3))
def chair(c, turn, wood, seat, s=1):
    """A bentwood chair; c is where it stands."""
    def one():
        x, y, z = 0, 0, 0
        for a in (-1, 1):
            tube([(a*3.2, 0, 3.4), (a*2.9, 10, 3)], .38, wood); tube([(a*3.6, 0, -4), (a*3.2, 10, -3.4), (a*3.1, 16, -4), (a*2.2, 20.4, -4.7), (0, 21.6, -4.9)], .42, wood); tube([(a*1.5, 10, -3.4), (a*1.6, 16, -4), (0, 19, -4.6)], .26, wood)
        lathe([(0.01, 9.5), (4.3, 9.5), (4.5, 10), (4.3, 10.6), (0.01, 10.9)], (0, 0, 0), seat); tube([(-3, 5, 3.2), (3, 5, 3.2)], .22, wood); tube([(-3.3, 5, -3.6), (3.3, 5, -3.6)], .22, wood)
    key = "chair"+wood.name+seat.name
    if key not in MATS: MATS[key] = made(one); [setattr(o, "hide_render", True) for o in MATS[key]]
    for o in copy(MATS[key], np.array(c), turn, scale=s): o.hide_render = False
def chessmen(c, s, seed, turn=0, y=0):
    """A small board part way through a game, on a table across the room."""
    light, dark = plain("cm_l", "#e2c89a", .4), plain("cm_d", "#3b1c10", .4); r = np.random.default_rng(seed); cs, sn = math.cos(turn), math.sin(turn)
    for i in range(8):
        for j in range(8):
            u, v = (i-3.5)*s, (j-3.5)*s; box((c[0]+u*cs-v*sn, c[1]+.1, c[2]+u*sn+v*cs), (s, .25, s), light if (i+j) % 2 else dark, turn=-turn)
            if r.random() < (.55 if j in (0, 1, 6, 7) else .14): h = s*r.uniform(1.1, 1.9); lathe([(s*.33, 0), (s*.34, .15*h), (s*.15, .3*h), (s*.13, .62*h), (s*.23, .72*h), (s*.16, .92*h), (.01, h)], (c[0]+u*cs-v*sn, c[1]+.2, c[2]+u*sn+v*cs), light if j > 3 else dark, 10)
def picture_frame(c, w, h, axis, gold, seed, tone="#3a2a20", out=1):
    x, y, z = c; r = np.random.default_rng(seed); t = .8; cv = tex("canvas%d" % (seed % 5), tone, ["#8a6a48", "#56684e", "#7a4a3a", "#4a5a78", "#a08a60"][seed % 5], scale=.35, contrast=2.4, axis="x" if axis == "x" else "y", bump=0)
    if axis == "x":
        box((x, y, z), (w, h, .3), cv)
        for a in (-1, 1): box((x+a*w/2, y, z+out*.2), (t, h+t, .9), gold, bevel=.2); box((x, y+a*h/2, z+out*.2), (w+t, t, .9), gold, bevel=.2)
    else:
        box((x, y, z), (.3, h, w), cv)
        for a in (-1, 1): box((x+out*.2, y, z+a*w/2), (.9, h+t, t), gold, bevel=.2); box((x+out*.2, y+a*h/2, z), (.9, t, w+t), gold, bevel=.2)

# ---------- The pizza monster's: a dumpster in an alley, its lid thrown open ----------
def alley():
    def f(dx, dy, dz):
        n = fbm(dx*2.2/(np.abs(dy)+.3)+3, dz*2.2/(np.abs(dy)+.3), n=6); c = mix(C("#f09a5a"), C("#38507e"), ss(-.05, .55, dy)); c = mix(c, C("#16264a"), ss(.45, 1, dy)); return mix(c, mix(C("#e8805a"), C("#6a6a94"), ss(.1, .7, dy)), ss(.5, .72, n)*.75)+(stars(dx, dy, dz)*ss(.4, .8, dy))[..., None]
    sky(f, .75); sun((-.55, .42, .30), C("#ffb070"), 1.5, 4)
    B = tex("brick", "#7a3524", "#a0563a", "brick", 1.1, .9, size=(5, 1.7), mortar="#5a4a40", bump=.6, depth=.12); B2 = tex("brick_y", "#5c3428", "#85503a", "brick", 1.1, .9, axis="y", size=(5, 1.7), mortar="#4a4038", bump=.6, depth=.12)
    FL = -22; conc = tex("concrete", "#4a4844", "#77736a", scale=.35, rough=.9, axis="x"); iron = tex("iron", "#22262a", "#3f3a36", scale=.8, rough=.5, metal=.6); warm = light_mat("warm", "#ffb45a", 5); dim = light_mat("dim", "#e88a3a", 1.4); dark = plain("glass", "#0c131c", .08)
    # The wall behind the lid, and the two sides of the alley running off down the street.
    box((-14, 36, -39), (78, 120, 4), B); box((-54, 40, 0), (4, 130, 90), B2); box((58, 28, 30), (4, 100, 60), B2)
    box((78, 44, -96), (60, 130, 50), tex("brick3", "#4a3a3c", "#6a5450", "brick", 1, .9, size=(5, 1.7), bump=.4)); box((44, 60, -190), (60, 130, 30), plain("farwall", "#2c3350")); box((8, 40, -230), (60, 90, 30), plain("farwall2", "#38416a"))
    for i in range(40): box((rnd.uniform(18, 72), rnd.uniform(6, 110), -174.6), (2.4, 3.6, .3), dim if i % 3 else warm)
    def window(x, y, z, lit, axis="x"):
        q = 1 if axis == "x" else 0; d = (9, 14, .4) if q else (.4, 14, 9); box((x, y, z), d, warm if lit else dark); fr = plain("frame", "#c9b48a" if not lit else "#c9b48a", .6)
        for a in (-1, 0, 1): box((x+a*4.5*q, y, z+a*4.5*(1-q)), (.7, 15, .9) if q else (.9, 15, .7), fr); 
        for a in (-1, 0, 1): box((x, y+a*7, z), (10, .8, .9) if q else (.9, .8, 10), fr)
        box((x, y-8, z+q*.6), (11, 1.2, 3) if q else (3, 1.2, 11), conc)
    for x, y, l in ((-40, 34, 0), (-40, 62, 1), (-14, 62, 0), (12, 62, 1), (12, 90, 0), (-14, 90, 1), (-40, 90, 0)): window(x, y, -36.9, l)
    for z, y, l in ((-10, 40, 1), (18, 40, 0), (-10, 70, 0), (18, 70, 1)): window(-51.9, y, z, l, "y")
    for z, y, l in ((12, 30, 0), (36, 30, 1), (24, 58, 0)): window(55.9, y, z, l, "y")
    # A fire escape, its ladder hanging down.
    for y in (47, 76):
        box((-1, y, -32), (36, .5, 9), iron)
        for x in np.arange(-19, 18, 2.2): tube([(x, y, -27.6), (x, y+7, -27.6)], .16, iron)
        tube([(-19, y+7, -27.6), (17, y+7, -27.6)], .28, iron); tube([(-19, y+3.6, -27.6), (17, y+3.6, -27.6)], .18, iron)
    for a in (-1, 1): tube([(-13+a*1.8+0, 47, -29), (13+a*1.8, 76, -29)], .35, iron); tube([(15+a*1.7, 22, -28), (15+a*1.7, 48, -28)], .28, iron)
    for i in range(11): tube([(13.3, 23+i*2.4, -28), (16.7, 23+i*2.4, -28)], .2, iron)
    # A lamp over the back door, pipes, posters, bins and boxes against the wall.
    door = tex("door", "#3c5a50", "#557a6a", "noise", .7, .6); box((-34, 0, -36.8), (13, 34, .8), door); box((-34, 17.6, -36.6), (15, 1.4, 1.6), conc); ball((-28.6, -1, -36), .7, plain("knob", "#c9a14a", .3, 1))
    tube([(-34, 24, -37), (-34, 25.6, -33), (-34, 24.6, -30.5)], .35, iron); lathe([(3.2, -1.6), (2.8, -.6), (.8, 1), (.4, 1.6)], (-34, 24.4, -30.5), iron); ball((-34, 22.8, -30.5), 1.3, light_mat("bulb", "#ffd08a", 30)); lamp((-34, 21.5, -29.5), C("#ffb665"), 9000, 1.2)
    tube([(24, -22, -36), (24, 96, -36)], .9, iron); tube([(-50, 96, -30), (-50, -22, -30)], .8, iron)
    for x, y, w, h, c1, c2 in ((36-34, 9, 9, 13, "#c9b48a", "#8a3a2a"), (12, 7, 8, 11, "#a03a2a", "#e0b050"), (-15, 12, 8, 11, "#3a5a78", "#c0a878")): box((x, y, -36.8), (w, h, .15), tex("poster%d" % x, c1, c2, scale=.22, contrast=4, bump=.1), roll=rnd.uniform(-.05, .05))
    cans = plain("can", "#6a7272", .4, .8)
    for x, z in ((38, -28), (47, -24)): lathe([(4.6, 0), (5, .4), (4.8, 1), (5.4, 13), (5.7, 13.4), (5.7, 14)], (x, FL, z), cans); lathe([(5.9, 14), (5.4, 15), (2, 16), (.8, 16.2), (.8, 17), (.01, 17)], (x+rnd.uniform(-1, 1), FL+.2, z), cans)
    bag = plain("bag", "#141518", .25); card = tex("card", "#8a6038", "#b88a58", scale=.6, rough=.95)
    for i in range(16): FAR_ONLY.append(put(rock("bag", (rnd.uniform(26, 52), FL+2.5, rnd.uniform(-34, -10)), rnd.uniform(3, 4.6), i*2.1, (1.1, .8, 1), .35, 1.6, 90), bag if i % 3 else card))
    for x, y, z, s in ((-46, FL+5, -24, 10), (-45, FL+14, -25, 8), (-38, FL+4, -27, 7)): box((x, y, z), (s, s, s), card, turn=rnd.uniform(-.4, .4), bevel=.1)
    # The street: wet, and shining under the lamp at its end.
    street = tex("street", "#15171b", "#33343a", scale=.25, rough=.28, axis="z", bump=.3, contrast=2.2); box((10, FL-1, -80), (260, 2, 330), street)
    tube([(66, FL, -62), (66, 40, -62), (62, 47, -62), (54, 48, -62)], .8, iron); lathe([(3, -1), (2.2, .6), (.3, 1.6)], (54, 47, -62), iron); ball((54, 46, -62), 1.7, light_mat("bulb", "#ffd08a", 30)); lamp((54, 44, -62), C("#ffc070"), 26000, 1.5)
    # The lid: two flaps of ribbed plastic thrown back against the wall, and their hinge.
    lid = tex("lid", "#1d4a34", "#2f6a4a", scale=.5, rough=.55, bump=.4); rim = tex("rim", "#2a5a42", "#7a4a2a", scale=.6, rough=.6, metal=.3, contrast=2.6)
    for x in (-11.2, 11.2):
        box((x, 13.5, -25.8), (21.6, 27, .8), lid, tip=.30, bevel=.3)
        for i in range(-3, 4): box((x+i*2.9, 13.5, -25.2), (.9, 25, .7), lid, tip=.30, bevel=.2)
    tube([(-23, .9, -21.6), (23, .9, -21.6)], .6, rim)
    lamp((0, 30, 22), C("#ffd0a0"), 16000, 6); lamp((-30, 60, 10), C("#ffb27a"), 26000, 8); lamp((40, 50, 0), C("#8fb0ff"), 22000, 9)
    lamp((-6, 26, 16), C("#ffc896"), 9000, 6); lamp((10, 30, -12), C("#ffb070"), 7000, 5)
    # What it holds: real rubbish, heaped to the rim, with a flattened pizza box for the board.
    room_ = [o for o in bpy.data.objects if o.type in ("MESH", "CURVE")]; FAR_ONLY.extend(room_); bx, z0, z1 = 21.5, -21, 17
    mound = lambda x, z: -.75-.9*ss(4.9, 7.5, np.hypot(x, z))+1.5*ss(8, 15, np.hypot(x, z+2))*fbm(x*.16+3, z*.16, n=3)
    a = np.linspace(-24, 24, 300); z, x = np.meshgrid(a, a, indexing="ij"); base = grid_mesh("base", np.clip(x, -bx, bx), mound(x, z)-.4, np.clip(z, z0, z1)); paint(base, "col", mix(C("#1c1813"), C("#5a4630"), fbm(x*1.5, z*1.5))); put(base, material("base", rough=.9)); kinds, k = scanned(), 0
    for i in range(1500):
        x, z = rnd.uniform(-bx+1, bx-1), rnd.uniform(z0+1, z1-1); far = max(abs(x), abs(z)); front = z > 4 and abs(x) < 8
        if far < 5.4: continue
        y = float(mound(np.array(x), np.array(z)))-.35*front
        if i % 5 < 2: crumple(rnd.choice(["paper", "paper", "news", "brown", "brown", "foil", "red", "green"]), (x, y+rnd.uniform(-.2, .2), z), rnd.uniform(.35, .9)*(.75 if front else 1), i)
        else: src, s, mid = kinds[k % len(kinds)]; k += 1; lying(src, s, mid, x, y+.05, z, i % 2, rnd.uniform(.85, 1.35)*(.5 if front else 1)*(.6 if far < 6.5 else 1))
    for o in list(FAR_ONLY): o.hide_viewport = True
    for a_, w in ((-1, 0), (1, 0)): box((a_*(bx+.5), -4, (z0+z1)/2), (1.1, 10, z1-z0+2.2), rim, bevel=.2)
    for q in (z0-.5, z1+.5): box((0, -4, q), (2*bx+2, 10, 1.1), rim, bevel=.2)
    box((0, -.52, 0), (10.2, .14, 10.2), tex("pizzabox", "#a9743f", "#c2925a", "wood", 2, .9, bump=.2), turn=.06); bpy.context.view_layer.update()
    for o, *_ in kinds: o.hide_viewport = True
    inside = lambda x, z: (np.abs(x) < bx+1) & (z > z0-1) & (z < z1+1); hole = lambda x, z: (np.abs(x) < 11.7) & (np.abs(z) < 11.7)
    lows = [seen_from_above("low_near", NEAR, inside, 1.7, 19000, 220), seen_from_above("low_mid", MID, lambda x, z: inside(x, z) & ~hole(x, z), 1.7, 11000, 250)]; board(4.45, -.45); return lows

# ---------- The polar bear's: a cave inside the glacier ----------
def shell(r_of, top, low, n=2600, m=900, name="shell"):
    n, m = int(n*Q), int(m*Q); T, A_ = np.meshgrid(np.linspace(0, 1, m), np.linspace(0, 2*math.pi, n, endpoint=False), indexing="ij"); x, y, z = r_of(T, A_); return grid_mesh(name, x, low+(top-low)*y, z, wrap=True)
def cave():
    def f(dx, dy, dz): n = fbm(dx*4, dy*7, dz*4); c = mix(C("#ffc890"), C("#5a8ad0"), ss(-.02, .5, dy)); return mix(C("#1c4a6a"), mix(c, C("#fff0e0"), ss(.5, .8, n)*.6)*1.6, ss(-.05, .0, dy))
    sky(f, .9); FLOOR = -1.2
    def r_of(T, A_):
        s, c = np.sin(A_), np.cos(A_); th = T*math.pi*.5; bx, bz = np.sin(A_)*44, -np.cos(A_)*54; d1, d2, cid, *_ = cells(A_*9/math.pi*2.2+.6*fbm(s*3, c*3, T*3), T*9+.6*fbm(s*3+4, c*3, T*3), .9, 17)
        scal = ss(0, .75, d1)*2.6; big = fbm(s*2.2+3, c*2.2, T*3)-.5; k = np.cos(th)**.55*(1+.34*big)+scal*.03+.02*ridged(s*7, c*7, T*9); y = np.sin(th)*(1+.25*big)+.012*scal; return bx*k, y, bz*k
    def mouth(T, A_):          # the way out, ahead and to the right
        a = ((A_-.30+math.pi) % (2*math.pi))-math.pi; return (a/.34)**2+((T-.08)/.24)**2+.45*(fbm(np.sin(A_)*6, np.cos(A_)*6, T*7)-.5)
    o = shell(r_of, 40, FLOOR-6); n, m = int(2600*Q), int(900*Q); T, A_ = np.meshgrid(np.linspace(0, 1, m), np.linspace(0, 2*math.pi, n, endpoint=False), indexing="ij"); w = mouth(T, A_); co = np.zeros(n*m*3, np.float32); o.data.vertices.foreach_get("co", co); co = co.reshape(m, n, 3)
    x, y, z = co[..., 0], co[..., 2], -co[..., 1]; lay = fbm(x*.05, y*.55+1.4*fbm(x*.06, z*.06), z*.05, n=5); crk = ridged(x*.09, y*.12, z*.09, n=6); col = mix(C("#0f5f94"), C("#8fd8f2"), np.clip(lay*1.7-.35, 0, 1)); col = mix(col, C("#e4f6ff"), ss(.62, .8, crk)*.7); col = mix(col, C("#0a3a66"), ss(.30, .16, crk)*.6)
    back = np.exp(-np.clip(w, 0, 9)*.55); e = col*(.05+.55*back)[..., None]*mix(C("#58c4f4"), C("#ffe0b8"), back**2*.6)+col*(.16*ss(.1, .9, T))[..., None]*C("#4aa8f0"); paint(o, "col", col); paint(o, "emit", e)
    import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); wf = w.ravel(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if wf[v.index] < 1], context="VERTS"); bm.to_mesh(o.data); bm.free(); put(o, material("glacier", rough=.3, emit=True, bump=(.7, .5, .5)))
    # Peaks outside, in the last of the sun.
    a = np.linspace(-.9, 1.5, int(700*Q)); d = np.linspace(75, 300, int(260*Q)); D, AZ = np.meshgrid(d, a, indexing="ij"); x, z = np.sin(AZ)*D, -np.cos(AZ)*D; hh = eroded(x*.014, z*.014)*62*ss(75, 210, D)-6; g0, g1 = np.gradient(hh); r = grid_mesh("range", x, hh, z); paint(r, "col", mix(C("#4a5a72"), C("#f4f8fc"), ss(2.6, .9, np.hypot(g0, g1)))); put(r, material("range", rough=.8, fog=(C("#ffc09a"), 70, 460, .5)))
    sun((.55, .34, -.92), C("#ffc48a"), 7, 3); lamp((10, 14, -30), C("#ffd9b0"), 5000, 6); lamp((0, 24, 6), C("#7ac8ff"), 5200, 6); lamp((-26, 6, 8), C("#3aa0f0"), 2600, 4); lamp((26, 8, 14), C("#5ab8ff"), 2200, 4)
    ice_m = material("icicle", C("#a8e2f8"), .16, bump=(2, .3, .1)); ice_m.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (*C("#3a9ad8"), 1); ice_m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = .22
    def spike(x, y, z, h, r, seed): t = np.linspace(0, 1, 26); b = np.linspace(0, 2*math.pi, 16, endpoint=False); T, B = np.meshgrid(t, b, indexing="ij"); q = r*(1-T)**.8*(.8+.4*vn(np.cos(B)*2+seed, np.sin(B)*2, T*9))+.02; put(grid_mesh("spike", x+np.cos(B)*q+.3*np.sin(T*3+seed)*r, y+h*T, z+np.sin(B)*q, wrap=True), ice_m)
    bpy.context.view_layer.update()
    for i in range(230):
        a, d = rnd.uniform(0, 2*math.pi), rnd.uniform(12, 42); x, z = math.sin(a)*d, -math.cos(a)*d*1.15; y = roof(x, z)
        if y and y > 12: spike(x, y+1.5, z, -min(y*.6, rnd.uniform(3, 9)*(1+(i % 5 == 0)*1.4)), rnd.uniform(.4, 1.5), i)
    for i in range(46): a = rnd.uniform(.75, 5.9); d = rnd.uniform(24, 40); spike(math.sin(a)*d, FLOOR-.5, -math.cos(a)*d*1.1, rnd.uniform(3, 14), rnd.uniform(1, 3), i+200)
    for a, d in ((-.62, 36), (1.25, 33), (2.4, 34), (-2.2, 36)):       # columns, floor to roof
        T, B = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, 2*math.pi, 40, endpoint=False), indexing="ij"); q = (2.0+4.6*np.abs(T-.48)**1.5*2.4)*(.8+.45*ridged(np.cos(B)*1.3+a, np.sin(B)*1.3, T*2.4)); put(grid_mesh("column", math.sin(a)*d+np.cos(B)*q, FLOOR-1+T*36, -math.cos(a)*d+np.sin(B)*q, wrap=True), ice_m)
    def H(x, z):
        far = np.maximum(np.abs(x), np.abs(z)); r = np.hypot(x/44, z/54); d1, d2, cid, *_ = cells(x*.2+.5*fbm(x*.3, z*.3), z*.2+.5*fbm(z*.3+4, x*.3), .9, 11); drift = ss(5.2, 9, far)*(fbm(x*.22+2, z*.22, n=5)*1.5-.45); slabs = ss(6, 9, far)*(cid > .62)*ss(.05, .16, d2-d1)*(.35+.9*cid); edge = ss(.72, 1.0, r)*(4+5*ridged(x*.1, z*.1)); return -.42+np.maximum(drift, 0)+slabs+edge
    def look(x, z, y, s):
        far = np.maximum(np.abs(x), np.abs(z)); cr = ridged(x*.35+.6*fbm(x, z), z*.35, n=5); hair = ss(.03, 0, (lambda q: q[1]-q[0])(cells(x*.45+.9*fbm(x*.7, z*.7), z*.45+.9*fbm(z*.7+8, x*.7), .95, 3))); c = mix(C("#1c6a98"), C("#5fb4d6"), fbm(x*.5, z*.5)); c = mix(c, C("#c8eefc"), ss(.66, .9, cr)*.55+hair*.5); snow = ss(-.36, -.05, y)*ss(.5, .8, s); c = mix(c, mix(C("#cfe4f2"), C("#f4fafe"), fbm(x*2, z*2)), snow); c = mix(c, C("#2f9cc8"), ss(.85, .5, s)*.7)
        return c, (1-snow)[..., None]*C("#0f6aa0")*.22
    FAR_ONLY.extend(o for o in bpy.data.objects if o.type == "MESH"); lows = ground(H, look, material("lake", rough=.18, emit=True, bump=(3, .2, .04)), -6); board(); return lows

# ---------- The fire dragon's: the hoard under the mountain ----------
def hoard():
    backdrop(.25, "#3a1408"); LOW = -3
    def r_of(T, A_):
        s, c = np.sin(A_), np.cos(A_); th = T*math.pi*.5; k = np.cos(th)**.5*(1+.5*(fbm(s*2.4+5, c*2.4, T*3)-.5)+.16*(ridged(s*5, c*5, T*5)-.5)); return s*50*k, np.sin(th)*(1+.3*(fbm(s*3, c*3)-.5)), -c*62*k
    o = shell(r_of, 44, LOW-6); co = np.zeros(len(o.data.vertices)*3, np.float32); o.data.vertices.foreach_get("co", co); co = co.reshape(-1, 3); x, y, z = co[:, 0], co[:, 2], -co[:, 1]
    az = np.arctan2(x, -z); fall = np.zeros(x.shape)
    for a, w in ((-.36, .055), (.52, .04), (.62, .022), (-1.45, .05), (2.6, .05)): fall = np.maximum(fall, np.exp(-(((az-a+.03*np.sin(y*.22)+.05*(fbm(y*.1, a*9)-.5))/(w*(1.25-.012*y)))**2)))
    vein = ss(.82, .95, ridged(x*.05, y*.06, z*.05, n=5))*.7; n = fbm(x*.3, y*.3, z*.3); hot = np.clip(fall*(.6+.7*fbm(az*40, y*.12))+vein, 0, 1.2); paint(o, "col", mix(C("#1c1210"), C("#5a4038"), n)); paint(o, "emit", (hot**1.3)[..., None]*mix(C("#ff3a08"), C("#ffc060"), np.clip(hot, 0, 1)**2)*4); put(o, material("cavern", rough=.8, emit=True, bump=(.5, .7, 1)))
    rockm = tex("spire", "#1e1411", "#54392f", scale=.3, rough=.9, bump=.6, depth=.3)
    def spire(x, y, z, h, r, sd): T, B = np.meshgrid(np.linspace(0, 1, 40), np.linspace(0, 2*math.pi, 22, endpoint=False), indexing="ij"); q = r*(1-T)**.7*(.65+.7*ridged(np.cos(B)*1.2+sd, np.sin(B)*1.2, T*3))+.03; put(grid_mesh("spire", x+np.cos(B)*q, y+h*T, z+np.sin(B)*q, wrap=True), rockm)
    bpy.context.view_layer.update()
    for i in range(80):
        a, d = rnd.uniform(0, 6.28), rnd.uniform(14, 46); x, z = math.sin(a)*d, -math.cos(a)*d*1.15; y = roof(x, z)
        if y and y > 14: spire(x, y+2, z, -min(y*.6, rnd.uniform(5, 18)), rnd.uniform(1, 3.4), i)
    for i in range(22): a, d = rnd.uniform(.8, 5.5), rnd.uniform(34, 46); spire(math.sin(a)*d, LOW, -math.cos(a)*d*1.1, rnd.uniform(6, 20), rnd.uniform(2, 4.6), i+90)
    gold, dull, silver = plain("gold", "#ffb52e", .22, 1), plain("dull", "#b8761c", .34, 1), plain("silver", "#c8ccd4", .25, 1); wood = tex("chest", "#6a3a1c", "#a8683a", "wood", 1.2, .55); gem = [light_mat("ruby", "#ff1830", .5), light_mat("emerald", "#12d060", .35), light_mat("sapph", "#2a60ff", .5)]
    # Chests, cups, crowns, shields and swords standing out of the gold.
    def chest(x, z, t, s=1):
        def one():
            box((0, 3, 0), (13, 6, 8), wood, bevel=.2); lathe([(.01, -6.5), (4, -6.5), (4, 6.5), (.01, 6.5)], (0, 0, 0), wood); o = bpy.context.view_layer.objects.active
            for a in (-5, 0, 5): box((a, 3, 0), (1, 6.3, 8.4), gold, bevel=.1)
            box((0, 6, 0), (13.4, .7, 8.4), gold, bevel=.1); box((0, 10.5, -5.6), (13, 8, 1), wood, tip=-.35, bevel=.2); box((0, 10.6, -5.2), (13.4, .8, 1.3), gold, tip=-.35)
            for i in range(50): lathe([(.01, 0), (.62, 0), (.62, .12), (.01, .12)], (rnd.uniform(-5.6, 5.6), 6+rnd.uniform(0, 1.6), rnd.uniform(-3.4, 3.4)), gold, 12)
        if "chest!" not in MATS: q = made(one); MATS["chest!"] = [o for o in q if o.name.split(".")[0] != "lathe" or o.data.polygons and max(v.co.z for v in o.data.vertices) < 9 and len(o.data.vertices) < 60]; [setattr(o, "hide_render", True) for o in q]
        for o in copy(MATS["chest!"], np.array((x, HH(x, z)-.8, z)), t, scale=s): o.hide_render = False
    def HH(x, z): return float(H(np.array([[x]]), np.array([[z]]))[0, 0])
    def H(x, z):
        far = np.maximum(np.abs(x), np.abs(z)); r = np.hypot(x/50, z/62); hill = ss(5.4, 15, far)*(fbm(x*.09+3, z*.09, n=4)*7.4-2.6)+ss(14, 30, -z)*2.0; return -.50+np.maximum(hill, -.5*ss(5, 8, far))+ss(5, 7, far)*.28*fbm(x*1.1, z*1.1)+ss(.75, 1, r)*(5*ridged(x*.09, z*.09))+coins(x, z)[0]*ss(4.6, 5.2, far)
    def coins(x, z, f=1.9):
        best, tone, ang = np.full(x.shape, -1.), np.zeros(x.shape), np.zeros(x.shape)
        for k in range(3):
            d1, _, cid, cx, cz = cells(x*f+k*3.3, z*f+k*1.7, .9, 40+k); t = (cid-.5)*1.1; dx = (x*f+k*3.3-cx); h = np.where(d1 < .47, .10*k+.13+dx*t*.32+.03*ss(.36, .42, d1), -1); n = h > best; best = np.where(n, h, best); tone = np.where(n, cid, tone); ang = np.where(n, d1, ang)
        return np.maximum(best, 0)*.55, tone, ang, best
    chest(-17, -17, .5, .8); chest(15, -21, -.5, .9); chest(22, 5, -1.4, .8); chest(-22, 8, 1.2, .8)
    def cup(x, z, s, m, lean=0): lathe([(1.5*s, 0), (1.4*s, .25*s), (.35*s, .7*s), (.35*s, 2.4*s), (1.2*s, 3*s), (1.75*s, 4.4*s), (1.8*s, 5.6*s), (1.6*s, 5.6*s), (1.4*s, 4.2*s), (.01, 3.4*s)], (x, HH(x, z)-.3, z), m)
    for i in range(16): a, d = rnd.uniform(-1.9, 1.9), rnd.uniform(13, 28); cup(math.sin(a)*d, -math.cos(a)*d, rnd.uniform(.4, .8), [gold, silver, dull][i % 3])
    for x, z, t in ((-8.5, -19, .2), (6, -23, -.25), (-25, -20, .3), (27, -20, -.2), (4, -25, .1)):
        y = HH(x, z); box((x, y+4, z), (1.0, 12, .25), silver, roll=t); box((x+math.sin(t)*6, y+4+math.cos(t)*6, z), (4.4, .7, .7), gold, roll=t); box((x+math.sin(t)*7.6, y+4+math.cos(t)*7.6, z), (.6, 3, .6), wood, roll=t); ball((x+math.sin(t)*9.3, y+4+math.cos(t)*9.3, z), .6, gem[int(abs(x)) % 3])
    for x, z, t in ((-20, -26, .5), (20, -30, -.4), (0, -34, 0)): o = lathe([(.01, 1.1), (1.2, 1.0), (1.4, .7), (4.6, .3), (5, .4), (5, 0)], (0, 0, 0), silver); lathe; o.location = W((x, HH(x, z)+4, z)); o.rotation_euler = (math.pi/2-.35, 0, t)
    for i in range(44): a, d = rnd.uniform(0, 6.28), rnd.uniform(8, 26); x, z = math.sin(a)*d, -math.cos(a)*d; lathe([(.01, -.5), (.42, 0), (.3, .3), (.01, .3)], (x, HH(x, z)+.35, z), gem[i % 3], 7, False)
    for p, c, w in (((0, 22, -40), "#ff7a2a", 15000), ((-24, 14, -26), "#ff6a20", 7000), ((26, 14, -24), "#ff8a3a", 7000), ((0, 26, 8), "#ffc890", 12000), ((0, 14, -12), "#ffb060", 5000), ((-28, 10, 20), "#ff5a18", 3500), ((30, 10, 18), "#ff5a18", 3500)): lamp(p, C(c), w, 4)
    def look(x, z, y, s):
        h, tone, d, b = coins(x, z); far = np.maximum(np.abs(x), np.abs(z)); r = np.hypot(x/50, z/62); c = mix(C("#c07a14"), C("#ffc648"), tone); c = np.where((tone > .9)[..., None], C("#c8ccd4"), c); c = c*(1-.35*ss(.30, .36, d)*ss(.44, .38, d))[..., None]; c = np.where((b < 0)[..., None], C("#3a1e08"), c); rk = ss(.8, .95, r); c = mix(c, mix(C("#1c1210"), C("#4a342c"), fbm(x*.4, z*.4)), rk)
        on, *_ = patch_of(x, z, 0, 0, 10.6, 10.6, 0); c = np.where(on[..., None], mix(C("#5a1018"), C("#8a1c22"), fbm(x*4, z*4)), c); return c, none(x)
    FAR_ONLY.extend(o for o in bpy.data.objects if o.type == "MESH"); lows = ground(H, look, material("coins", rough=.3, metal=.85), -6); board(); return lows

# ---------- The demon's: his throne hall ----------
def throne():
    backdrop(.12, "#30101c"); FL, X, ZB, ZF, TOP = -.7, 38, -92, 44, 62
    st = tex("stone_x", "#1c1822", "#3f384a", "brick", .6, .8, size=(9, 4.4), mortar="#0e0c12", bump=.5, depth=.15); sy = tex("stone_y", "#1c1822", "#3f384a", "brick", .6, .8, axis="y", size=(9, 4.4), mortar="#0e0c12", bump=.5, depth=.15); plainst = tex("trim", "#2a2432", "#5a5066", scale=.4, rough=.6, bump=.3)
    glass = light_mat("glass", "#ff1c22", 3.2); glass2 = light_mat("glass2", "#ff6a2a", 3.4); violet = light_mat("glass3", "#8a2ae0", 2.4); goldm = plain("gold", "#d09a3a", .3, 1); red = velvet("red", "#7a0c14"); iron = plain("iron", "#17151a", .4, .8); flame = light_mat("flame", "#ffb050", 30)
    box((0, TOP/2, ZB), (X*2+4, TOP+20, 3), st); box((0, TOP/2, ZF), (X*2+4, TOP+20, 3), st)
    for a in (-1, 1): box((a*(X+1), TOP/2, (ZB+ZF)/2), (3, TOP+20, ZF-ZB), sy)
    def arch(w, h, n=20):          # a pointed arch's outline, from its left foot to its right
        t = np.linspace(0, 1, n); R_ = w; left = [(-w/2, 0)]+[(w/2-R_*math.cos(q*math.pi/3), h+R_*math.sin(q*math.pi/3)) for q in t]; return left+[(-x, y) for x, y in left[::-1]]
    def fill(points, at, axis, m, out=0):
        n = len(points); me = bpy.data.meshes.new("pane"); me.from_pydata([W((at[0]+u, at[1]+v, at[2])) if axis == "x" else W((at[0], at[1]+v, at[2]+u)) for u, v in points], [], [tuple(range(n))]); return put(link(bpy.data.objects.new("pane", me)), m)
    def gothic(at, w, h, axis, tones):
        P = lambda u, v, o=0: (at[0]+u, at[1]+v, at[2]+o) if axis == "x" else (at[0]+o, at[1]+v, at[2]+u); d = (1 if at[2] < 0 else -1) if axis == "x" else (-1 if at[0] > 0 else 1)
        fill(arch(w, h), P(0, 0, d*.2), axis, tones[0]); tube([P(u, v, d*.6) for u, v in arch(w+1.4, h)], .9, plainst); tube([P(u, v, d*.5) for u, v in arch(w/2-.2, h*.8, 12)], .01, iron)
        for u in (-w/4, w/4): fill([(u+a*.92, b) for a, b in arch(w/2-1, h*.72, 10)], P(0, 1, d*.35), axis, tones[1])
        for u in (-w/2+.2, 0, w/2-.2): tube([P(u, 0, d*.6), P(u, h+(w*.86 if u == 0 else 1), d*.6)], .34, iron)
        for i in range(1, int(h/5)): tube([P(-w/2, i*5, d*.6), P(w/2, i*5, d*.6)], .2, iron)
        c = P(0, h+w*.32, d*.4); k = lathe([(.01, 0), (w*.19, 0), (w*.19, .2), (.01, .2)], (0, 0, 0), tones[2]); k.location = W(c); k.rotation_euler = (math.pi/2, 0, 0) if axis == "x" else (math.pi/2, 0, math.pi/2)
    gothic((0, 20, ZB+1.6), 26, 18, "x", (glass, glass2, violet))
    for a in (-1, 1): gothic((a*26, 16, ZB+1.6), 10, 18, "x", (glass, violet, glass2))
    zs = [-80, -58, -36, -14, 8, 30]
    for z in zs:
        for a in (-1, 1): gothic((a*(X-.6), 14, z+11 if z < 30 else z), 9, 20, "y", (glass, violet if z % 4 else glass2, glass2))
    def column():
        for u, v in ((0, 0), (1.9, 0), (-1.9, 0), (0, 1.9), (0, -1.9)): lathe([(1.5, 0), (1.5, 44)], (u, FL, v), plainst, 14)
        lathe([(5.2, 0), (5.2, 2), (4.2, 3), (4.4, 4), (3.4, 5)], (0, FL, 0), plainst, 8, False); lathe([(3.2, 40), (4.2, 42), (4, 43), (5.4, 46), (5.4, 47)], (0, FL, 0), plainst, 8, False)
    col = made(column); [setattr(o, "hide_render", True) for o in col]
    for z in zs:
        for a in (-1, 1):
            for o in copy(col, np.array((a*22, 0, z))): o.hide_render = False
            box((a*20.4, 26, z), (.3, 20, 6), red); box((a*20.3, 27, z), (.4, 6, 3), goldm, roll=0, tip=.78)       # banners
        r = [(-22+22*(1-math.cos(q)), 45+15*math.sin(q)) for q in np.linspace(0, math.pi/2, 12)]; tube([(x, y, z) for x, y in r]+[(-x, y, z) for x, y in r[::-1]], 1.3, plainst); 
        for a in (-1, 1): tube([(a*22, 45+9*math.sin(q), z+22*(1-math.cos(q))/2) for q in np.linspace(0, math.pi, 14)], 1, plainst); tube([(a*22, 46, z), (a*30, 54, z+4), (a*38, 58, z+11)], .8, plainst)
    box((0, 64, (ZB+ZF)/2), (X*2, 2, ZF-ZB), st)
    # The floor, its red carpet, the steps and the throne.
    box((0, FL-1, (ZB+ZF)/2), (X*2, 2, ZF-ZB), tex("floor", "#0d0a12", "#2c2436", "tile", .5, .16, axis="z", size=(7, 7), bump=.08)); box((0, FL+.08, -44), (12, .1, 62), red)
    for a in (-1, 1): box((a*6.2, FL+.14, -44), (.5, .1, 62), goldm)
    for i in range(6): box((0, FL+.7+i*1.4, -80-i*1.6), (40-i*4.4, 1.4, 24-i*1.6), plainst, bevel=.15)
    ty, tz = FL+8.8, -87; box((0, ty+3, tz), (11, 6, 8), iron, bevel=.4); box((0, ty+6.3, tz+.4), (8.6, 1, 7), red, bevel=.4); box((0, ty+15, tz-3.4), (10, 20, 1.6), iron, bevel=.4); box((0, ty+14, tz-2.4), (7.4, 14, .8), red, bevel=.4)
    for a in (-1, 1):
        box((a*5.6, ty+8.6, tz), (1.8, 1.4, 8), goldm, bevel=.4); tube([(a*5, ty+22, tz-3.4), (a*7.4, ty+28, tz-3.4), (a*6.4, ty+35, tz-3), (a*3.6, ty+39, tz-2.4)], .9, iron); tube([(a*2.6, ty+25, tz-3.4), (a*3.4, ty+29, tz-3.4), (a*2.2, ty+33, tz-3)], .6, iron); ball((a*5.6, ty+9.8, tz+3.4), 1, goldm)
    lamp((0, ty+14, tz+16), C("#ff5a3a"), 7000, 3); ball((0, ty+27, tz-3), 1.4, light_mat("eye", "#ff2a1a", 12))
    # Standing candles down the hall, a wheel of them hanging over it.
    def candles():
        tube([(0, FL, 0), (0, 13, 0)], .35, iron); lathe([(2.4, 0), (2, .6), (.4, 1)], (0, FL, 0), iron)
        for i, (u, h) in enumerate(((-3, 12), (-1.5, 13.4), (0, 14.6), (1.5, 13.4), (3, 12))): tube([(0, 11, 0), (u*.8, 10.8, 0), (u, h-1.6, 0)], .2, iron); lathe([(.42, 0), (.42, 2.2), (.1, 2.3)], (u, h-1.6, 0), plain("wax", "#e8d8b8", .5)); lathe([(.05, 0), (.26, .4), (.05, 1.3)], (u, h+.75, 0), flame, 8)
    cn = made(candles); [setattr(o, "hide_render", True) for o in cn]
    for z in (-68, -46, -25):
        for a in (-1, 1):
            for o in copy(cn, np.array((a*11.5, 0, z))): o.hide_render = False
            lamp((a*11.5, 17, z), C("#ff9a4a"), 1700, 1)
    for a in (-1, 1): lamp((a*13, 17, 12), C("#ff9a4a"), 1300, 1); lamp((a*30, 26, -30), C("#ff2a34"), 4200, 5); lamp((a*30, 26, 12), C("#a03aff"), 2600, 5)
    lamp((0, 34, -60), C("#ff3a30"), 6500, 8); lamp((0, 30, 10), C("#c8a0e0"), 3400, 8)
    tube([(0, 64, -30), (0, 44, -30)], .3, iron); q = np.linspace(0, 2*math.pi, 40); tube([(math.sin(a)*8, 40, -30+math.cos(a)*8) for a in q], .6, iron)
    for a in q[::4]: tube([(0, 45, -30), (math.sin(a)*8, 40, -30+math.cos(a)*8)], .15, iron); lathe([(.05, 0), (.5, .7), (.05, 2.2)], (math.sin(a)*8, 41, -30+math.cos(a)*8), flame, 8)
    lamp((0, 38, -30), C("#ffa050"), 5200, 3)
    def H(x, z):
        far = np.maximum(np.abs(x), np.abs(z)); s1 = -.42-.14*(far > 6.0)-.14*(far > 7.4); return np.where(far > 8.8, -9, s1-.02*ss(.05, 0, np.abs(far-5.4)))
    def look(x, z, y, s):
        far = np.maximum(np.abs(x), np.abs(z)); near_ = np.minimum(np.abs(x), np.abs(z)); n = ridged(x*.35+fbm(x*.6, z*.6), z*.35, n=6); c = mix(C("#120e18"), C("#3a3046"), n**2*1.3); band = (far > 5.0) & (far < 5.75); u = (near_*1.25) % 1; dia = np.abs(u-.5)+np.abs(far-5.38)*1.5; c = np.where(band[..., None], np.where((dia < .36)[..., None], C("#d09a3a"), C("#4a0c12")), c); c = np.where((np.abs(far-5.0) < .05)[..., None] | (np.abs(far-5.75) < .05)[..., None], C("#d09a3a"), c); return c, none(x)
    return table(H, look, material("dais", rough=.25, coat=.3, bump=(8, .1, .02)))

# ---------- Zlegend2700's: a base on the moon ----------
def moon():
    P = np.array([.42, .36, -.83]); P /= np.linalg.norm(P); AX = np.array([-.35, .86, .2]); AX /= np.linalg.norm(AX); PR = .30; S_ = np.array([-.75, .42, .35]); S_ /= np.linalg.norm(S_)
    def f(dx, dy, dz):
        dot = lambda v: dx*v[0]+dy*v[1]+dz*v[2]; n = fbm(dx*2+4, dy*2, dz*2, n=6); w = fbm(dx*3+3*n, dy*3, dz*3+n, n=6); c = mix(C("#05030f"), C("#4a1c8c"), np.clip(w*2.4-1.0, 0, 1)*.8); c = mix(c, C("#d94bf0"), np.clip(w*n*4.6-1.3, 0, 1)*.55); c = c+(stars(dx, dy, dz, 330, .006)*2.6)[..., None]
        b = dot(P); hit = b*b-(1-PR*PR); on = (hit > 0) & (b > 0); t = b-np.sqrt(np.clip(hit, 0, None)); N = [(d*t-P[i])/PR for i, d in enumerate((dx, dy, dz))]; nd = lambda v: sum(N[i]*v[i] for i in range(3)); lat = nd(AX); q = fbm(N[0]*2.5+2, lat*7, N[2]*2.5, n=6); band = .5+.5*np.sin(lat*17+5*q); g = mix(C("#1a5f8a"), C("#3ee7f5"), band); g = mix(g, C("#f4f0ff"), ss(.62, .85, q)*.7); g = mix(g, C("#6a3ae0"), ss(.3, .0, band)*.6); lam = ss(-.12, .8, nd(S_)); g = g*(.03+1.1*lam)[..., None]
        off = np.clip(np.arccos(np.clip(b, -1, 1))-math.asin(PR), 0, 9); c = c+(np.exp(-off/.03)*.5*ss(-.5, .6, dot(S_)-b*float(P @ S_)))[..., None]*C("#58e8ff"); c = mix(c, g, ss(-.002, .008, hit)*(b > 0))
        den = dot(AX); tr = float(P @ AX)/np.where(np.abs(den) < 1e-5, 1e-5, den); p = [d*tr-P[i] for i, d in enumerate((dx, dy, dz))]; rad = np.sqrt(sum(v*v for v in p))/PR; seen = (tr > 0) & (rad > 1.35) & (rad < 2.15) & ~(on & (tr > t)); k = vn(rad*40, 2.5)*.55+vn(rad*140, 7.5)*.45; al = np.clip(k*1.8-.3, 0, 1)*ss(1.35, 1.4, rad)*ss(2.15, 2.08, rad)*(1-.8*ss(.02, 0, np.abs(rad-1.78))); sh = sum(p[i]*S_[i] for i in range(3)); dark = (np.sqrt(np.clip((rad*PR)**2-sh**2, 0, None)) < PR)*(sh < 0); return mix(c, mix(C("#a878f0"), C("#ffe2ff"), k)*(1-.85*dark)[..., None], al*seen*.9)
    sky(f, 1.0, h=2560); sun(S_, C("#fff4e6"), 3.4, 1); sun((.42, .4, -.8), C("#58c8ff"), .5, 12); BASE = -1.4
    def craters(x, z, f_, seed, depth):
        d1, _, cid, cx, cz = cells(x*f_, z*f_, .85, seed); r = .14+.32*cid; q = d1/r; on = h3(np.floor(cx*7).astype(np.int64), np.floor(cz*7).astype(np.int64), 3) > .35; return on*np.where(q < 1, (q*q-1)*.8+.28*q**8, .28*np.exp(-(q-1)*4.5))*r*depth/f_
    na, nr = int(3200*Q), int(520*Q); az = np.linspace(0, 2*math.pi, na, endpoint=False); r = 40*(460/40)**np.linspace(0, 1, nr); R, AZ = np.meshgrid(r, az, indexing="ij"); x, z = np.sin(AZ)*R, -np.cos(AZ)*R
    y = BASE+ss(60, 260, R)*(eroded(x*.011+4, z*.011)*46-6)*(.35+.9*fbm(np.sin(AZ)*2+3, np.cos(AZ)*2+1, n=3))+craters(x, z, .02, 5, .5)+craters(x, z, .06, 6, .5)+(fbm(x*.12, z*.12)-.5)*1.6; o = grid_mesh("range", x, y, z, wrap=True); paint(o, "col", mix(C("#5a5668"), C("#a29eb0"), fbm(x*.1, z*.1))); put(o, material("range", rough=.95, bump=(.4, .5, .8)))
    white, dark_, mag, cy = tex("hull", "#b8b4c8", "#e6e2f2", scale=.2, rough=.35, metal=.1, bump=.05), plain("hull_d", "#2a2440", .4, .5), light_mat("mag", "#d94bf0", 9), light_mat("cyan", "#3ee7f5", 8); glow_ = light_mat("inside", "#ffcf8a", 4)
    def g_(x, z): return BASE+float(ss(60, 260, math.hypot(x, z)))*4
    def dome(x, z, r_, m=white):
        lathe([(r_*math.cos(t), r_*.72*math.sin(t)) for t in np.linspace(0, math.pi/2-.02, 16)], (x, BASE-.3, z), m, 48); lathe([(r_*1.06, 0), (r_*1.06, r_*.14), (r_*.99, r_*.17)], (x, BASE-.3, z), dark_, 48); lathe([(r_*1.01, r_*.24), (r_*.985, r_*.30)], (x, BASE-.3, z), glow_, 48); lathe([(r_*1.075, r_*.05), (r_*1.075, r_*.08)], (x, BASE-.3, z), mag, 48)
    dome(-34, -58, 17); dome(-60, -46, 10); dome(-8, -84, 9); box((-48, BASE+2, -53), (18, 5, 5), white, turn=.35, bevel=1.2); box((-21, BASE+2, -71), (20, 4.6, 4.6), white, turn=-.75, bevel=1.2)
    tube([(-60, BASE+6, -46), (-60, BASE+26, -46)], .4, dark_); ball((-60, BASE+26.6, -46), .9, mag); d = lathe([(.01, 0), (3, .4), (5.6, 1.8), (6.4, 3.2)], (0, 0, 0), white, 30); d.location = W((-14, BASE+13, -78)); d.rotation_euler = (.9, 0, .5); tube([(-8, BASE+6, -84), (-14, BASE+13, -78)], .5, dark_)
    # His saucer, landed, its ramp down and its lights on.
    sx, sz, sy_ = 33, -46, BASE+7; lathe([(.01, -2.4), (5, -2.2), (10, -.7), (14, .7), (14.3, 1.1), (13.4, 1.6), (7, 3.6), (5.6, 4)], (sx, sy_, sz), white, 64); lathe([(5.6, 4), (5.2, 6.2), (3.6, 8), (.01, 8.8)], (sx, sy_, sz), light_mat("canopy", "#c45af0", 1.6), 40)
    for i in range(18): a = i/18*2*math.pi; ball((sx+math.sin(a)*13.9, sy_+1.0, sz+math.cos(a)*13.9), .55, mag if i % 2 else cy)
    for i in range(3): a = i*2.09+.5; tube([(sx+math.sin(a)*7, sy_-1, sz+math.cos(a)*7), (sx+math.sin(a)*10, BASE, sz+math.cos(a)*10)], .5, dark_); lathe([(1.8, 0), (1.6, .5), (.3, .8)], (sx+math.sin(a)*10, BASE, sz+math.cos(a)*10), dark_)
    lamp((sx, BASE+2.5, sz), C("#d94bf0"), 5200, 2); lamp((-34, BASE+3, -36), C("#d94bf0"), 1800, 2); lamp((-20, BASE+6, -50), C("#ffcf8a"), 1500, 2)
    for i in range(26): a = rnd.uniform(0, 6.28); d_ = rnd.uniform(44, 130); put(rock("boulder", (math.sin(a)*d_, BASE, -math.cos(a)*d_), rnd.uniform(.8, 4.2), i*1.9, (1.2, .8, 1), .5, 1.4, 90), tex("boulder", "#5a5668", "#9a96a8", scale=.5, rough=.95))
    pads = [(-11.5, -11.5), (11.5, -11.5), (-11.5, 11), (11.5, 11)]
    def H(x, z):
        far = np.maximum(np.abs(x), np.abs(z)); oct_ = np.maximum(far, (np.abs(x)+np.abs(z))*.707*1.08); soil = BASE+.2*fbm(x*.5, z*.5)+craters(x, z, .16, 21, .7)*ss(8.6, 11, oct_)+craters(x, z, .055, 22, .55)*ss(9, 16, oct_)+.25*ss(9, 14, oct_)*fbm(x*1.4, z*1.4); pad = -.44-.12*(oct_ > 6.6)-.03*ss(.06, .02, np.abs(oct_-5.6)); y = np.where(oct_ < 8.0, pad, np.where(oct_ < 8.7, -.56-(oct_-8.0)*1.1, soil)); return y
    def look(x, z, y, s):
        far = np.maximum(np.abs(x), np.abs(z)); oct_ = np.maximum(far, (np.abs(x)+np.abs(z))*.707*1.08); c = mix(C("#4a4658"), C("#a09cae"), fbm(x*.9, z*.9)*.7+fbm(x*6, z*6)*.3); m = mix(C("#2c2840"), C("#4c4666"), fbm(x*2, z*2)); pan = np.minimum(np.abs((x/2.2) % 1-.5), np.abs((z/2.2) % 1-.5)); m = m*(1-.6*ss(.485, .5, .5-pan+.0)*0)[..., None]*(1-.55*(np.maximum(np.abs((x/2.2) % 1-.5), np.abs((z/2.2) % 1-.5)) > .485))[..., None]
        c = np.where((oct_ < 8.7)[..., None], m, c); st_ = (oct_ > 7.0) & (oct_ < 7.8) & (((x+z)*.8) % 1 < .5); c = np.where(st_[..., None], C("#c9a24a")*.75, c); ring = ss(.09, .04, np.abs(oct_-5.6)); tr = 0*x
        for a in (-.5, 1.1): tr = np.maximum(tr, ss(.32, .2, np.abs((x-14*np.sin(z*.06+a*3)-a*9) % 200))*(oct_ > 9))
        c = c*(1-.35*tr)[..., None]; return c, ring[..., None]*C("#d94bf0")*2.6+((ss(.16, .05, np.abs(oct_-8.25)))*((np.arctan2(x, z)*9) % 1 < .3))[..., None]*C("#3ee7f5")*3
    FAR_ONLY.extend(o for o in bpy.data.objects if o.type in ("MESH", "CURVE")); lows = ground(H, look, material("regolith", rough=.9, emit=True, bump=(9, .35, .04)), -4); board(); return lows
WORLDS.update(alley=alley, cave=cave, hoard=hoard, throne=throne, moon=moon)
