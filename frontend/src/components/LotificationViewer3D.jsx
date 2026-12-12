import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { OrbitControls } from
  "three/addons/controls/OrbitControls.js";

import "./LotificationViewer.css";

export default function LotificationViewer3D({ data }) {

  const containerRef = useRef(null);
  const [error, setError] = useState("");

  useEffect(() => {

    const container = containerRef.current;

    if (!container || !data) return;

    const { terrain, road, lots } = data;

    const length = terrain.length;
    const width = terrain.width;
    const size = Math.max(length, width);

    const scene = new THREE.Scene();

    scene.background = new THREE.Color("#101827");

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth /
        Math.max(container.clientHeight, 1),
      0.1,
      Math.max(1000, size * 10)
    );

    camera.position.set(
      size * 0.9,
      size * 0.85,
      size * 1.1
    );

    let renderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
      });
    } catch {
      setError("No fue posible iniciar WebGL.");
      return;
    }

    setError("");

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 1.5)
    );

    renderer.setSize(
      container.clientWidth,
      container.clientHeight
    );

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(
      camera,
      renderer.domElement
    );

    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.target.set(0, 0, 0);
    controls.update();

    scene.add(
      new THREE.AmbientLight(0xffffff, 1.8)
    );

    const sunlight = new THREE.DirectionalLight(
      0xffffff,
      2
    );

    sunlight.position.set(
      size,
      size * 2,
      size
    );

    scene.add(sunlight);

    const baseHeight = Math.max(size * 0.005, 0.1);

    const terrainMesh = new THREE.Mesh(
      new THREE.BoxGeometry(
        length,
        baseHeight,
        width
      ),
      new THREE.MeshStandardMaterial({
        color: "#42654a",
      })
    );

    terrainMesh.position.y = -baseHeight / 2;

    scene.add(terrainMesh);

    const roadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(
        road.length,
        0.04,
        road.width
      ),
      new THREE.MeshStandardMaterial({
        color: "#424954",
      })
    );

    roadMesh.position.set(
      road.x + road.length / 2 - length / 2,
      0.02,
      road.y + road.width / 2 - width / 2
    );

    scene.add(roadMesh);

    const lotGeometry = new THREE.BoxGeometry(
      1,
      1,
      1
    );

    const lotMaterial = new THREE.MeshStandardMaterial({
      color: "#c2d6b1",
    });

    const lotMeshes = new THREE.InstancedMesh(
      lotGeometry,
      lotMaterial,
      lots.length
    );

    const dummy = new THREE.Object3D();

    lots.forEach((lot, index) => {

      dummy.position.set(
        lot.x + lot.width / 2 - length / 2,
        0.08,
        lot.y + lot.depth / 2 - width / 2
      );

      dummy.scale.set(
        lot.width * 0.985,
        0.12,
        lot.depth * 0.985
      );

      dummy.updateMatrix();

      lotMeshes.setMatrixAt(
        index,
        dummy.matrix
      );

    });

    lotMeshes.instanceMatrix.needsUpdate = true;

    scene.add(lotMeshes);

    const roadLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(
          road.x - length / 2,
          0.06,
          road.y + road.width / 2 - width / 2
        ),
        new THREE.Vector3(
          road.x + road.length - length / 2,
          0.06,
          road.y + road.width / 2 - width / 2
        ),
      ]),
      new THREE.LineDashedMaterial({
        color: "#e5cb70",
        dashSize: 2,
        gapSize: 1.5,
      })
    );

    roadLine.computeLineDistances();

    scene.add(roadLine);

    const observer = new ResizeObserver(() => {

      const w = container.clientWidth;
      const h = container.clientHeight;

      if (!w || !h) return;

      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      renderer.setSize(w, h);

    });

    observer.observe(container);

    let animationId;

    const animate = () => {

      animationId = requestAnimationFrame(animate);

      controls.update();

      renderer.render(scene, camera);

    };

    animate();

    return () => {

      cancelAnimationFrame(animationId);

      observer.disconnect();

      controls.dispose();

      scene.traverse((object) => {

        object.geometry?.dispose();

        if (object.isInstancedMesh) {
          object.dispose();
        }

        if (Array.isArray(object.material)) {
          object.material.forEach(
            (material) => material.dispose()
          );
        } else {
          object.material?.dispose();
        }

      });

      renderer.dispose();

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }

    };

  }, [data]);

  return (
    <div className="lotification-viewer">

      <div className="lotification-toolbar">
        <span>MODELO TRIDIMENSIONAL</span>
        <span>Vista interactiva</span>
      </div>

      {error && <p role="alert">{error}</p>}

      <div
        ref={containerRef}
        className="lotification-canvas"
      />

      <div className="lotification-help">
        Arrastra para rotar · Rueda para acercar ·
        Clic derecho para desplazar
      </div>

    </div>
  );
}