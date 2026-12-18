# AROMAKER 3D people

Rigged, realistic characters for the London world.

- `kit_female.py`, `kit_male.py` build a body kit (MakeHuman CC0 body, hair, eyes, a few garments, plus tailored pieces cut from the body surface) bound to the Mixamo skeleton. Output: `out/kit_*.glb`.
- `node pack.mjs out/kit_f.glb ../dist/m3d/kit_f_p.glb` compresses (meshopt + WebP).
- `node anims.mjs Xbot.glb ../dist/m3d/anims.glb idle,walk,run,agree,headShake` extracts the motion clips.
- Runtime: `src/chars.js` (kits, outfits, animation), `src/looks.js` (wardrobe), `src/people3d.js` (player, named staff, crowds).
- Source assets are downloaded to `/tmp/mh/data` from the MakeHuman CC0 asset set (vidya-hub/makehuman-core mirror).
