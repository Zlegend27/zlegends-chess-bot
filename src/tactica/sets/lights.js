/* The kinds of light most of Tactica is lit by: the bin (trashBin.js), the
   bots' and Memories' places (places.js) and Puzzle Rush (spaceRush.js). A
   character's shaders are made for the kinds and number of lights around it,
   whatever their colour or place, so these screens all use the same ones. */
import * as THREE from "three";

/** What a screen adds to the scene's own three lights (scene.js). */
export const binKinds = () => {
  const key = new THREE.SpotLight("#ffffff", 0);
  key.castShadow = true;
  return [key, new THREE.SpotLight("#ffffff", 0), new THREE.DirectionalLight("#ffffff", 0), new THREE.PointLight("#ffffff", 0)];
};

/** For a menu in another world (ice, volcano, demon): lights the scene as
 *  those screens are, for the moment it takes to build their shaders
 *  (scene.js, warmNext). `on` returns a function that puts it back. */
export function litAsBin(scene) {
  const stand = binKinds();
  return {
    on() {
      const away = [];
      let own = 2;
      scene.traverseVisible((o) => {
        if (!o.isLight || o.isHemisphereLight) return;
        if (o.isDirectionalLight && !o.castShadow && own > 0) own--;
        else away.push(o);
      });
      for (const l of away) l.visible = false;
      scene.add(...stand);
      return () => { scene.remove(...stand); for (const l of away) l.visible = true; };
    },
    dispose() { for (const l of stand) l.shadow?.dispose(); },
  };
}
