import sys
sys.path.insert(0, '/home/claude/ldn/chars')
from kit import *

out = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/ldn/chars/out/kit_f.glb'
K = Kit('kit_f', {'macrodetails/caucasian-female-young.target': 1.0,
                  'macrodetails/height/female-young-averagemuscle-averageweight-maxheight.target': .3,
                  'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target': 1.0,
                  'breast/breast-point-decr.target': 1.0})
SK = f'{D}/skins'
J = {k: K.V[v].mean(0) for k, v in K.B['skel']['joints'].items()}
NECK = J['neck01____head'][1] - .2
WAIST = J['spine03____head'][1] + .15
HIP = J['upperleg01.L____head'][1]
KNEE = J['lowerleg01.L____head'][1]
ANK = J['foot.L____head'][1]
ARMPIT = J['upperarm01.L____head'][1] - .5
_sk = sorted({v for fv, ft in K.groups['helper-skirt'] for v in fv})
SK_TOP, SK_BOT = K.V[_sk][:, 1].max(), K.V[_sk][:, 1].min()
GROUND = K.V[K.body_arr][:, 1].min()
print('levels', NECK, WAIST, HIP, KNEE, ANK, SK_TOP, SK_BOT)
cloth = lambda n, rough=.85, **kw: dict(name=n, color=[1, 1, 1, 1], rough=rough, double=True, **kw)


def waist_center(P):
    return np.array([0.0, 0.0, 0.25])


def flare_fn(top, hem, k, power=1.0):
    def f(P):
        c = waist_center(P)
        t = smoothstep(top, hem, P[:, 1]) ** power
        Q = P.copy()
        Q[:, 0] = c[0] + (P[:, 0] - c[0]) * (1 + k * t)
        Q[:, 2] = c[2] + (P[:, 2] - c[2]) * (1 + k * t)
        return Q
    return f


def stretch_fn(top, hem0, hem1):
    s = (top - hem1) / (top - hem0)
    return lambda P: np.column_stack([P[:, 0], top + (P[:, 1] - top) * s, P[:, 2]])


def skirt_weights(top, hem, legmix):
    """hips carry the waistband; the legs pull the lower skirt progressively, both legs blended by side."""
    def f(P, W):
        t = smoothstep(top, hem, P[:, 1])
        out = np.zeros_like(W)
        hips = K.bi[M('Hips')]
        side = smoothstep(-1.2, 1.2, P[:, 0])  # 0 right .. 1 left
        uL, uR = K.bi[M('LeftUpLeg')], K.bi[M('RightUpLeg')]
        lL, lR = K.bi[M('LeftLeg')], K.bi[M('RightLeg')]
        leg = legmix * t
        out[:, hips] = 1 - leg
        knee = smoothstep(KNEE + .3, KNEE - 2.5, P[:, 1]) * .45
        out[:, uL] = leg * side * (1 - knee); out[:, uR] = leg * (1 - side) * (1 - knee)
        out[:, lL] = leg * side * knee; out[:, lR] = leg * (1 - side) * knee
        return out
    return f


def torso_arms(lo, hi, arms=True, fore=True, v=None):
    def f(P, d, i):
        k = np.isin(d, list(TORSO | (ARMU if arms else set()) | (ARMF if fore else set()))) & ~((np.abs(P[:, 0]) < .9) & (P[:, 1] < HIP))
        if v:  # front V opening: (bottom of the V, slope)
            k &= ~((P[:, 2] > .2) & (P[:, 1] > v[0] + v[1] * np.abs(P[:, 0])) & (np.abs(P[:, 0]) < 1.6))
        return k
    f.lo, f.hi = lo, hi
    return f


def H(name, region, mat, **kw):
    """garment cut from the body surface with a clean straight hem/neckline."""
    K.helper(name, 'body', region, mat, hem=getattr(region, 'lo', None), top=getattr(region, 'hi', None), **kw)



# --- sculpted hair: lacquered solid forms instead of strands (the AROMAKER figure style)
HJ = {k: K.V[v].mean(0) for k, v in K.B['skel']['joints'].items()}
EY, EZ = HJ['eye.L____head'][1], HJ['eye.L____head'][2]
TOPY = HJ['head____tail'][1]
_hv = K.body_arr[np.isin(K.dom[K.body_arr], [M('Head')])]
CHIN = K.V[_hv][:, 1].min()
BACKZ = K.V[_hv][:, 2].min()
HEADN = [M('Head'), M('Neck')]
hairmat = lambda n: dict(name=n, color=[1, 1, 1, 1], rough=.35, double=True)
def hair_region(front, low, back_panel=None):
    """hair covers the head behind a clean hairline: high over the forehead, sweeping down behind the ears to `low`."""
    def line(P):
        return low + (EY + .8 - low) * smoothstep(front - .55, front, P[:, 2])
    def f(P, d, i):
        k = np.isin(d, HEADN) & (P[:, 1] > line(P))
        if back_panel is not None:
            k |= np.isin(d, [M('Neck'), M('Spine2'), M('Spine1'), M('LeftShoulder'), M('RightShoulder')]) & (P[:, 2] < -.05) & (P[:, 1] > back_panel) & (np.abs(P[:, 0]) < 1.05)
        return k
    f.lo = (lambda P: np.where(np.isin(K.dom, [M('Spine2'), M('Spine1'), M('LeftShoulder'), M('RightShoulder')]) & (P[:, 2] < -.05), back_panel, line(P))) if back_panel is not None else line
    return f
