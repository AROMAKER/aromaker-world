"""Build rigged, game-ready GLB characters from MakeHuman CC0 assets.

The body is shaped with MakeHuman targets, dressed with fitted .mhclo garments,
and bound to a Mixamo-style skeleton whose rest pose matches the three.js Xbot
rig (identity local rotations, T-pose), so Xbot's animation clips play on it
directly. Units: centimetres under an Armature node scaled 0.01 (like Xbot).
"""
import json, os, re, struct, sys, io
import numpy as np
from PIL import Image

D = '/tmp/mh/data'
XBOT = '/tmp/m3d/Xbot.glb'


# ---------------------------------------------------------------- parsing
def read_obj(path):
    v, vt, faces = [], [], []
    grp = None
    with open(path) as f:
        for ln in f:
            if ln.startswith('v '):
                v.append([float(x) for x in ln.split()[1:4]])
            elif ln.startswith('vt '):
                vt.append([float(x) for x in ln.split()[1:3]])
            elif ln.startswith('g '):
                grp = ln.split(None, 1)[1].strip()
            elif ln.startswith('f '):
                vi, ti = [], []
                for tok in ln.split()[1:]:
                    p = tok.split('/')
                    vi.append(int(p[0]) - 1)
                    ti.append(int(p[1]) - 1 if len(p) > 1 and p[1] else -1)
                faces.append((vi, ti, grp))
    return np.array(v, np.float64), np.array(vt, np.float64), faces


def read_target(path):
    idx, d = [], []
    with open(path) as f:
        for ln in f:
            if not ln.strip() or ln[0] == '#':
                continue
            p = ln.split()
            idx.append(int(p[0])); d.append([float(x) for x in p[1:4]])
    return np.array(idx, int), np.array(d, np.float64)


def read_mhclo(path):
    hdr, refs, dele = {}, [], set()
    mode = 'hdr'
    with open(path) as f:
        for ln in f:
            s = ln.strip()
            if not s or s[0] == '#':
                continue
            if s.startswith('verts'):
                mode = 'verts'; continue
            if s.startswith('delete_verts'):
                mode = 'del'; continue
            if mode == 'hdr':
                k, _, val = s.partition(' ')
                hdr.setdefault(k, []).append(val)
            elif mode == 'verts':
                p = s.split()
                if not re.match(r'^-?\d', p[0]):
                    k, _, val = s.partition(' ')
                    hdr.setdefault(k, []).append(val)
                    continue
                if len(p) == 1:
                    refs.append(([int(p[0])] * 3, [1.0, 0, 0], [0, 0, 0]))
                elif len(p) >= 9:
                    refs.append(([int(x) for x in p[0:3]], [float(x) for x in p[3:6]], [float(x) for x in p[6:9]]))
                else:
                    mode = 'other'
            elif mode == 'del':
                toks = s.split()
                i = 0
                while i < len(toks):
                    if i + 2 < len(toks) and toks[i + 1] == '-':
                        dele.update(range(int(toks[i]), int(toks[i + 2]) + 1)); i += 3
                    else:
                        dele.add(int(toks[i])); i += 1
    return hdr, refs, dele


def read_mhmat(path):
    m = {}
    with open(path) as f:
        for ln in f:
            s = ln.strip()
            if not s or s[0] == '#':
                continue
            k, _, val = s.partition(' ')
            m[k] = val
    return m


# ---------------------------------------------------------------- base human
BASE = None


def base():
    global BASE
    if BASE is None:
        v, vt, faces = read_obj(f'{D}/3dobjs/base.obj')
        skel = json.load(open(f'{D}/rigs/default.mhskel'))
        wts = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
        BASE = dict(v=v, vt=vt, faces=faces, skel=skel, wts=wts)
    return BASE


def shaped(targets):
    B = base()
    v = B['v'].copy()
    for path, w in targets.items():
        if not w:
            continue
        idx, d = read_target(f'{D}/targets/{path}')
        v[idx] += w * d
    return v


