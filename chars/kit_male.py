import sys
sys.path.insert(0, '/home/claude/ldn/chars')
from kit import *

out = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/ldn/chars/out/kit_m.glb'
K = Kit('kit_m', {'macrodetails/caucasian-male-young.target': 1.0,
                  'macrodetails/height/male-young-averagemuscle-averageweight-maxheight.target': .25,
                  'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions.target': 1.0,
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


import glob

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

HH('hs_crop', hair_region(.85, EY - .15), hairmat('hs_crop'), offset=vol(.1, .14, 0, .85, EY - .15))
HH('hs_quiff', hair_region(.85, EY - .1), hairmat('hs_quiff'), offset=lambda P: .1 + .3 * smoothstep(EY + .4, TOPY, P[:, 1]) * smoothstep(-.2, 1.0, P[:, 2]))

# --- face & hair
K.mhclo('eyes', 'eyes/high-poly/high-poly.mhclo', dict(name='eyes', tex=f'{D}/eyes/materials/brown_eye.png', size=256, rough=.12), cover=False,
        uvdrop=lambda uv: uv[0] > .8 and uv[1] < .2)
K.mhclo('brows', 'eyebrows/eyebrow001/eyebrow001.mhclo', dict(name='brows', tex=f'{D}/eyebrows/eyebrow001/eyebrow001.png', size=256, alpha=True, cut=.3, double=True, rough=.9), cover=False)
K.mhclo('lashes', 'eyelashes/eyelashes01/eyelashes01.mhclo', dict(name='lashes', tex=f'{D}/eyelashes/eyelashes01/eyelashes01.png', size=256, alpha=True, cut=.3, double=True, rough=.9), cover=False)
for h in ('short02', 'short04', 'short01', 'afro01'):
    K.mhclo('hair_' + h, f'hair/{h}/{h}.mhclo', dict(name='hair_' + h, tex=glob.glob(f'{D}/hair/{h}/*diffuse.png')[0], size=1024, alpha=True, cut=.42, double=True, rough=.55), cover=False)
K.mhclo('shoes_oxford', 'clothes/shoes01/shoes01.mhclo', dict(name='shoes_oxford', tex=f'{D}/clothes/shoes01/shoes01_diffuse.png', size=512, rough=.35))
K.mhclo('suit', 'clothes/male_elegantsuit01/male_elegantsuit01.mhclo', dict(name='suit', tex=f'{D}/clothes/male_elegantsuit01/male_elegantsuit01_diffuse.png', size=1024, rough=.75, extras={'suit': 1}))
H('top_knit', torso_arms(HIP - .45, NECK - .05), cloth('top_knit', .95), offset=.15, smooth=34, drape=0,
  cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
H('coat', torso_arms(WAIST - .45, NECK + .1), cloth('coat', .9), offset=.27, smooth=50, drape=0,
  cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
coat_off = lambda P: .27 + 0 * P[:, 1]
K.helper('coat_placket', 'body', lambda P, d, i: np.isin(d, list(TORSO)) & (P[:, 2] > .2) & (P[:, 0] > -.06) & (P[:, 0] < .45) & ~((np.abs(P[:, 0]) < .9) & (P[:, 1] < HIP)),
         cloth('coat_placket', .9), offset=lambda P: coat_off(P) + .045, smooth=50, hem=WAIST - .3, top=NECK - .9, cover_fn=None)
K.buttons('coat_buttons', [(.32, WAIST + 1.6), (.32, WAIST + .55), (.32, WAIST + 2.5), (-.32, WAIST + 1.6), (-.32, WAIST + .55), (-.32, WAIST + 2.5)],
          dict(name='coat_buttons', color=[.1, .1, .1, 1], rough=.35), off=lambda P: coat_off(P) + .06)
K.helper('coat_collar', 'body', lambda P, d, i: (P[:, 1] > NECK - .5) & (P[:, 1] < NECK + .35) & ~np.isin(d, list(ARMU | ARMF)), cloth('coat_collar', .9), offset=.36, smooth=10, cover_fn=None)
K.helper('coat_belt', 'body', lambda P, d, i: np.isin(d, list(TORSO | LEGU)) & (P[:, 1] > WAIST - .55) & (P[:, 1] < WAIST + .2), cloth('coat_belt', .6), offset=.4,
         smooth=6, cover_fn=None)
legs = lambda P, d, i: np.isin(d, [M('Hips'), M('Spine')] + list(LEGU | LEGL)) & (P[:, 1] < WAIST + .1) & (P[:, 1] > ANK + .2)
K.helper('trousers', 'body', legs, cloth('trousers', .8), offset=lambda P: .16 + .26 * smoothstep(KNEE + 1.2, ANK + .3, P[:, 1]) + .08 * smoothstep(HIP + .5, HIP - 1.5, P[:, 1]), smooth=22,
         cover_fn=lambda P, d, i, kv: K.body_cover(kv, 1))
skirt_top = SK_TOP
K.helper('coat_skirt', 'helper-skirt', lambda P, d, i: P[:, 1] > -99, cloth('coat_skirt', .9), offset=.27, hem=KNEE - .9, tuck=(WAIST - 1.4, .2),
         flare=flare_fn(skirt_top, KNEE - .9, .03), wfix=skirt_weights(skirt_top, KNEE - .9, 1.0),
         cover_fn=None)
skin = dict(name='skin', tex=f'{SK}/young_caucasian_male/young_lightskinned_male_diffuse.png', size=2048, rough=.6)
print(K.write(out, skin))
import os
od = os.path.dirname(out)
for nm, src in [('asian', 'young_asian_male/young_lightskinned_male_diffuse3.png'), ('deep', 'young_african_male/young_darkskinned_male_diffuse.png')]:
    import glob
    f = glob.glob(f'{SK}/{src.split("/")[0]}/*.png')[0]
    Image.open(f).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'/home/claude/ldn/dist/m3d/skin_m_{nm}.jpg', quality=86)
