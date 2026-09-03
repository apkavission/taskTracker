"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * An envelope crossing from one person to another, forever.
 *
 * ---------------------------------------------------------------------------
 * **What it is for.** The right-hand pane before a conversation is chosen. A
 * blank half-screen says nothing; a sentence says it once. This says what chat
 * *is* without asking anybody to read, and it is the only screen in the
 * application somebody looks at while deciding what to do rather than doing it.
 *
 * ---------------------------------------------------------------------------
 * **Written against three.js directly, not react-three-fiber.**
 *
 * The whole scene is nine objects and one loop. r3f would add a reconciler and
 * a second render tree to draw a card, an envelope and two dots.
 *
 * **It stops when it cannot be seen.** The loop is driven by
 * `IntersectionObserver` and `visibilitychange`, so a background tab is not
 * paying for an animation nobody is looking at. This pane is, by definition,
 * the one left open while somebody does something else.
 *
 * **It refuses to run for anybody who asked it not to.** `prefers-reduced-
 * motion` gets a single still frame — the envelope halfway across, which is the
 * picture the animation is making anyway.
 *
 * ---------------------------------------------------------------------------
 * **Everything is disposed.** Geometries, materials and the renderer all hold
 * GPU memory that garbage collection does not free. Moving between eight
 * conversations and back would otherwise leak eight contexts, and browsers cap
 * those at about sixteen before they start discarding the oldest — which shows
 * up as an unrelated canvas elsewhere in the application going black.
 */