# MakeHuman bone -> list of (mixamo bone, share)
def mh2mx(b):
    side = 'Left' if b.endswith('.L') else 'Right' if b.endswith('.R') else ''
    n = b[:-2] if side else b
    M = lambda x: 'mixamorig:' + x
    if n in ('root', 'spine05', 'pelvis'):
        return [(M('Hips'), 1)]
    if n in ('spine04', 'spine03'):
        return [(M('Spine'), 1)]
    if n == 'spine02':
        return [(M('Spine1'), 1)]
    if n in ('spine01', 'breast'):
        return [(M('Spine2'), 1)]
    if n.startswith('neck'):
        return [(M('Neck'), 1)]
    if n == 'clavicle':
        return [(M(side + 'Shoulder'), 1)]
    if n == 'shoulder01':
        return [(M(side + 'Shoulder'), .45), (M(side + 'Arm'), .55)]
    if n.startswith('upperarm'):
        return [(M(side + 'Arm'), 1)]
    if n.startswith('lowerarm'):
        return [(M(side + 'ForeArm'), 1)]
    if n in ('wrist',) or n.startswith('metacarpal'):
        return [(M(side + 'Hand'), 1)]
    m = re.match(r'finger(\d)-(\d)', n)
    if m:
        f = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'][int(m.group(1)) - 1]
        return [(M(side + 'Hand' + f + m.group(2)), 1)]
    if n.startswith('upperleg'):
        return [(M(side + 'UpLeg'), 1)]
    if n.startswith('lowerleg'):
        return [(M(side + 'Leg'), 1)]
    if n == 'foot':
        return [(M(side + 'Foot'), 1)]
    if n.startswith('toe'):
        return [(M(side + 'ToeBase'), 1)]
    return [(M('Head'), 1)]  # head, jaw, eyes, face, tongue


# mixamo joint -> MakeHuman joint name (head/tail)
def mx_joint(name):
    n = name.split(':')[1]
    side = 'L' if n.startswith('Left') else 'R' if n.startswith('Right') else ''
    r = n[4:] if side == 'L' else n[5:] if side == 'R' else n
    s = '.' + side if side else ''
    T = {'Hips': 'root____head', 'Spine': 'spine04____head', 'Spine1': 'spine02____head', 'Spine2': 'spine01____head',
         'Neck': 'neck01____head', 'Head': 'head____head', 'HeadTop_End': 'head____tail',
         'Shoulder': f'clavicle{s}____head', 'Arm': f'upperarm01{s}____head', 'ForeArm': f'lowerarm01{s}____head',
         'Hand': f'wrist{s}____head', 'UpLeg': f'upperleg01{s}____head', 'Leg': f'lowerleg01{s}____head',
         'Foot': f'foot{s}____head', 'ToeBase': f'foot{s}____tail', 'Toe_End': f'toe3-3{s}____tail', 'Eye': f'eye{s}____head'}
    if r in T:
        return T[r]
    m = re.match(r'Hand(Thumb|Index|Middle|Ring|Pinky)(\d)', r)
    f = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].index(m.group(1)) + 1
    k = int(m.group(2))
    return f'finger{f}-{k}{s}____head' if k < 4 else f'finger{f}-3{s}____tail'


# ---------------------------------------------------------------- xbot rig
XR = None


def xrig():
    global XR
    if XR is None:
        import pygltflib
        g = pygltflib.GLTF2().load(XBOT)
        joints = [g.nodes[j].name for j in g.skins[0].joints]
        par, tr = {}, {}
        for n in g.nodes:
            for c in (n.children or []):
                par[g.nodes[c].name] = n.name
            tr[n.name] = np.array(n.translation or [0, 0, 0], float)
        XR = dict(joints=joints, par={j: par.get(j) for j in joints}, tr=tr)
    return XR


MAIN = {'Hips': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head', 'Head': 'HeadTop_End',
        'Shoulder': 'Arm', 'Arm': 'ForeArm', 'ForeArm': 'Hand', 'Hand': 'HandMiddle1', 'UpLeg': 'Leg', 'Leg': 'Foot',
        'Foot': 'ToeBase', 'ToeBase': 'Toe_End'}