def HH(name, region, mat, **kw):
    K.helper(name, 'body', region, mat, smooth=3, cover_fn=None, **kw)
_LINES = {}
def vol(base, top, low=0, front=.75, lowy=None):
    # thick crown, thin feathered hairline (no helmet edge)
    def f(P):
        th = base + top * smoothstep(EY, TOPY, P[:, 1]) + low * smoothstep(EY, CHIN, P[:, 1])
        if lowy is not None:
            line = lowy + (EY + .8 - lowy) * smoothstep(front - .55, front, P[:, 2])
            th = th * (.25 + .75 * smoothstep(0, .5, P[:, 1] - line))
        return th
    return f
K.sculpt_face()

HH('hs_bob', hair_region(.75, CHIN + .3), hairmat('hs_bob'), offset=vol(.26, .26, .38, .75, CHIN + .3))
HH('hs_long', hair_region(.75, CHIN - .2, back_panel=ARMPIT - .9), hairmat('hs_long'), offset=vol(.26, .26, .3, .75, CHIN - .2))
HH('hs_sleek', hair_region(.7, EY - .35), hairmat('hs_sleek'), offset=vol(.14, .16, 0, .7, EY - .35))
K.blob('hs_bun', (0, EY + .55, BACKZ - .28), .56, hairmat('hs_bun'), squash=(1.1, .95, .9))

# --- face & hair
K.mhclo('eyes', 'eyes/high-poly/high-poly.mhclo', dict(name='eyes', tex=f'{D}/eyes/materials/brown_eye.png', size=256, rough=.12), cover=False,
        uvdrop=lambda uv: uv[0] > .8 and uv[1] < .2)
K.mhclo('brows', 'eyebrows/eyebrow010/eyebrow010.mhclo', dict(name='brows', tex=f'{D}/eyebrows/eyebrow010/eyebrow010.png', size=256, alpha=True, cut=.3, double=True, rough=.9), cover=False)
K.mhclo('lashes', 'eyelashes/eyelashes01/eyelashes01.mhclo', dict(name='lashes', tex=f'{D}/eyelashes/eyelashes01/eyelashes01.png', size=256, alpha=True, cut=.3, double=True, rough=.9), cover=False)
for h in ('long01', 'ponytail01', 'bob02', 'braid01'):
    K.mhclo('hair_' + h, f'hair/{h}/{h}.mhclo', dict(name='hair_' + h, tex=f'{D}/hair/{h}/{h}_diffuse.png', size=1024, alpha=True, cut=.42, double=True, rough=.55), cover=False)
# --- shoes
K.mhclo('shoes_flat', 'clothes/shoes03/shoes03.mhclo', dict(name='shoes_flat', tex=f'{D}/clothes/shoes03/shoes03_diffuse.png', size=512, rough=.35))
K.mhclo('shoes_boot', 'clothes/shoes02/shoes02.mhclo', dict(name='shoes_boot', tex=f'{D}/clothes/shoes02/shoes02_diffuse.png', size=512, rough=.45))