export function MessageInFlight() {
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = mount.current;
    if (!host) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* Read off the page so the scene follows the theme rather than guessing.
       Falls back to the brand teal if the variable is missing. */
    const styles = getComputedStyle(document.documentElement);
    const accent = new THREE.Color(styles.getPropertyValue("--color-accent").trim() || "#0f766e");
    const muted = new THREE.Color(styles.getPropertyValue("--color-text-subtle").trim() || "#94a3b8");

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 1.4, 9);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setClearAlpha(0);
    /* Capped at 2. Beyond that it is four times the pixels for a difference
       nobody can see, on the machines least able to afford it. */
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    /* Kept so every one can be disposed on the way out. */
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const track = <T extends THREE.BufferGeometry>(geometry: T): T => {
      geometries.push(geometry);
      return geometry;
    };
    const hold = <T extends THREE.Material>(material: T): T => {
      materials.push(material);
      return material;
    };

    /* -------- the two people ------------------------------------------- */

    function person(x: number, tone: THREE.Color): THREE.Group {
      const group = new THREE.Group();

      const head = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.42, 32, 24)),
        hold(new THREE.MeshStandardMaterial({ color: tone, roughness: 0.45, metalness: 0.05 })),
      );
      head.position.y = 0.95;

      const body = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.42, 0.5, 8, 24)),
        hold(new THREE.MeshStandardMaterial({ color: tone, roughness: 0.5, metalness: 0.05 })),
      );
      body.position.y = 0.05;

      group.add(head, body);
      group.position.x = x;
      return group;
    }

    const sender = person(-3.4, accent);
    const receiver = person(3.4, muted);
    scene.add(sender, receiver);

    /* -------- the envelope --------------------------------------------- */

    const envelope = new THREE.Group();

    const paper = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.15, 0.78, 0.06)),
      hold(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 })),
    );

    /* The flap: a flattened triangle laid on the front face. It is what makes
       the shape read as an envelope rather than as a card at this size. */
    const flap = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.62, 0.42, 3)),
      hold(new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 })),
    );
    flap.rotation.set(Math.PI / 2, 0, Math.PI);
    flap.position.set(0, 0.18, 0.035);
    flap.scale.set(0.94, 1, 0.9);

    envelope.add(paper, flap);
    scene.add(envelope);

    /* -------- the arc it travels --------------------------------------- */

    const path = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-3.0, 0.55, 0.4),
      new THREE.Vector3(0, 2.9, 1.6),
      new THREE.Vector3(3.0, 0.55, 0.4),
    );

    /* Drawn behind it, so the eye knows where it is going before it gets
       there. Dashed rather than solid: a solid line reads as a wire the
       envelope is hanging from. */
    const trail = new THREE.Line(
      track(new THREE.BufferGeometry().setFromPoints(path.getPoints(64))),
      hold(
        new THREE.LineDashedMaterial({
          color: muted,
          dashSize: 0.16,
          gapSize: 0.14,
          transparent: true,
          opacity: 0.5,
        }),
      ),
    );
    trail.computeLineDistances();
    scene.add(trail);

    /* -------- light ----------------------------------------------------- */

    scene.add(new THREE.AmbientLight(0xffffff, 1.5));

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2, 5, 4);
    scene.add(key);

    /* -------- fitting the box ------------------------------------------- */

    /* A non-null alias, captured after the guard above.

       `host` comes from a ref and is `HTMLDivElement | null`. Function
       declarations are hoisted, so TypeScript will not carry the narrowing from
       `if (!host) return` into one — it has to assume the function could run
       before the check. This is the element that check already proved. */
    const canvas: HTMLDivElement = host;

    function resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) return;

      renderer.setSize(w, h, false);
      camera.aspect = w / h;

      /* Pulled back on a narrow pane so the two figures stay in frame rather
         than being cropped to their shoulders. */
      camera.position.z = w < 520 ? 12 : 9;
      camera.updateProjectionMatrix();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    /* -------- the loop --------------------------------------------------- */

    const spot = new THREE.Vector3();
    let frame = 0;
    let running = false;
    let start = 0;

    function draw(now: number) {
      if (!start) start = now;

      /* Four seconds a lap, with a pause at each end so it reads as arriving
         rather than as an object going round a track. */
      const cycle = ((now - start) % 4000) / 4000;
      const t = Math.min(Math.max((cycle - 0.12) / 0.7, 0), 1);
      const eased = t * t * (3 - 2 * t);

      path.getPoint(eased, spot);
      envelope.position.copy(spot);

      /* Faces the way it is going, and turns over once on the journey. */
      envelope.rotation.z = Math.sin(eased * Math.PI) * -0.42;
      envelope.rotation.y = eased * Math.PI * 2;

      /* Smaller at the top of the arc, so the arc reads as depth. */
      const scale = 0.85 + Math.sin(eased * Math.PI) * 0.18;
      envelope.scale.setScalar(scale);

      /* Held before it leaves and after it lands. */
      const visible = eased > 0.001 && eased < 0.999;
      envelope.visible = visible;

      /* Whoever is holding it leans in a little. */
      sender.rotation.z = Math.sin(eased * Math.PI) * 0.06;
      receiver.rotation.z = -Math.sin(eased * Math.PI) * 0.06;

      renderer.render(scene, camera);
      frame = requestAnimationFrame(draw);
    }

    function play() {
      if (running || still) return;
      running = true;
      start = 0;
      frame = requestAnimationFrame(draw);
    }

    function pause() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(frame);
    }

    if (still) {
      /* One frame, at the top of the arc — the picture the animation makes. */
      path.getPoint(0.5, spot);
      envelope.position.copy(spot);
      envelope.rotation.z = -0.42;
      renderer.render(scene, camera);
    } else {
      /* Only while it is actually on screen. This pane is by definition the
         one somebody leaves open while doing something else. */
      const seen = new IntersectionObserver(
        ([entry]) => (entry.isIntersecting ? play() : pause()),
        { threshold: 0.05 },
      );
      seen.observe(host);

      const onVisibility = () =>
        document.hidden ? pause() : void (host.isConnected && play());
      document.addEventListener("visibilitychange", onVisibility);

      return () => {
        seen.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        pause();
        observer.disconnect();
        for (const geometry of geometries) geometry.dispose();
        for (const material of materials) material.dispose();
        renderer.dispose();
        host.removeChild(renderer.domElement);
      };
    }

    return () => {
      observer.disconnect();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div
      ref={mount}
      aria-hidden
      data-testid="message-in-flight"
      className="pointer-events-none h-56 w-full max-w-lg"
    />
  );
}