def main_child(name):
    n = name.split(':')[1]
    side = 'Left' if n.startswith('Left') else 'Right' if n.startswith('Right') else ''
    r = n[len(side):]
    if r in MAIN:
        return 'mixamorig:' + side + MAIN[r]
    m = re.match(r'Hand(Thumb|Index|Middle|Ring|Pinky)(\d)', r)
    if m and int(m.group(2)) < 4:
        return f'mixamorig:{side}Hand{m.group(1)}{int(m.group(2)) + 1}'
    return None


def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    c = np.cross(a, b); d = float(np.dot(a, b))
    if d < -0.999999:
        ax = np.cross(a, [1, 0, 0])
        if np.linalg.norm(ax) < 1e-6:
            ax = np.cross(a, [0, 1, 0])
        ax /= np.linalg.norm(ax)
        return axis_angle(ax, np.pi)
    s = np.sqrt((1 + d) * 2)
    q = np.array([c[0] / s, c[1] / s, c[2] / s, s / 2])
    return q / np.linalg.norm(q)


def axis_angle(ax, ang):
    ax = np.asarray(ax, float); ax = ax / np.linalg.norm(ax)
    return np.array([*(ax * np.sin(ang / 2)), np.cos(ang / 2)])


def qmat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


# ---------------------------------------------------------------- mesh pieces
class Piece:
    def __init__(self, name, pos, nrm, uv, idx, W, mat):
        self.name, self.pos, self.nrm, self.uv, self.idx, self.W, self.mat = name, pos, nrm, uv, idx, W, mat


def tri(face_v, face_t):
    out = []
    for i in range(1, len(face_v) - 1):
        out.append(((face_v[0], face_t[0]), (face_v[i], face_t[i]), (face_v[i + 1], face_t[i + 1])))
    return out


def smooth_normals(P, faces_vi):
    n = np.zeros_like(P)
    for fv in faces_vi:
        for i in range(1, len(fv) - 1):
            a, b, c = P[fv[0]], P[fv[i]], P[fv[i + 1]]
            fn = np.cross(b - a, c - a)
            n[fv[0]] += fn; n[fv[i]] += fn; n[fv[i + 1]] += fn
    l = np.linalg.norm(n, axis=1, keepdims=True); l[l == 0] = 1
    return n / l


def build_piece(name, P, VT, faces, Wv, mat, flipv=True):
    """faces: list of (vi list, ti list). Splits by (v,vt). P: positions per v, Wv: (N,nb) weights per v."""
    key = {}
    order = []
    idx = []
    for fv, ft in faces:
        for t in tri(fv, ft):
            for (a, b) in t:
                k = (a, b)
                if k not in key:
                    key[k] = len(order); order.append(k)
                idx.append(key[k])
    o = np.array(order)
    nrm = smooth_normals(P, [fv for fv, _ in faces])
    uv = VT[o[:, 1]].copy()
    if flipv:
        uv[:, 1] = 1 - uv[:, 1]
    return Piece(name, P[o[:, 0]], nrm[o[:, 0]], uv, np.array(idx, np.uint32), Wv[o[:, 0]], mat)


