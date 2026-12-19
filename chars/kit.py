"""Build a character KIT: one body plus every wearable piece as its own skinned mesh.

At runtime an outfit = a set of piece names + colours; body triangles hidden by the
worn pieces are dropped through the per-vertex _COVER bitmask.
"""
import sys
sys.path.insert(0, '/home/claude/ldn/chars')
from mhbuild import *
from scipy.spatial import cKDTree

M = lambda x: 'mixamorig:' + x
TORSO = {M('Hips'), M('Spine'), M('Spine1'), M('Spine2'), M('LeftShoulder'), M('RightShoulder')}
ARMU = {M('LeftArm'), M('RightArm')}
ARMF = {M('LeftForeArm'), M('RightForeArm')}
LEGU = {M('LeftUpLeg'), M('RightUpLeg')}
LEGL = {M('LeftLeg'), M('RightLeg')}


def dom_bone(Wb, bones):
    return np.array(bones)[np.argmax(Wb, 1)]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Kit:
    def __init__(self, name, targets):
        self.name = name
        B = base(); R = xrig()
        self.B, self.R = B, R
        self.V = shaped(targets)
        self.bones = R['joints']; self.bi = {b: i for i, b in enumerate(self.bones)}
        Wb = np.zeros((len(self.V), len(self.bones)))
        for b, lst in B['wts'].items():
            for mx, share in mh2mx(b):
                for vi, w in lst:
                    Wb[vi, self.bi[mx]] += w * share
        self.Wb = Wb
        self.dom = dom_bone(Wb, self.bones)
        self.body_idx = sorted({v for fv, ft, g in B['faces'] if g == 'body' for v in fv})
        self.cover = np.zeros(len(self.V), np.int64)  # bitmask per base vertex
        self.bits = {}
        self.pieces = []
        self.groups = {}
        for fv, ft, g in B['faces']:
            self.groups.setdefault(g, []).append((fv, ft))
        # nearest tights vertex for every body vertex (cover tests for helper garments)
        ti = sorted({v for fv, ft in self.groups['helper-tights'] for v in fv})
        self.tights_idx = np.array(ti)
        tree = cKDTree(self.V[ti])
        _, nn = tree.query(self.V[self.body_idx])
        self.body_near_tight = dict(zip(self.body_idx, self.tights_idx[nn]))
        self.body_arr = np.array(self.body_idx)
        # the dressed body: nipples and navel relaxed away so cloth does not trace them
        Vd = self.V.copy()
        bfaces = [fv for fv, ft in self.groups['body']]
        nb = {}
        for fv in bfaces:
            n = len(fv)
            for k in range(n):
                nb.setdefault(fv[k], set()).update((fv[(k + 1) % n], fv[k - 1]))
        P0 = self.V
        dm = self.dom
        mask = [v for v in self.body_idx if dm[v] in (M('Spine'), M('Spine1'), M('Spine2')) and P0[v, 2] > .5 and abs(P0[v, 0]) < 2.2]
        ids = np.array(mask); nbl = [np.array(sorted(nb[v])) for v in ids]
        from scipy.sparse import csr_matrix
        rows = np.concatenate([[i] * len(n) for i, n in enumerate(nbl)]); cols = np.concatenate(nbl)
        A = csr_matrix((np.concatenate([np.full(len(n), 1 / len(n)) for n in nbl]), (rows, cols)), shape=(len(ids), len(Vd)))
        # breasts get a rounded, supported shape (a garment never traces the conical base mesh)
        allP = self.V[self.body_arr]; tr = cKDTree(allP)
        rad = .8
        for i, v in enumerate(ids):
            lst = tr.query_ball_point(self.V[v], rad)
            q = allP[lst]; w = np.exp(-((q - self.V[v]) ** 2).sum(1) / (rad * rad * .45))
            Vd[v] = (q * w[:, None]).sum(0) / w.sum()
        # feather the edge of the region back to the real skin
        for _ in range(10):
            Vd[ids] = Vd[ids] + .3 * (A @ Vd - Vd[ids])
        self.Vd = Vd
        self.body_tree = cKDTree(Vd[self.body_arr])
        bn = smooth_normals(Vd, bfaces)
        self.body_nrm = bn[self.body_arr]

    def bit(self, name):
        if name not in self.bits:
            self.bits[name] = len(self.bits)
        return 1 << self.bits[name]

    # ---------------------------------------------- MakeHuman .mhclo garment
    def mhclo(self, name, path, mat, cover=True, uvdrop=None, offset=0.0, scale_w=None):
        V, Wb = self.V, self.Wb
        hdr, refs, dele = read_mhclo(f'{D}/{path}')
        d0 = os.path.dirname(f'{D}/{path}')
        ov, ovt, ofaces = read_obj(os.path.join(d0, hdr['obj_file'][0].strip()))
        sc = []
        for ax, k in ((0, 'x_scale'), (1, 'y_scale'), (2, 'z_scale')):
            a, b, s = hdr[k][0].split()
            sc.append(abs(V[int(a), ax] - V[int(b), ax]) / float(s))
        ri = np.array([r[0] for r in refs]); rw = np.array([r[1] for r in refs]); ro = np.array([r[2] for r in refs])
        P = (V[ri] * rw[:, :, None]).sum(1) + ro * np.array(sc)
        Wc = (Wb[ri] * np.clip(rw, 0, None)[:, :, None]).sum(1)
        fl = [(f[0], f[1]) for f in ofaces]
        if uvdrop:
            fl = [(fv, ft) for fv, ft in fl if not uvdrop(ovt[ft].mean(0))]
        if offset:
            P = P + smooth_normals(P, [f for f, _ in fl]) * offset
        if cover and dele:
            b = self.bit(name)
            for v in dele:
                self.cover[v] |= b
        self.pieces.append(build_piece(name, P, ovt, fl, Wc, mat))

    # ---------------------------------------------- garment cut from a helper surface
    def helper(self, name, group, keep, mat, offset=.08, flare=None, stretch=None, cover_fn=None, wfix=None, uvscale=1.0, minoff=None, smooth=0, hem=None, top=None, tuck=None, drape=0):
        """keep(P, dom, idx) -> bool per vertex: faces with all vertices kept are used."""
        V, Wb = (self.Vd if group == 'body' else self.V).copy(), self.Wb
        faces = self.groups[group]
        vs = np.array(sorted({v for fv, ft in faces for v in fv}))
        kv = np.zeros(len(V), bool)
        kv[vs] = keep(V[vs], self.dom[vs], vs)
        if hem is None and top is None:
            fl = [(fv, ft) for fv, ft in faces if kv[fv].all()]
        else:
            lo = -1e9 if hem is None else (hem(V) if callable(hem) else hem); hi = 1e9 if top is None else top
            inb = kv & (V[:, 1] > lo) & (V[:, 1] < hi)
            if callable(hem):
                lo = -1e9  # band test below uses a loose bound; the exact line is applied by clamping
            fl = [(fv, ft) for fv, ft in faces if kv[fv].all() and inb[fv].any() and (V[fv, 1] > lo - 1.2).all() and (V[fv, 1] < hi + 1.2).all()]
            kv = inb
        used = np.array(sorted({v for fv, ft in fl for v in fv}), int)
        if not len(used):
            print('EMPTY', name); return
        P = V.copy()
        if hem is not None or top is not None:
            lo = -1e9 if hem is None else (hem(V)[used] if callable(hem) else hem); hi = 1e9 if top is None else top
            P[used, 1] = np.clip(P[used, 1], lo, hi)
        if stretch:
            P[used] = stretch(P[used])
        nrm = smooth_normals(P, [f for f, _ in fl])
        off = offset(P[used]) if callable(offset) else offset
        if group == 'body':
            # cloth = the spatially softened body pushed out by the ease of the garment
            R, Rn = self.soft_body()
            P[used] = R[used] + Rn[used] * (off[:, None] if np.ndim(off) else off)
            if hem is not None or top is not None:
                lo_ = -1e9 if hem is None else (hem(self.Vd)[used] if callable(hem) else hem)
                P[used, 1] = np.clip(P[used, 1], lo_, 1e9 if top is None else top)
            smooth = min(smooth, 3)
        else:
            P[used] = P[used] + nrm[used] * (off[:, None] if np.ndim(off) else off)
        if smooth:
            # relax anatomy out of the cloth: Laplacian smoothing over the garment's own mesh
            nb = {}
            for fv, _ in fl:
                n = len(fv)
                for k in range(n):
                    nb.setdefault(fv[k], set()).update((fv[(k + 1) % n], fv[k - 1]))
            border = set()
            ecount = {}
            for fv, _ in fl:
                n = len(fv)
                for k in range(n):
                    e = tuple(sorted((fv[k], fv[(k + 1) % n])))
                    ecount[e] = ecount.get(e, 0) + 1
            for e, c in ecount.items():
                if c == 1:
                    border.update(e)
            ids = [v for v in used if v not in border]
            nbl = [np.array(sorted(nb[v])) for v in ids]
            for it in range(smooth):
                Q = P.copy()
                for v, nn in zip(ids, nbl):
                    Q[v] = P[v] + .5 * (P[nn].mean(0) - P[v])
                P = Q
        if flare:
            P[used] = flare(P[used])
        # never sink into the body: keep at least `minoff` outside the skin
        mo = minoff if minoff is not None else (np.min(off) if np.ndim(off) else off)
        if group == 'body':
            # offset from a softened body (no nipples, navel, ribs) and never inside the real one
            R, Rn = self.soft_body()
            h = ((P[used] - R[used]) * Rn[used]).sum(1)
            P[used] = P[used] + Rn[used] * np.maximum(0, mo - h)[:, None]
            bn = np.zeros_like(P); bn[self.body_arr] = self.body_nrm
            h2 = ((P[used] - self.Vd[used]) * bn[used]).sum(1)
            P[used] = P[used] + bn[used] * np.maximum(0, .04 - h2)[:, None]
            if drape:
                # cloth bridges hollows and rounds off peaks: free smoothing, then pushed back out of the skin
                from scipy.sparse import csr_matrix
                nb = {}
                ec = {}
                for fv, _ in fl:
                    n = len(fv)
                    for k in range(n):
                        nb.setdefault(fv[k], set()).update((fv[(k + 1) % n], fv[k - 1]))
                        e = tuple(sorted((fv[k], fv[(k + 1) % n]))); ec[e] = ec.get(e, 0) + 1
                border = {v for e, c in ec.items() if c == 1 for v in e}
                ids = np.array([v for v in used if v not in border])
                nbl = [np.array(sorted(nb[v])) for v in ids]
                rows = np.concatenate([[i] * len(n) for i, n in enumerate(nbl)]); cols = np.concatenate(nbl)
                A = csr_matrix((np.concatenate([np.full(len(n), 1 / len(n)) for n in nbl]), (rows, cols)), shape=(len(ids), len(P)))
                for _ in range(drape):
                    for _ in range(6):
                        P[ids] = P[ids] + .5 * (A @ P - P[ids])
                    d, nn = self.body_tree.query(P[used])
                    Bp = self.Vd[self.body_arr[nn]]; Bn = self.body_nrm[nn]
                    h = ((P[used] - Bp) * Bn).sum(1)
                    P[used] = P[used] + Bn * np.maximum(0, mo * .7 - h)[:, None]
        else:
            for _ in range(3):
                d, nn = self.body_tree.query(P[used], k=4)
                Bp = self.Vd[self.body_arr[nn]]; Bn = self.body_nrm[nn]
                h = ((P[used][:, None, :] - Bp) * Bn).sum(2)
                ok = (h > -.35) & (d < .6)
                need = np.where(ok, np.maximum(0, mo - h), 0)
                k0 = np.argmax(need, 1); push = need.max(1)
                P[used] = P[used] + Bn[np.arange(len(used)), k0] * push[:, None]
        if tuck is not None:  # tuck the top of the piece under the garment above it
            ty, tmax = tuck
            sel = used[P[used, 1] > ty]
            if len(sel):
                d, nn = self.body_tree.query(P[sel])
                Bp = self.Vd[self.body_arr[nn]]; Bn = self.body_nrm[nn]
                h = ((P[sel] - Bp) * Bn).sum(1)
                lim = tmax + (h - tmax) * smoothstep(ty + .9, ty, P[sel, 1]) * 0
                k = smoothstep(ty, ty + .5, P[sel, 1])
                over = np.maximum(0, h - tmax) * k
                P[sel] = P[sel] - Bn * over[:, None]
        W = Wb.copy()
        if wfix:
            W[used] = wfix(P[used], W[used])
        if group == 'body':
            pc = build_piece(name, P, self.B['vt'], fl, W, mat)
            b = self.bit(name)
            if cover_fn is not None:
                bi = np.array(self.body_idx)
                cv = cover_fn(self.V[bi], self.dom[bi], bi, kv)
                for v in bi[cv]:
                    self.cover[v] |= b
            self.pieces.append(pc)
            return
        # simple cylindrical UVs (fabric detail tiles), seams split by build_piece
        cx = 0.0
        ang = np.arctan2(P[:, 0] - cx, P[:, 2] - 0.3)
        uv = np.stack([(ang / (2 * np.pi) + .5) * 6 * uvscale, P[:, 1] * .5 * uvscale], 1)
        # rebuild faces with per-corner uv indices so the angular seam does not smear
        UV, ff = [], []
        for fv, _ in fl:
            us = uv[fv, 0]
            wrap = us.max() - us.min() > 3 * uvscale
            tt = []
            for v in fv:
                u = uv[v].copy()
                if wrap and u[0] < 3 * uvscale:
                    u[0] += 6 * uvscale
                UV.append(u); tt.append(len(UV) - 1)
            ff.append((fv, tt))
        UV = np.array(UV)
        # merge identical corner uvs so smooth shading survives
        key = {}
        newt = []
        UVm = []
        for fv, tt in ff:
            nt = []
            for v, t in zip(fv, tt):
                k = (v, round(UV[t, 0], 5), round(UV[t, 1], 5))
                if k not in key:
                    key[k] = len(UVm); UVm.append(UV[t])
                nt.append(key[k])
            newt.append((fv, nt))
        pc = build_piece(name, P, np.array(UVm), newt, W, mat, flipv=False)
        # cover bits on the body
        b = self.bit(name)
        if cover_fn is not None:
            bi = np.array(self.body_idx)
            cv = cover_fn(self.V[bi], self.dom[bi], bi, kv)
            for v in bi[cv]:
                self.cover[v] |= b
        self.pieces.append(pc)

    def buttons(self, name, pts, mat, off, r=.085, t=.035, cover=False):
        """small discs sitting on the front of a garment; pts = [(x, y)] in MakeHuman units."""
        R, Rn = self.soft_body()
        ba = self.body_arr; Pb = R[ba]
        pos, nrm, idx, W = [], [], [], []
        seg = 14
        for x0, y0 in pts:
            m = (np.abs(Pb[:, 1] - y0) < .18) & (np.abs(Pb[:, 0] - x0) < .18)
            if not m.any():
                continue
            j = np.where(m)[0][np.argmax(Pb[m, 2])]
            vi = ba[j]
            n = Rn[vi] / np.linalg.norm(Rn[vi])
            c = R[vi] + n * (off(R[vi:vi + 1])[0] if callable(off) else off)
            a = np.cross(n, [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(n, a)
            base = len(pos)
            # front cap (domed), rim
            pos.append(c + n * t); nrm.append(n)
            for k in range(seg):
                ang = 2 * np.pi * k / seg
                d = a * np.cos(ang) + b * np.sin(ang)
                pos.append(c + d * r + n * t * .55); nrm.append(n * .7 + d * .3)
                pos.append(c + d * r * 1.02); nrm.append(d)
            for k in range(seg):
                i0 = base + 1 + 2 * k; i1 = base + 1 + 2 * ((k + 1) % seg)
                idx += [base, i0, i1, i0, i0 + 1, i1 + 1, i0, i1 + 1, i1]
            W += [self.Wb[vi]] * (1 + 2 * seg)
        P = np.array(pos); Nn = np.array(nrm); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
        self.pieces.append(Piece(name, P, Nn, np.zeros((len(P), 2)), np.array(idx, np.uint32), np.array(W), mat))

    def blob(self, name, center, radius, mat, squash=(1, 1, 1), seg=20):
        """a smooth ellipsoid riding the nearest body vertex (buns, knots)."""
        c = np.array(center, float)
        d, j = self.body_tree.query(c)
        vi = self.body_arr[j]
        pos, nrm, idx = [], [], []
        for a in range(seg + 1):
            th = np.pi * a / seg
            for b in range(seg):
                ph = 2 * np.pi * b / seg
                n = np.array([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)])
                pos.append(c + n * radius * np.array(squash)); nrm.append(n / np.array(squash))
        for a in range(seg):
            for b in range(seg):
                i0 = a * seg + b; i1 = a * seg + (b + 1) % seg; i2 = i0 + seg; i3 = i1 + seg
                idx += [i0, i2, i1, i1, i2, i3]
        Nn = np.array(nrm); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
        P = np.array(pos)
        self.pieces.append(Piece(name, P, Nn, np.zeros((len(P), 2)), np.array(idx, np.uint32), np.tile(self.Wb[vi], (len(P), 1)), mat))

    def sculpt_face(self, radius=.2, amt=.9):
        """figurine face: the head is smoothed in space so features read as sculpted forms, not skin."""
        V = self.V.copy()
        hv = self.body_arr[np.isin(self.dom[self.body_arr], [M('Head')])]
        P = self.V[hv]; tr = cKDTree(P)
        out = np.empty_like(P)
        for i, lst in enumerate(tr.query_ball_point(P, radius)):
            q = P[lst]; w = np.exp(-((q - P[i]) ** 2).sum(1) / (radius * radius * .5))
            out[i] = (q * w[:, None]).sum(0) / w.sum()
        # feather at the neck so there is no seam
        y0 = P[:, 1].min()
        f = amt * np.clip((P[:, 1] - y0) / .35, 0, 1)[:, None]
        V[hv] = P + (out - P) * f
        self.Vbody = V

    def soft_body(self, radius=.75):
        """the body low-passed in space (not by mesh topology): every point is the gaussian mean of the
        skin within ~5 cm, so small features (nipples, navel, ribs) vanish whatever the mesh density."""
        if getattr(self, '_soft', None) is not None:
            return self._soft
        V = self.Vd.copy()
        ba = self.body_arr
        Pb = self.Vd[ba]
        tree = cKDTree(Pb)
        nb = tree.query_ball_point(Pb, radius)
        out = np.empty_like(Pb)
        for i, lst in enumerate(nb):
            q = Pb[lst]; w = np.exp(-((q - Pb[i]) ** 2).sum(1) / (radius * radius * .5))
            out[i] = (q * w[:, None]).sum(0) / w.sum()
        # blurring pulls convex areas in; put the mean surface back out to the skin level
        n0 = self.body_nrm
        d = ((Pb - out) * n0).sum(1)
        out = out + n0 * np.clip(d, 0, .12)[:, None] * .5  # only gentle: big forms back, small bumps stay gone
        V[ba] = out
        faces = [fv for fv, ft in self.groups['body']]
        self._soft = (V, smooth_normals(V, faces))
        return self._soft

    def body_cover(self, kv, shrink=1, group='body'):
        inside = kv.copy()
        for _ in range(shrink):
            bad = np.zeros_like(inside)
            for fv, ft in self.groups[group]:
                if not inside[fv].all():
                    bad[fv] = True
            inside &= ~bad
        return inside[np.array(self.body_idx)]

    def tight_cover(self, kv, shrink=1):
        """body verts whose nearest tights vertex is inside the kept set (minus a boundary ring)."""
        inside = kv.copy()
        for _ in range(shrink):
            bad = np.zeros_like(inside)
            for fv, ft in self.groups['helper-tights']:
                if not inside[fv].all():
                    bad[fv] = True
            inside &= ~bad
        bi = np.array(self.body_idx)
        near = np.array([self.body_near_tight[v] for v in bi])
        return inside[near]

    # ---------------------------------------------- write
    def write(self, out, skin, extra_info=None):
        B, R = self.B, self.R
        V = self.V
        bf = [(fv, ft) for fv, ft, g in B['faces'] if g == 'body']
        body = build_piece('body', getattr(self, 'Vbody', V), B['vt'], bf, self.Wb, skin)
        # per output-vertex cover mask (float32 holds 24 bits exactly)
        key = {}
        order = []
        for fv, ft in bf:
            for t in tri(fv, ft):
                for (a, b) in t:
                    if (a, b) not in key:
                        key[(a, b)] = len(order); order.append(a)
        body.cover = self.cover[np.array(order)].astype(np.float32)
        pieces = [body] + self.pieces
        k = 10.0
        ground = V[self.body_idx][:, 1].min()
        off = np.array([0, -ground, 0])
        for p in pieces:
            p.pos = (p.pos + off) * k
        J = {kk: V[v].mean(0) for kk, v in B['skel']['joints'].items()}
        bones = self.bones
        Jcm = {b: (J[mx_joint(b)] + off) * k for b in bones}
        Ral = {}
        for b in bones:
            c = main_child(b)
            Ral[b] = rot_between(R['tr'][c], Jcm[c] - Jcm[b]) if c else Ral[R['par'][b]]
        JT, loc = {}, {}
        for b in bones:
            p = R['par'][b]
            if p not in self.bi:
                JT[b] = Jcm[b].copy(); loc[b] = Jcm[b].copy()
            else:
                o = qmat(Ral[p]).T @ (Jcm[b] - Jcm[p]); loc[b] = o; JT[b] = JT[p] + o
        ibm = []
        for b in bones:
            Mx = np.eye(4); Mx[:3, :3] = qmat(Ral[b]); Mx[:3, 3] = Jcm[b]; ibm.append(np.linalg.inv(Mx))
        for p in pieces:
            W = p.W
            top = np.argsort(-W, axis=1)[:, :4]
            tw = np.take_along_axis(W, top, 1)
            s = tw.sum(1, keepdims=True); s[s == 0] = 1
            tw = tw / s
            empty = W.sum(1) == 0
            top[empty] = self.bi[M('Hips')]; tw[empty] = [1, 0, 0, 0]
            p.J4 = top.astype(np.uint16); p.W4 = tw.astype(np.float32)
        info = dict(height_cm=float(V[self.body_idx][:, 1].max() - ground) * k, hips_cm=float(JT[M('Hips')][1]), bits=self.bits)
        if extra_info:
            info.update(extra_info)
        write_kit(out, pieces, bones, R['par'], loc, ibm, self.name, info)
        return info


def write_kit(out, pieces, bones, par, loc, ibm, name, info):
    buf = bytearray()
    views, accs, images, textures, materials = [], [], [], [], []
    matidx = {}

    def pad():
        while len(buf) % 4:
            buf.append(0)

    def add(arr, target=None, comp=5126, typ='VEC3', minmax=False):
        pad(); data = arr.tobytes()
        v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data)}
        if target:
            v['target'] = target
        views.append(v); buf.extend(data)
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': int(arr.shape[0]), 'type': typ}
        if minmax:
            a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1

    def add_img(data, mime):
        pad(); views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data)}); buf.extend(data)
        images.append({'bufferView': len(views) - 1, 'mimeType': mime}); return len(images) - 1

    def material(m):
        if m['name'] in matidx:
            return matidx[m['name']]
        mat = {'name': m['name'], 'pbrMetallicRoughness': {'metallicFactor': m.get('metal', 0.0), 'roughnessFactor': m.get('rough', .7)}}
        if 'color' in m:
            mat['pbrMetallicRoughness']['baseColorFactor'] = m['color']
        if 'tex' in m:
            d, mime = tex_bytes(m['tex'], m.get('size', 1024), m.get('alpha', False), m.get('fn'))
            textures.append({'source': add_img(d, mime), 'sampler': 0})
            mat['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(textures) - 1}
        if 'normal' in m:
            d, mime = tex_bytes(m['normal'], m.get('nsize', 512), False)
            textures.append({'source': add_img(d, mime), 'sampler': 0})
            mat['normalTexture'] = {'index': len(textures) - 1, 'scale': m.get('nscale', 1.0)}
        if m.get('alpha'):
            mat['alphaMode'] = m.get('mode', 'MASK')
            if mat['alphaMode'] == 'MASK':
                mat['alphaCutoff'] = m.get('cut', .5)
        if m.get('double'):
            mat['doubleSided'] = True
        if m.get('extras'):
            mat['extras'] = m['extras']
        materials.append(mat); matidx[m['name']] = len(materials) - 1
        return matidx[m['name']]

    meshes = []
    nodes = [{'name': 'Armature', 'scale': [.01, .01, .01], 'children': []}]
    for p in pieces:
        a = {'POSITION': add(p.pos.astype(np.float32), 34962, minmax=True),
             'NORMAL': add(p.nrm.astype(np.float32), 34962),
             'TEXCOORD_0': add(p.uv.astype(np.float32), 34962, typ='VEC2'),
             'JOINTS_0': add(p.J4, 34962, comp=5123, typ='VEC4'),
             'WEIGHTS_0': add(p.W4, 34962, typ='VEC4')}
        if getattr(p, 'cover', None) is not None:
            a['_COVER'] = add(p.cover.reshape(-1, 1).astype(np.float32), 34962, typ='SCALAR')
        idx = p.idx.astype(np.uint16) if p.pos.shape[0] < 65536 else p.idx
        ia = add(idx, 34963, comp=5123 if idx.dtype == np.uint16 else 5125, typ='SCALAR')
        meshes.append({'name': p.name, 'primitives': [{'attributes': a, 'indices': ia, 'material': material(p.mat)}]})
        nodes.append({'name': p.name, 'mesh': len(meshes) - 1, 'skin': 0})
        nodes[0]['children'].append(len(nodes) - 1)
    b0 = len(nodes)
    bnode = {b: b0 + i for i, b in enumerate(bones)}
    for b in bones:
        nodes.append({'name': b, 'translation': [float(x) for x in loc[b]]})
    for b in bones:
        p = par[b]
        if p in bnode:
            nodes[bnode[p]].setdefault('children', []).append(bnode[b])
    nodes[0]['children'].append(bnode[bones[0]])
    ib = add(np.array([m.T.flatten() for m in ibm], np.float32), typ='MAT4')
    gl = {'asset': {'version': '2.0', 'generator': 'aromaker-kit', 'copyright': 'Base body, hair and some garments: MakeHuman (CC0)'},
          'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes, 'meshes': meshes,
          'skins': [{'joints': [bnode[b] for b in bones], 'inverseBindMatrices': ib, 'skeleton': bnode[bones[0]]}],
          'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': 0}], 'materials': materials,
          'extras': info}
    if textures:
        gl.update(textures=textures, images=images, samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}])
    pad()
    gl['buffers'][0]['byteLength'] = len(buf)
    js = json.dumps(gl, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(bytes(buf))