# --- tailored pieces cut from the MakeHuman helper surfaces
H('jacket', torso_arms(HIP - .1, NECK - .1), cloth('jacket', .8), offset=lambda P: .17 + .1 * smoothstep(WAIST + .3, HIP - .1, P[:, 1]), smooth=40, drape=0,
         cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
WR = (J['wrist.L____head'], J['wrist.R____head'])
def trim(P, d, i):
    neck = (P[:, 1] > NECK - .42) & (P[:, 1] < NECK - .1) & np.isin(d, list(TORSO))
    cuff = np.isin(d, list(ARMF)) & ((np.linalg.norm(P - WR[0], axis=1) < .55) | (np.linalg.norm(P - WR[1], axis=1) < .55))
    return cuff
K.helper('jacket_trim', 'body', trim, cloth('jacket_trim', .7), offset=.22, smooth=20, cover_fn=None)
K.helper('jacket_collar', 'body', lambda P, d, i: np.isin(d, list(TORSO | {M('Neck')})), cloth('jacket_collar', .7), offset=.22, hem=NECK - .42, top=NECK - .08, cover_fn=None)
K.helper('jacket_hem', 'body', lambda P, d, i: np.isin(d, list(TORSO | LEGU)), cloth('jacket_hem', .7), offset=.36, smooth=20, hem=HIP - 1.0, top=HIP - .66, cover_fn=None)
H('top_knit', torso_arms(HIP - .45, NECK - .05), cloth('top_knit', .95), offset=.15, smooth=34, drape=0,
         cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
H('top_shell', torso_arms(HIP - .45, NECK - .15, arms=False, fore=False), cloth('top_shell', .6), offset=.07, smooth=30, drape=0,
         cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
K.helper('bodice', 'body', lambda P, d, i: np.isin(d, list(TORSO | LEGU)), cloth('bodice', .45), offset=.05, smooth=26, drape=0, hem=HIP - .2, top=ARMPIT,
         cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
H('coat', torso_arms(WAIST - .45, NECK + .1), cloth('coat', .9), offset=.27, smooth=50, drape=0,
         cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
coat_off = lambda P: .27 + 0 * P[:, 1]
# the front overlap of a coat: one panel lies over the other, so its edge throws a line
K.helper('coat_placket', 'body', lambda P, d, i: np.isin(d, list(TORSO)) & (P[:, 2] > .2) & (P[:, 0] > -.06) & (P[:, 0] < .42) & ~((np.abs(P[:, 0]) < .9) & (P[:, 1] < HIP)),
         cloth('coat_placket', .9), offset=lambda P: coat_off(P) + .045, smooth=50, hem=WAIST - .3, top=NECK - .9, cover_fn=None)
K.buttons('coat_buttons', [(.3, WAIST + 1.6), (.3, WAIST + .55), (.3, WAIST + 2.5), (-.3, WAIST + 1.6), (-.3, WAIST + .55), (-.3, WAIST + 2.5)],
          dict(name='coat_buttons', color=[.1, .1, .1, 1], rough=.35), off=lambda P: coat_off(P) + .06)
K.buttons('jacket_buttons', [(0, WAIST + 1.3), (0, WAIST + .55), (0, WAIST - .2)],
          dict(name='jacket_buttons', color=[.8, .65, .35, 1], rough=.3, metal=.9), off=lambda P: .2 + .16 * smoothstep(WAIST + .3, HIP - .6, P[:, 1]), r=.075)
K.helper('coat_collar', 'body', lambda P, d, i: (P[:, 1] > NECK - .5) & (P[:, 1] < NECK + .35) & ~np.isin(d, list(ARMU | ARMF)), cloth('coat_collar', .9), offset=.34, smooth=6,
         cover_fn=None)
K.helper('coat_belt', 'body', lambda P, d, i: np.isin(d, list(TORSO | LEGU)) & (P[:, 1] > WAIST - .55) & (P[:, 1] < WAIST + .2), cloth('coat_belt', .6), offset=.4, smooth=6,
         cover_fn=None)
legs = lambda P, d, i: np.isin(d, [M('Hips'), M('Spine')] + list(LEGU | LEGL)) & (P[:, 1] < WAIST + .1) & (P[:, 1] > ANK + .2)
K.helper('trousers', 'body', legs, cloth('trousers', .8), offset=lambda P: .13 + .15 * smoothstep(KNEE + .8, ANK + .3, P[:, 1]), smooth=14,
         cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
skirt_top = SK_TOP
K.helper('coat_skirt', 'helper-skirt', lambda P, d, i: P[:, 1] > -99, cloth('coat_skirt', .9), offset=.27, hem=KNEE - 2.3, tuck=(WAIST - 1.4, .2),
         flare=flare_fn(skirt_top, KNEE - 2.3, .12), wfix=skirt_weights(skirt_top, KNEE - 2.3, .7),
         cover_fn=lambda P, d, i, kv: np.isin(d, [M('Hips'), M('Spine')] + list(LEGU)) & (P[:, 1] < skirt_top - .2) & (P[:, 1] > KNEE + .6))
K.helper('skirt_pencil', 'helper-skirt', lambda P, d, i: P[:, 1] > -99, cloth('skirt_pencil', .75), offset=.07, hem=KNEE - .7, tuck=(HIP - .7, .05),
         flare=flare_fn(skirt_top, KNEE - .7, -.04), wfix=skirt_weights(skirt_top, KNEE - .7, 1.0),
         cover_fn=lambda P, d, i, kv: np.isin(d, [M('Hips'), M('Spine')] + list(LEGU)) & (P[:, 1] < skirt_top - .3) & (P[:, 1] > KNEE + .5))
K.helper('gown', 'helper-skirt', lambda P, d, i: P[:, 1] > -99, cloth('gown', .3), offset=.06,
         stretch=stretch_fn(skirt_top, SK_BOT, GROUND + .14), flare=flare_fn(WAIST, GROUND + .14, .5, 1.8), wfix=skirt_weights(skirt_top, GROUND, .55),
         cover_fn=lambda P, d, i, kv: np.isin(d, [M('Hips'), M('Spine')] + list(LEGU | LEGL)) & (P[:, 1] < skirt_top - .3) & (P[:, 1] > ANK + .5))

skin = dict(name='skin', tex=f'{SK}/young_caucasian_female/young_lightskinned_female_diffuse.png', size=2048, rough=.58)
print(K.write(out, skin))

import os
od = os.path.dirname(out)
for nm, src in [('asian', 'young_asian_female/young_lightskinned_female_diffuse3.png'), ('deep', 'young_african_female/young_darkskinned_female_diffuse.png')]:
    Image.open(f'{SK}/{src}').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'/home/claude/ldn/dist/m3d/skin_f_{nm}.jpg', quality=86)
