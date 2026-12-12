
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import "./TerrainViewer.css";

function TerrainViewer({
  length,
  width,
  fenceHeight = 2,
  postSpacing = 2.5,
  materialType = "mesh",
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;

    if (!container || length <= 0 || width <= 0) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101820);

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      0.1,
      10000
    );

    const maxDimension = Math.max(length, width);
    camera.far = Math.max(10000, maxDimension * 10);
camera.updateProjectionMatrix();

    camera.position.set(
      maxDimension * 0.9,
      maxDimension * 0.85,
      maxDimension * 1.2
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, fenceHeight / 2, 0);
    controls.maxPolarAngle = Math.PI / 2.05;

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
    directionalLight.position.set(
      maxDimension,
      maxDimension * 2,
      maxDimension
    );
    directionalLight.castShadow = true;
    scene.add(directionalLight);

    // Terreno
    const terrainGeometry = new THREE.BoxGeometry(length, 0.15, width);
    const terrainMaterial = new THREE.MeshStandardMaterial({
      color: 0x527a52,
      roughness: 0.9,
    });

    const terrain = new THREE.Mesh(terrainGeometry, terrainMaterial);
    terrain.position.y = -0.075;
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Cuadrícula
    const divisions = Math.min(
      Math.max(Math.ceil(maxDimension / 2), 10),
      100
    );

    const grid = new THREE.GridHelper(
      maxDimension * 1.5,
      divisions,
      0x6b8294,
      0x344653
    );
    grid.position.y = 0.01;
    scene.add(grid);

    // Límites del terreno
    const halfLength = length / 2;
    const halfWidth = width / 2;

    const corners = [
      new THREE.Vector3(-halfLength, 0.04, -halfWidth),
      new THREE.Vector3(halfLength, 0.04, -halfWidth),
      new THREE.Vector3(halfLength, 0.04, halfWidth),
      new THREE.Vector3(-halfLength, 0.04, halfWidth),
    ];

    const borderGeometry = new THREE.BufferGeometry().setFromPoints(corners);
    const borderMaterial = new THREE.LineBasicMaterial({ color: 0xffffff });
    const border = new THREE.LineLoop(borderGeometry, borderMaterial);
    scene.add(border);

    
    // Materiales del cercado
    const fenceGroup = new THREE.Group();
    scene.add(fenceGroup);

    const postRadius = 0.055;

    const postGeometry = new THREE.CylinderGeometry(
      postRadius,
      postRadius,
      fenceHeight,
      10
    );

    const postMaterial = new THREE.MeshStandardMaterial({
      color: materialType === "wood" ? 0x70452a : 0x9ba7ae,
      metalness: materialType === "wood" ? 0 : 0.65,
      roughness: 0.65,
    });

    const meshMaterial = new THREE.LineBasicMaterial({
      color: 0xc1d0d8,
    });

    const woodMaterial = new THREE.MeshStandardMaterial({
      color: 0x956239,
      roughness: 0.85,
    });

    const stoneMaterial = new THREE.MeshStandardMaterial({
      color: 0x858585,
      roughness: 1,
    });

    const postPositions = new Map();

    const sides = [
      [
        new THREE.Vector3(-halfLength, 0, -halfWidth),
        new THREE.Vector3(halfLength, 0, -halfWidth),
      ],
      [
        new THREE.Vector3(halfLength, 0, -halfWidth),
        new THREE.Vector3(halfLength, 0, halfWidth),
      ],
      [
        new THREE.Vector3(halfLength, 0, halfWidth),
        new THREE.Vector3(-halfLength, 0, halfWidth),
      ],
      [
        new THREE.Vector3(-halfLength, 0, halfWidth),
        new THREE.Vector3(-halfLength, 0, -halfWidth),
      ],
    ];

    sides.forEach(([start, end]) => {
      const distance = start.distanceTo(end);
      const segments = Math.min(
  2000,
  Math.max(1, Math.ceil(distance / postSpacing))
);

      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const x = THREE.MathUtils.lerp(start.x, end.x, t);
        const z = THREE.MathUtils.lerp(start.z, end.z, t);

        const key = `${x.toFixed(4)}_${z.toFixed(4)}`;

        if (!postPositions.has(key)) {
          postPositions.set(key, { x, z });
        }
      }

      if (materialType === "mesh") {
        const vertices = [];
        const horizontalRows = Math.max(2, Math.ceil(fenceHeight / 0.25));

        for (let row = 0; row <= horizontalRows; row++) {
          const y = (fenceHeight * row) / horizontalRows;

          vertices.push(
            start.x, y, start.z,
            end.x, y, end.z
          );
        }

       const verticalSegments = Math.min(
            5000,
            Math.max(1, Math.ceil(distance / 0.2))
          );

        for (let i = 0; i <= verticalSegments; i++) {
          const t = i / verticalSegments;
          const x = THREE.MathUtils.lerp(start.x, end.x, t);
          const z = THREE.MathUtils.lerp(start.z, end.z, t);

          vertices.push(
            x, 0, z,
            x, fenceHeight, z
          );
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(vertices, 3)
        );

        fenceGroup.add(
          new THREE.LineSegments(geometry, meshMaterial)
        );
      }

      if (materialType === "wood") {
        const boardCount = 5;
        const boardHeight = fenceHeight / (boardCount * 1.5);
        const direction = new THREE.Vector3(
          end.x - start.x,
          0,
          end.z - start.z
        );

        const angle = Math.atan2(direction.z, direction.x);
        const boardLength = distance + 0.02;

        for (let i = 0; i < boardCount; i++) {
          const y = (fenceHeight * (i + 0.5)) / boardCount;

          const geometry = new THREE.BoxGeometry(
            boardLength,
            boardHeight,
            0.08
          );

          const board = new THREE.Mesh(geometry, woodMaterial);

          board.position.set(
            (start.x + end.x) / 2,
            y,
            (start.z + end.z) / 2
          );

          board.rotation.y = -angle;
          fenceGroup.add(board);
        }
      }

      if (materialType === "stone") {
        const blockLength = 0.5;
        const blockHeight = 0.3;
        const blockDepth = 0.25;

        const blockCount = Math.min(
          200,
          Math.max(1, Math.ceil(distance / blockLength))
        );

        const rows = Math.min(
          10,
          Math.max(1, Math.ceil(fenceHeight / blockHeight))
        );

        const direction = new THREE.Vector3(
          end.x - start.x,
          0,
          end.z - start.z
        );

        const angle = Math.atan2(direction.z, direction.x);

        for (let row = 0; row < rows; row++) {
          for (let i = 0; i < blockCount; i++) {
            const t = (i + 0.5) / blockCount;

            const x = THREE.MathUtils.lerp(start.x, end.x, t);
            const z = THREE.MathUtils.lerp(start.z, end.z, t);

            const geometry = new THREE.BoxGeometry(
              distance / blockCount - 0.02,
              blockHeight - 0.02,
              blockDepth
            );

            const block = new THREE.Mesh(geometry, stoneMaterial);

            block.position.set(
              x,
              row * blockHeight + blockHeight / 2,
              z
            );

            block.rotation.y = -angle;
            fenceGroup.add(block);
          }
        }
      }
    });

    // Los postes se mantienen para malla y madera.
    // El muro de piedra se representa con bloques.
    if (materialType !== "stone" && postPositions.size > 0) {
  const posts = new THREE.InstancedMesh(
    postGeometry,
    postMaterial,
    postPositions.size
  );

  const dummy = new THREE.Object3D();

  let index = 0;

  postPositions.forEach(({ x, z }) => {
    dummy.position.set(x, fenceHeight / 2, z);
    dummy.updateMatrix();

    posts.setMatrixAt(index, dummy.matrix);

    index++;
  });

  posts.instanceMatrix.needsUpdate = true;
  posts.castShadow = true;

  fenceGroup.add(posts);
}


    // Ajuste de tamaño del visor.
    const resizeObserver = new ResizeObserver(() => {
      const newWidth = container.clientWidth;
      const newHeight = container.clientHeight;

      if (!newWidth || !newHeight) return;

      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    });

    resizeObserver.observe(container);

    let animationFrame;

    const animate = () => {
      animationFrame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      controls.dispose();

      terrainGeometry.dispose();
      terrainMaterial.dispose();
      borderGeometry.dispose();
      borderMaterial.dispose();
      postGeometry.dispose();
      postMaterial.dispose();
      
      meshMaterial.dispose();
      woodMaterial.dispose();
      stoneMaterial.dispose();

      fenceGroup.traverse((object) => {
  if (object.isInstancedMesh) object.dispose();
  if (object.geometry) object.geometry.dispose();
});

      grid.geometry.dispose();
      grid.material.dispose();

      renderer.dispose();

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [length, width, fenceHeight, postSpacing, materialType]);

  return (
    <div className="terrain-viewer">
      <div className="terrain-viewer-header">
        <span>VISTA 3D DEL PROYECTO</span>
        <span>CERCADO PERIMETRAL</span>
      </div>

      <div ref={containerRef} className="terrain-canvas" />

      <div className="terrain-viewer-footer">
        <span>Terreno: {length} × {width} m</span>
        <span>Altura: {fenceHeight} m</span>
        <span>Postes cada máximo {postSpacing} m</span>
      </div>
    </div>
  );
}

export default TerrainViewer;
