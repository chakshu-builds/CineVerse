import * as T from "three";

// Continuous 270-degree panoramic projection across left wing, front screen, and right wing.
// Uses one shared VideoTexture and sharp 1:1 UV sampling with zero peripheral blur or duplication.
export function screenXProjection(texture: T.VideoTexture) {
  const arcParams = { value: new T.Vector2(0, 1) }; // (leftEdgeArc, totalArcWidth)
  const front = { value: new T.Vector4() }; // (centerX, centerY, centerZ, halfFrontWidth)
  const vParams = { value: new T.Vector4(1, 0, 1, 0) }; // (screenHeight, cropYStart, cropYScale, 0)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    toneMapped: false,
    uniforms: { trailer: { value: texture }, arcParams, front, vParams },
    vertexShader: `
      uniform vec4 front;
      varying float vArc;
      varying float vWorldY;
      void main() {
        vec3 world = (modelMatrix * vec4(position, 1.)).xyz;
        float x = world.x - front.x;
        vArc = abs(x) <= front.w
          ? x
          : sign(x) * (front.w + length(vec2(abs(x) - front.w, world.z - front.z)));
        vWorldY = world.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D trailer;
      uniform vec2 arcParams;
      uniform vec4 front;
      uniform vec4 vParams;
      varying float vArc;
      varying float vWorldY;
      void main() {
        float u = clamp((vArc - arcParams.x) / max(0.001, arcParams.y), 0.0, 1.0);
        float vNorm = clamp((front.y - vWorldY) / max(0.001, vParams.x) + 0.5, 0.0, 1.0);
        float v = vParams.y + vNorm * vParams.z;
        gl_FragColor = texture2D(trailer, vec2(u, v));
      }`,
  });

  const video = texture.image as HTMLVideoElement;
  let screenHeight = 1;
  const update = () => {
    if (!video.videoHeight || !front.value.w) return;
    const srcLower = (video.currentSrc || video.src || "").toLowerCase();
    let yOff = 0;
    let yScale = 1;
    if (srcLower.includes("king")) {
      yOff = 276 / 2160;
      yScale = 1608 / 2160;
    } else if (srcLower.includes("ramayana")) {
      yOff = 34 / 1080;
      yScale = 1012 / 1080;
    }
    vParams.value.set(screenHeight, yOff, yScale, 0);
  };
  video.addEventListener("resize", update);
  video.addEventListener("loadedmetadata", update);

  return {
    material,
    fit(box: T.Box3, meshes: Iterable<T.Mesh>) {
      const center = box.getCenter(new T.Vector3());
      screenHeight = Math.max(0.001, box.max.y - box.min.y);
      const half = (box.max.x - box.min.x) / 2;
      front.value.set(center.x, center.y, center.z, half);

      let minArc = -half;
      let maxArc = half;
      const v = new T.Vector3();
      for (const mesh of meshes) {
        if (mesh.name === "screen_front") continue;
        const attr = mesh.geometry.attributes.position;
        const inverse = mesh.matrixWorld.clone().invert();
        for (let i = 0; i < attr.count; i++) {
          v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
          if (Math.abs(v.z - center.z) <= 0.001) {
            v.x = v.x < center.x ? box.min.x : box.max.x;
            v.applyMatrix4(inverse);
            attr.setXYZ(i, v.x, v.y, v.z);
            v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
          }
          const dx = v.x - center.x;
          const arc =
            Math.abs(dx) <= half
              ? dx
              : Math.sign(dx) * (half + Math.hypot(Math.abs(dx) - half, v.z - center.z));
          if (arc < minArc) minArc = arc;
          if (arc > maxArc) maxArc = arc;
        }
        attr.needsUpdate = true;
        mesh.geometry.computeBoundingSphere();
      }
      arcParams.value.set(minArc, Math.max(0.001, maxArc - minArc));
      update();
    },
    dispose() {
      video.removeEventListener("resize", update);
      video.removeEventListener("loadedmetadata", update);
    },
  };
}

// Bake seat footprints once. A single world-space mask follows the stepped
// carpet, with no per-chair lights, shadow maps or transparent draw calls.
export function finishScreenX(root: T.Object3D, chairs: T.Object3D[], texture: T.VideoTexture) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 1024, 1024);
  const p = new T.Vector3();
  ctx.scale(1024 / 36, 1024 / 36);
  ctx.translate(18, 26);
  for (const chair of chairs) {
    chair.getWorldPosition(p);
    const shadow = ctx.createRadialGradient(p.x,p.z,.09,p.x,p.z,.71);
    shadow.addColorStop(0,"rgba(0,0,0,.85)");
    shadow.addColorStop(.48,"rgba(0,0,0,.55)");
    shadow.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle = shadow;
    ctx.fillRect(p.x-.72,p.z-.72,1.44,1.44);
  }
  const mask = new T.CanvasTexture(canvas);
  mask.flipY = false;
  const strips: T.Vector3[] = [];
  const surfaces = new Set<T.MeshStandardMaterial>();
  root.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return;
    if (obj.name.startsWith("blue_strip")) strips.push(obj.getWorldPosition(new T.Vector3()));
    if (obj.material instanceof T.MeshStandardMaterial) surfaces.add(obj.material);
  });
  const spill = { value: 0 };
  for (const mat of surfaces) {
    const floor = mat.name === "Carpet";
    const wall = mat.name === "Acoustic_Fabric" || mat.name === "Rear_Wall";
    const ceiling = mat.name === "Ceiling_Tile";
    if (!floor && !wall && !ceiling) continue;
    if (floor) {
      mat.color.setRGB(.004,.005,.007);
      mat.roughness = 1;
      mat.metalness = 0;
      mat.envMapIntensity = .25;
    }
    if (ceiling) {
      mat.emissive.setRGB(.009,.012,.018);
      mat.emissiveIntensity = 1;
    }
    mat.customProgramCacheKey = () => "screenx-" + mat.name;
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        contactMask: { value: mask }, strips: { value: strips },
        screenFrame: { value: texture }, spill,
      });
      shader.vertexShader = "varying vec3 hallPos;\n" + shader.vertexShader.replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n hallPos = (modelMatrix * vec4(transformed,1.)).xyz;"
      );
      shader.fragmentShader = `
        varying vec3 hallPos;
        uniform sampler2D contactMask;
        uniform sampler2D screenFrame;
        uniform float spill;
        uniform vec3 strips[${strips.length}];
      ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
        float proximity = 1. - smoothstep(0., 13., abs(hallPos.z + 24.));
        if (proximity > 0. && spill > 0.) {
          vec3 tint = (texture2D(screenFrame,vec2(.25,.51)).rgb
                     + texture2D(screenFrame,vec2(.5,.49)).rgb
                     + texture2D(screenFrame,vec2(.75,.51)).rgb) / 3.;
          outgoingLight += tint * tint * (.045 * spill * proximity);
        }
        ${floor ? `
          vec2 footprint = (hallPos.xz + vec2(18.,26.)) / 36.;
          outgoingLight *= texture2D(contactMask,footprint).r;
          outgoingLight *= .72 + .28 * smoothstep(0., .65, 17. - abs(hallPos.x));
        ` : ""}
        ${wall ? `
          float d2 = 100.;
          for (int i=0; i<${strips.length}; i++) {
            vec3 d = abs(hallPos - strips[i]);
            d.y = max(0., d.y - 2.5);
            d2 = min(d2, dot(d,d));
          }
          outgoingLight += vec3(.002,.014,.09) * exp(-4. * d2);
        ` : ""}
        #include <opaque_fragment>
      `);
    };
  }
  return { spill, dispose: () => mask.dispose() };
}