# ---------------------------------------------------------------- character
def build(spec, out):
    B = base()
    R = xrig()
    V = shaped(spec['targets'])  # decimetres, MakeHuman space
    skel = B['skel']
    J = {k: V[v].mean(0) for k, v in skel['joints'].items()}

    bones = R['joints']
    bi = {b: i for i, b in enumerate(bones)}
    # vertex weights on the mixamo rig
    Wb = np.zeros((len(V), len(bones)))
    for b, lst in B['wts'].items():
        for mx, share in mh2mx(b):
            for vi, w in lst:
                Wb[vi, bi[mx]] += w * share

    # garments, hair, eyes ...
    pieces = []
    deleted = set()
    for item in spec['wear']:
        path = item['mhclo']
        hdr, refs, dele = read_mhclo(f'{D}/{path}')
        deleted |= dele
        d0 = os.path.dirname(f'{D}/{path}')
        ov, ovt, ofaces = read_obj(os.path.join(d0, hdr['obj_file'][0].strip()))
        sc = []
        for ax, k in ((0, 'x_scale'), (1, 'y_scale'), (2, 'z_scale')):
            a, b, s = hdr[k][0].split()
            sc.append(abs(V[int(a), ax] - V[int(b), ax]) / float(s))
        sc = np.array(sc)
        ri = np.array([r[0] for r in refs]); rw = np.array([r[1] for r in refs]); ro = np.array([r[2] for r in refs])
        P = (V[ri] * rw[:, :, None]).sum(1) + ro * sc
        P += item.get('inflate', 0) * 0  # (reserved)
        Wc = (Wb[ri] * np.clip(rw, 0, None)[:, :, None]).sum(1)
        if 'offset' in item:
            nn = smooth_normals(P, [f[0] for f in ofaces])
            P = P + nn * item['offset']
        fl = [(f[0], f[1]) for f in ofaces if item.get('keep', lambda g: True)(f[2])]
        pieces.append(build_piece(item['name'], P, ovt, fl, Wc, item['mat']))
    # body
    bf = [(fv, ft) for fv, ft, g in B['faces'] if g == 'body' and not (set(fv) & deleted)]
    pieces.insert(0, build_piece('body', V, B['vt'], bf, Wb, spec['skin']))
    for hp in spec.get('helpers', []):  # extra garments shaped from MakeHuman helper surfaces (gown, coat)
        pieces.append(hp(V, B, Wb))

    # MH dm -> armature cm; ground at the lowest point of what is worn
    k = 10.0
    allp = np.concatenate([p.pos for p in pieces])
    ground = allp[:, 1].min()
    off = np.array([0, -ground, 0])

    def tocm(p):
        return (p + off) * k
    for p in pieces:
        p.pos = tocm(p.pos)
    Jcm = {b: tocm(J[mx_joint(b)]) for b in bones}

    # align our A-pose bones to Xbot's T-pose directions
    Ral = {}
    for b in bones:  # parents come before children in this list
        c = main_child(b)
        if c:
            dx = R['tr'][c]; dm = Jcm[c] - Jcm[b]
            Ral[b] = rot_between(dx, dm)
        else:
            Ral[b] = Ral[R['par'][b]]
    # T-pose joint positions and local offsets
    JT, loc = {}, {}
    for b in bones:
        p = R['par'][b]
        if p not in bi:
            JT[b] = Jcm[b].copy(); loc[b] = Jcm[b].copy()
        else:
            o = qmat(Ral[p]).T @ (Jcm[b] - Jcm[p])
            loc[b] = o; JT[b] = JT[p] + o
    # inverse bind matrices: bind world = [R_align | J]
    ibm = []
    for b in bones:
        M = np.eye(4); M[:3, :3] = qmat(Ral[b]); M[:3, 3] = Jcm[b]
        ibm.append(np.linalg.inv(M))

    # limit to 4 influences
    for p in pieces:
        W = p.W
        top = np.argsort(-W, axis=1)[:, :4]
        tw = np.take_along_axis(W, top, 1)
        s = tw.sum(1, keepdims=True); s[s == 0] = 1
        tw = tw / s
        empty = W.sum(1) == 0
        top[empty] = bi['mixamorig:Hips']; tw[empty] = [1, 0, 0, 0]
        p.J4 = top.astype(np.uint16); p.W4 = tw.astype(np.float32)

    info = dict(height_cm=float(allp[:, 1].max() - ground) * k, hips_cm=float(JT['mixamorig:Hips'][1]))
    write_glb(out, pieces, bones, R['par'], loc, ibm, spec, info)
    return info


# ---------------------------------------------------------------- textures
def tex_bytes(src, size, alpha=False, fn=None, q=88):
    im = Image.open(src) if isinstance(src, str) else src
    im = im.convert('RGBA' if alpha else 'RGB')
    if fn:
        im = fn(im)
    if size and im.size[0] != size:
        im = im.resize((size, size), Image.LANCZOS)
    b = io.BytesIO()
    if alpha:
        im.save(b, 'PNG')
        return b.getvalue(), 'image/png'
    im.save(b, 'JPEG', quality=q)
    return b.getvalue(), 'image/jpeg'


