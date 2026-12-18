import sys
sys.path.insert(0, '/home/claude/ldn/chars')
from mhbuild import *

S = f'{D}/skins'
spec = dict(
    name='clara_test',
    targets={'macrodetails/caucasian-female-young.target': 1.0,
             'macrodetails/height/female-young-averagemuscle-averageweight-maxheight.target': .35,
             'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target': 1.0},
    skin=dict(name='skin', tex=f'{S}/young_caucasian_female/young_lightskinned_female_diffuse.png', size=2048, rough=.6),
    wear=[
        dict(name='eyes', mhclo='eyes/high-poly/high-poly.mhclo', mat=dict(name='eyes', tex=f'{D}/eyes/materials/brown_eye.png', size=256, rough=.15)),
        dict(name='brows', mhclo='eyebrows/eyebrow001/eyebrow001.mhclo', mat=dict(name='brows', tex=f'{D}/eyebrows/eyebrow001/eyebrow001.png', size=256, alpha=True, cut=.3, double=True)),
        dict(name='lashes', mhclo='eyelashes/eyelashes01/eyelashes01.mhclo', mat=dict(name='lashes', tex=f'{D}/eyelashes/eyelashes01/eyelashes01.png', size=256, alpha=True, cut=.3, double=True)),
        dict(name='suit', mhclo='clothes/female_elegantsuit01/female_elegantsuit01.mhclo', mat=dict(name='suit', tex=f'{D}/clothes/female_elegantsuit01/female_elegantsuit01_diffuse.png', normal=f'{D}/clothes/female_elegantsuit01/female_elegantsuit01_normal.png', size=1024, rough=.8)),
        dict(name='shoes', mhclo='clothes/shoes06/shoes06.mhclo', mat=dict(name='shoes', tex=f'{D}/clothes/shoes06/shoes06_diffuse.png', size=512, rough=.4)),
        dict(name='hair', mhclo='hair/long01/long01.mhclo', mat=dict(name='hair', tex=f'{D}/hair/long01/long01_diffuse.png', size=1024, alpha=True, cut=.45, double=True, rough=.5)),
    ])
print(build(spec, sys.argv[1]))
