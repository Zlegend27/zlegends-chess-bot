/* Many little pictures that always face the camera (flames, halos), all in
   one draw, where three.js sprites take one each. */
import * as THREE from "three";

/** An instanced mesh of `count` pictures in `material`; `put(i, x, y, z, w,
 *  h)` places one. */
export function billboards(material, count) {
  material.onBeforeCompile = (shader) => {
    /* Its place and size come from its own matrix, its turn from nothing. */
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `
      vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
      mvPosition.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => "tactica-billboard";
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, count), at = new THREE.Matrix4();
  mesh.frustumCulled = false;
  mesh.put = (i, x, y, z, w, h) => { mesh.setMatrixAt(i, at.makeScale(w, h, 1).setPosition(x, y, z)); mesh.instanceMatrix.needsUpdate = true; };
  return mesh;
}