# ---------------------------------------------------------------- GLB writer
def write_glb(out, pieces, bones, par, loc, ibm, spec, info):
    buf = bytearray()
    views, accs = [], []

    def add(arr, target=None, comp=5126, typ='VEC3', minmax=False):
        nonlocal buf
        while len(buf) % 4:
            buf.append(0)
        data = arr.tobytes()
        v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data)}
        if target:
            v['target'] = target
        views.append(v); buf += data
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': int(arr.shape[0]), 'type': typ}
        if minmax:
            a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a)
        return len(accs) - 1

    def add_img(data, mime):
        nonlocal buf
        while len(buf) % 4:
            buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data)}); buf += data
        images.append({'bufferView': len(views) - 1, 'mimeType': mime})
        return len(images) - 1

    images, textures, materials = [], [], []
    matidx = {}

    def material(m):
        key = m['name']
        if key in matidx:
            return matidx[key]
        mat = {'name': key, 'pbrMetallicRoughness': {'metallicFactor': m.get('metal', 0.0), 'roughnessFactor': m.get('rough', .7)}}
        if 'color' in m:
            mat['pbrMetallicRoughness']['baseColorFactor'] = m['color']
        if 'tex' in m:
            d, mime = tex_bytes(m['tex'], m.get('size', 1024), m.get('alpha', False), m.get('fn'))
            ii = add_img(d, mime); textures.append({'source': ii, 'sampler': 0})
            mat['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(textures) - 1}
        if 'normal' in m:
            d, mime = tex_bytes(m['normal'], m.get('nsize', 512), False)
            ii = add_img(d, mime); textures.append({'source': ii, 'sampler': 0})
            mat['normalTexture'] = {'index': len(textures) - 1, 'scale': m.get('nscale', 1.0)}
        if m.get('alpha'):
            mat['alphaMode'] = m.get('mode', 'MASK')
            if mat['alphaMode'] == 'MASK':
                mat['alphaCutoff'] = m.get('cut', .5)
        if m.get('double'):
            mat['doubleSided'] = True
        if 'ext' in m:
            mat['extensions'] = m['ext']
        materials.append(mat)
        matidx[key] = len(materials) - 1
        return matidx[key]

    prims = []
    for p in pieces:
        a = {'POSITION': add(p.pos.astype(np.float32), 34962, minmax=True),
             'NORMAL': add(p.nrm.astype(np.float32), 34962),
             'TEXCOORD_0': add(p.uv.astype(np.float32), 34962, typ='VEC2'),
             'JOINTS_0': add(p.J4, 34962, comp=5123, typ='VEC4'),
             'WEIGHTS_0': add(p.W4, 34962, typ='VEC4')}
        ia = add(p.idx, 34963, comp=5125, typ='SCALAR')
        prims.append({'attributes': a, 'indices': ia, 'material': material(p.mat)})

    # nodes: 0 Armature, 1 mesh, 2.. bones
    nodes = [{'name': 'Armature', 'scale': [.01, .01, .01], 'children': [1, 2]},
             {'name': spec['name'], 'mesh': 0, 'skin': 0}]
    bnode = {b: 2 + i for i, b in enumerate(bones)}
    for b in bones:
        nodes.append({'name': b, 'translation': [float(x) for x in loc[b]]})
    for b in bones:
        p = par[b]
        if p in bnode:
            nodes[bnode[p]].setdefault('children', []).append(bnode[b])
    ib = add(np.array([m.T.flatten() for m in ibm], np.float32), comp=5126, typ='MAT4')
    gl = {'asset': {'version': '2.0', 'generator': 'aromaker-mhbuild', 'copyright': 'Body and garment base assets: MakeHuman (CC0)'},
          'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
          'meshes': [{'name': spec['name'], 'primitives': prims}],
          'skins': [{'joints': [bnode[b] for b in bones], 'inverseBindMatrices': ib, 'skeleton': 2}],
          'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': 0}],
          'materials': materials, 'textures': textures, 'images': images,
          'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
          'extras': info}
    if not textures:
        for k in ('textures', 'images', 'samplers'):
            del gl[k]
    used = sorted({k for m in materials for k in m.get('extensions', {})})
    if used:
        gl['extensionsUsed'] = used
    while len(buf) % 4:
        buf.append(0)
    gl['buffers'][0]['byteLength'] = len(buf)
    js = json.dumps(gl, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(bytes(buf))
