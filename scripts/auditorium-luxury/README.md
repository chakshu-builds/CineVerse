# Auditorium luxury pass

The source pair is the editable V6 Golden Lounge master and the compressed V6 auditorium GLB from commit `14f4449632e32434defef580858eb7a2f114b5d8`. Keep a copy of both before rebuilding.

Run these commands from the website repository root. Replace the input paths with the locations of the V6 files. Blender writes a separate V7 master, a small geometry export and a verification manifest.

```text
blender --background path/to/CineVerse_V6_GoldenLounge_Lighting.blend --python-exit-code 1 --python scripts/auditorium-luxury/revise.py -- path/to/evidence
node scripts/auditorium-luxury/export-web.mjs path/to/V6.glb path/to/evidence/luxury-delta.glb path/to/evidence/model-verification.json public/theatre/CineVerse_Web.glb path/to/evidence/web-verification.json
```

The exporter reuses compressed source geometry and rebuilds the packed GLB around the new Blender meshes. No application seat manifests are regenerated.

Use `--baseline` with the V6 master to render matching views. Use `--render-existing` with the saved V7 master to render the same views from the final file. Pass `--views` without any names to build the master and delta without rendering stills.

The browser check takes the local booking URL, the label `before` or `after`, and an output directory. Pass the archived V6 GLB as the fourth argument when the baseline server shares the current public directory. The check only books a demo seat for the `after` label at localhost or 127.0.0.1.
