import sys, glob, os
sys.path.insert(0, '/home/claude/ldn/chars')
from mhbuild import *

OUT = '/home/claude/ldn/dist/m3d/cat'
os.makedirs(OUT, exist_ok=True)
FEM = {'macrodetails/caucasian-female-young.target': 1.0,
       'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target': 1.0}
MAL = {'macrodetails/caucasian-male-young.target': 1.0,
       'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions.target': 1.0}


def cloth(path, name):
    d = os.path.dirname(f'{D}/{path}')
    m = read_mhmat(glob.glob(d + '/*.mhmat')[0])
    mat = dict(name=name, tex=os.path.join(d, m['diffuseTexture']), size=512, rough=.7)
    im = Image.open(mat['tex'])
    if im.mode == 'RGBA' or m.get('transparent') == 'True':
        mat.update(alpha=True, cut=.4, double=True)
    return dict(name=name, mhclo=path, mat=mat)


items = sys.argv[1:]
for it in items:
    sex, path = it.split(':')
    nm = os.path.basename(path.split('+')[0]).split('.')[0]
    sk = 'young_caucasian_female/young_lightskinned_female_diffuse.png' if sex == 'f' else 'young_caucasian_male/young_lightskinned_male_diffuse.png'
    spec = dict(name=nm, targets=FEM if sex == 'f' else MAL,
                skin=dict(name='skin', tex=f'{D}/skins/{sk}', size=512, rough=.6),
                wear=[cloth(p, os.path.basename(p).split('.')[0]) for p in path.split('+')])
    build(spec, f'{OUT}/{nm}.glb')
    print(nm)
