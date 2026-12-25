import { describe, test, expect } from "vitest";
import * as THREE from "three";
import { attackEffects, swingOf } from "./attacks";
import { BEATS } from "./timing";
import { HitFx } from "./hitFx";

/* A stand-in character: only the parts the effects look for. */
function character() {
  const root = new THREE.Group(), body = new THREE.Group();
  body.name = "body";
  root.add(body);
  for (const name of ["head", "orb", "sword", "gauntletR", "gauntletL", "spear"]) {
    const part = new THREE.Group();
    part.name = name;
    part.position.y = 1;
    body.add(part);
  }
  return root;
}
function capture(kind) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 4, 6);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const hits = new HitFx(scene, camera), attacker = character(), victim = character(), to = new THREE.Vector3(0, 0, -2);
  victim.position.copy(to);
  const holder = new THREE.Group();
  holder.add(victim);
  scene.add(attacker, holder);
  const swing = swingOf(kind, attacker, (t) => { attacker.rotation.y = t; }, hits);
  const fx = attackEffects(kind, { hits, swing, attacker, victim, from: new THREE.Vector3(), to, scale: 0.78, attackerColour: "white", victimColour: "black" });
  return { scene, hits, fx };
}

describe("Tactica hit effects", () => {
  /* (The bishop's cut needs a drawn character to cut in two.) */
  for (const kind of ["pawn", "knight", "rook", "queen", "king"]) {
    test(`a capture by the ${kind} throws chips, adds nothing to the scene, and clears up`, () => {
      const { scene, hits, fx } = capture(kind), before = scene.children.length;
      let chips = 0, points = 0;
      for (let t = 0; t <= BEATS[kind].end; t += 0.03) {
        hits.begin(1 / 60);
        fx.update(t);
        hits.end();
        chips = Math.max(chips, hits.chips.length);
        points = Math.max(points, hits.count);
        expect([...hits.position.array.subarray(0, hits.count * 3)].every(Number.isFinite)).toBe(true);
      }
      fx.dispose();
      expect(chips).toBeGreaterThan(10);
      expect(points).toBeGreaterThan(0);
      expect(points).toBeLessThan(hits.position.count);
      expect(scene.children.length).toBe(before);
      for (let i = 0; i < 90; i++) { hits.begin(1 / 60); hits.end(); }
      expect(hits.busy).toBe(false);
      expect(hits.wood.count).toBe(0);
      expect(hits.light.geometry.drawRange.count).toBe(0);
    });
  }
});
