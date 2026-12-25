/* A pair of hands (the ending film): built from simple shapes, cel-shaded. */
import * as THREE from "three";
import { toonify, outline } from "./anime.js";

/* A hand, cel-shaded and inked: palm, four fingers, a thumb. `side` -1 left. */
export function buildHand(side) {
  const skin = new THREE.MeshStandardMaterial({ color: "#e2b48e", roughness: 0.8 });
  const sleeve = new THREE.MeshStandardMaterial({ color: "#3a3f52", roughness: 0.9 });
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 1.25), skin);
  hand.add(palm);
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    f.position.set(-0.4 + i * 0.27, 0, 0.62);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.55 - Math.abs(i - 1.5) * 0.08, 4, 8), skin);
    seg.rotation.x = Math.PI / 2;
    seg.position.z = 0.33;
    f.add(seg);
    hand.add(f);
    fingers.push(f);
  }
  const thumb = new THREE.Group();
  thumb.position.set(0.58 * side * -1, 0, 0.1);
  const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.42, 4, 8), skin);
  t.rotation.set(Math.PI / 2, 0, side * 0.9);
  t.position.set(-side * 0.2, 0, 0.25);
  thumb.add(t);
  hand.add(thumb);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 3.2, 12), sleeve);
  arm.rotation.x = Math.PI / 2;
  arm.position.z = -2.1;
  hand.add(arm);
  toonify(hand);
  outline(hand, { width: 0.025, minSize: 0.05 });
  /** Curls the fingers: 0 open, 1 gripping. */
  hand.userData.grip = (k) => { for (const f of fingers) f.rotation.x = k * 1.25; thumb.rotation.y = side * k * 0.6; };
  hand.userData.grip(0);
  return hand;
}
