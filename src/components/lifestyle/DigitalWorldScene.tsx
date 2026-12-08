import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  LIFESTYLE_MEDIA,
  LIFESTYLE_ZONES,
  LifestyleZoneId,
  PORTAL_CAMERA,
} from '../../data/lifestyleData';
import { ASSETS } from '../../data/academyData';

interface DigitalWorldSceneProps {
  entered: boolean;
  activeZone: LifestyleZoneId | 'portal';
  scrollProgress: number;
  onSelectZone: (zone: LifestyleZoneId | 'portal') => void;
  onOpenMedia: (mediaId: string) => void;
  onWebGLStatusChange?: (available: boolean) => void;
  onReady?: () => void;
}

// Pre-allocated math helpers outside render loop (zero GC churn)
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 1.35, 0);
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _dummyMatrix = new THREE.Matrix4();
const _dummyQuat = new THREE.Quaternion();
const _dummyPos = new THREE.Vector3();
const _dummyScale = new THREE.Vector3(1, 1, 1);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPlaceholderFrameTexture(
  code: string,
  title: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 640);
    grad.addColorStop(0, '#040914');
    grad.addColorStop(0.55, '#091428');
    grad.addColorStop(1, '#02050B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 640);

    // Architectural diamond wireframe
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, 456, 584);
    ctx.beginPath();
    ctx.arc(256, 270, 108, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.85;
    ctx.fillStyle = accentHex;
    ctx.font = '600 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ZONE ${code}`, 256, 260);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 28px sans-serif';
    ctx.fillText(title.toUpperCase(), 256, 304);

    ctx.globalAlpha = 0.65;
    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 18px sans-serif';
    ctx.fillText('AWAITING PERSONAL PHOTO', 256, 520);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const DigitalWorldScene: React.FC<DigitalWorldSceneProps> = ({
  entered,
  activeZone,
  scrollProgress,
  onSelectZone,
  onOpenMedia,
  onWebGLStatusChange,
  onReady,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Store mutable props in refs so React updates never tear down WebGL
  const stateRef = useRef({
    entered,
    activeZone,
    scrollProgress,
    onSelectZone,
    onOpenMedia,
    onReady,
  });
  stateRef.current = {
    entered,
    activeZone,
    scrollProgress,
    onSelectZone,
    onOpenMedia,
    onReady,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isMobileViewport = window.innerWidth < 768;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      onWebGLStatusChange?.(false);
      stateRef.current.onReady?.();
      return;
    }

    onWebGLStatusChange?.(true);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isMobileViewport ? 1.5 : 2)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020611');
    scene.fog = new THREE.FogExp2('#020611', 0.024);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 140);
    camera.position.set(...PORTAL_CAMERA.position);
    camera.lookAt(...PORTAL_CAMERA.target);

    // Mandatory studio environment reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Cinematic Lighting + Studio Softboxes
    const hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x050914, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    keyLight.position.set(10, 16, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 65;
      keyLight.shadow.camera.left = -18;
      keyLight.shadow.camera.right = 18;
      keyLight.shadow.camera.top = 18;
      keyLight.shadow.camera.bottom = -18;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.95);
    rimLight.position.set(-10, 8, -18);
    scene.add(rimLight);

    const portalPointLight = new THREE.PointLight(0xf4be2c, 3.2, 24, 1.4);
    portalPointLight.position.set(0, 3.2, 1.5);
    scene.add(portalPointLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffe6a3, 2.2, 8, 2.5);
      softbox.position.set(0, 7.5, 4);
      softbox.lookAt(0, 1.5, 0);
      scene.add(softbox);
    }

    // Shared tracked disposable resources
    const disposables: { dispose: () => void }[] = [envTarget];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // Shared PBR materials
    const obsidianMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x060c1a,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 0.65,
        clearcoatRoughness: 0.15,
      })
    );

    const brushedGoldMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6b842,
        metalness: 0.94,
        roughness: 0.17,
        anisotropy: 0.8,
        anisotropyRotation: Math.PI / 4,
      })
    );

    const chromeMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xdbe4f0,
        metalness: 0.96,
        roughness: 0.1,
        clearcoat: 0.4,
      })
    );

    const cyanEmissiveMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.5,
        roughness: 0.25,
        metalness: 0.3,
      })
    );

    const opticalGlassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x99d6ff,
        metalness: 0.05,
        roughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: isSoftwareGl ? 0.28 : 1,
        ior: 1.52,
        thickness: 0.8,
        depthWrite: false,
      })
    );

    const shadowTex = track(createRadialShadowTexture());
    const contactShadowMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );

    // Infinite Horizon Architectural Floor + Subtle Corridor Grid
    const floorGeo = track(new THREE.CircleGeometry(95, 64));
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x030815,
        metalness: 0.68,
        roughness: 0.36,
      })
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const gridHelper = new THREE.GridHelper(90, 45, 0xd99b13, 0x0e2142);
    gridHelper.position.y = 0.025;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.28;
    scene.add(gridHelper);

    // Texture loader
    const textureLoader = new THREE.TextureLoader();
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // ========================================================
    // 1. CENTRAL DIMENSIONAL GATEWAY PORTAL (Composite 7-part Group)
    // ========================================================
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0, 0, 0);

    // Part 1: Contact Shadow Disc
    const portalShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(11, 11)),
      contactShadowMat
    );
    portalShadow.rotation.x = -Math.PI / 2;
    portalShadow.position.y = 0.015;
    portalGroup.add(portalShadow);

    // Part 2-4: 3-tier Stepped Obsidian & Gold Plinth
    const plinthBase = new THREE.Mesh(
      track(new THREE.CylinderGeometry(3.8, 4.3, 0.24, 48)),
      obsidianMat
    );
    plinthBase.position.y = 0.12;
    plinthBase.receiveShadow = !isSoftwareGl;
    portalGroup.add(plinthBase);

    const plinthGoldTrim = new THREE.Mesh(
      track(new THREE.TorusGeometry(3.75, 0.045, 16, 64)),
      brushedGoldMat
    );
    plinthGoldTrim.rotation.x = Math.PI / 2;
    plinthGoldTrim.position.y = 0.25;
    portalGroup.add(plinthGoldTrim);

    const plinthInnerStep = new THREE.Mesh(
      track(new THREE.CylinderGeometry(2.6, 2.9, 0.16, 48)),
      obsidianMat
    );
    plinthInnerStep.position.y = 0.32;
    portalGroup.add(plinthInnerStep);

    // Part 5: Outer Brushed Champagne Gold Gateway Ring
    const outerPortalRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(2.65, 0.11, 24, 96)),
      brushedGoldMat
    );
    outerPortalRing.position.set(0, 3.15, 0);
    outerPortalRing.castShadow = !isSoftwareGl;
    portalGroup.add(outerPortalRing);

    // Part 6: Counter-Rotating Chrome Gyroscope Ring
    const innerChromeRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(2.22, 0.055, 20, 84)),
      chromeMat
    );
    innerChromeRing.position.set(0, 3.15, 0);
    portalGroup.add(innerChromeRing);

    // Part 7: Thin Cyan Energy Filament Ring
    const cyanFilamentRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.94, 0.02, 12, 72)),
      cyanEmissiveMat
    );
    cyanFilamentRing.position.set(0, 3.15, 0);
    portalGroup.add(cyanFilamentRing);

    // Part 8: Optical Transmissive Portal Lens
    const portalLens = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.9, 48)),
      opticalGlassMat
    );
    portalLens.position.set(0, 3.15, 0);
    portalLens.renderOrder = 2;
    portalGroup.add(portalLens);

    // Part 9: Central Suspended DWAYZ Brand Crest Medallion
    const crestGroup = new THREE.Group();
    crestGroup.position.set(0, 3.15, 0.12);
    const crestBacking = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 32)),
      brushedGoldMat
    );
    crestBacking.rotation.x = Math.PI / 2;
    crestGroup.add(crestBacking);

    const logoTex = track(textureLoader.load(ASSETS.logo));
    logoTex.colorSpace = THREE.SRGBColorSpace;
    logoTex.anisotropy = maxAnisotropy;
    const logoFaceMat = track(
      new THREE.MeshStandardMaterial({
        map: logoTex,
        roughness: 0.3,
        metalness: 0.25,
      })
    );
    const crestFace = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.62, 32)),
      logoFaceMat
    );
    crestFace.position.z = 0.045;
    crestGroup.add(crestFace);
    portalGroup.add(crestGroup);

    // Part 10: Flanking Beveled Monolith Fins
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.45, 0);
    finShape.lineTo(0.18, 4.4);
    finShape.lineTo(-0.1, 4.1);
    finShape.closePath();

    const finGeo = track(
      new THREE.ExtrudeGeometry(finShape, {
        depth: 0.28,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      })
    );
    [-3.6, 3.25].forEach((xPos, idx) => {
      const fin = new THREE.Mesh(finGeo, obsidianMat);
      fin.position.set(xPos, 0.24, -0.14);
      if (idx === 1) fin.scale.x = -1;
      fin.castShadow = !isSoftwareGl;
      portalGroup.add(fin);
    });

    scene.add(portalGroup);

    // ========================================================
    // 2. INSTANCED CORRIDOR LIGHT PYLONS (InstancedMesh)
    // ========================================================
    const pylonCount = 24;
    const pylonGeo = track(new THREE.CylinderGeometry(0.05, 0.09, 1.35, 12));
    const pylonInstanced = new THREE.InstancedMesh(pylonGeo, chromeMat, pylonCount);
    const pylonColor = new THREE.Color();

    for (let i = 0; i < pylonCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const z = 3.5 - row * 3.1;
      const x = side * (4.4 + (row % 2) * 0.65);
      const scaleY = 0.85 + (row % 3) * 0.14;
      _dummyPos.set(x, (1.35 * scaleY) / 2, z);
      _dummyQuat.identity();
      _dummyScale.set(1, scaleY, 1);
      _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
      pylonInstanced.setMatrixAt(i, _dummyMatrix);
      pylonColor.setHex(row % 3 === 0 ? 0xf4be2c : 0x94a3b8);
      pylonInstanced.setColorAt(i, pylonColor);
    }
    pylonInstanced.instanceMatrix.needsUpdate = true;
    if (pylonInstanced.instanceColor) pylonInstanced.instanceColor.needsUpdate = true;
    pylonInstanced.computeBoundingSphere();
    scene.add(pylonInstanced);

    // ========================================================
    // 3. SIX ARCHITECTURAL LIFESTYLE ZONE PAVILIONS & FLOATING FRAMES
    // ========================================================
    const interactiveMeshes: THREE.Object3D[] = [];
    const animatedRings: { mesh: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[] = [];
    const floatingFrames: { group: THREE.Group; baseY: number; phase: number }[] = [];

    LIFESTYLE_ZONES.forEach((zone, idx) => {
      const pavilion = new THREE.Group();
      pavilion.position.set(...zone.worldAnchor);

      const zoneAccent = new THREE.Color(zone.accentHex);
      const zoneAccentMat = track(
        new THREE.MeshStandardMaterial({
          color: zoneAccent,
          emissive: zoneAccent,
          emissiveIntensity: 0.75,
          metalness: 0.6,
          roughness: 0.25,
        })
      );

      // Platform shadow
      const pShadow = new THREE.Mesh(
        track(new THREE.PlaneGeometry(6.5, 6.5)),
        contactShadowMat
      );
      pShadow.rotation.x = -Math.PI / 2;
      pShadow.position.y = -zone.worldAnchor[1] + 0.02;
      pavilion.add(pShadow);

      // Stepped floating platform
      const platBase = new THREE.Mesh(
        track(new THREE.CylinderGeometry(2.3, 2.6, 0.22, 36)),
        obsidianMat
      );
      platBase.position.y = 0.11;
      pavilion.add(platBase);

      const platRim = new THREE.Mesh(
        track(new THREE.TorusGeometry(2.32, 0.035, 12, 56)),
        zoneAccentMat
      );
      platRim.rotation.x = Math.PI / 2;
      platRim.position.y = 0.22;
      pavilion.add(platRim);

      // Suspended Glass Monolith Wing
      const glassWing = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.4, 2.9, 0.08)),
        opticalGlassMat
      );
      glassWing.position.set(idx % 2 === 0 ? -0.9 : 0.9, 1.8, -0.7);
      glassWing.rotation.y = idx % 2 === 0 ? 0.25 : -0.25;
      glassWing.renderOrder = 2;
      pavilion.add(glassWing);

      // Orbiting Zone Ring Crown
      const crownRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.55, 0.025, 12, 64)),
        brushedGoldMat
      );
      crownRing.position.set(0, 2.9, 0);
      crownRing.rotation.x = Math.PI / 2.4;
      pavilion.add(crownRing);
      animatedRings.push({ mesh: crownRing, speed: 0.35 + idx * 0.06, axis: 'z' });

      // Lead Interactive 3D Floating Photo Frame
      const zoneLeadMedia =
        LIFESTYLE_MEDIA.find((m) => m.zoneId === zone.id && !m.isPlaceholder) ||
        LIFESTYLE_MEDIA.find((m) => m.zoneId === zone.id);

      if (zoneLeadMedia) {
        const frameGroup = new THREE.Group();
        const baseY = 1.65;
        frameGroup.position.set(0, baseY, 0.35);
        frameGroup.rotation.y = idx % 2 === 0 ? 0.22 : -0.22;

        // Outer metallic gold housing
        const housing = new THREE.Mesh(
          track(new THREE.BoxGeometry(1.48, 1.88, 0.08)),
          brushedGoldMat
        );
        frameGroup.add(housing);

        // Inner recessed obsidian bezel
        const bezel = new THREE.Mesh(
          track(new THREE.BoxGeometry(1.38, 1.78, 0.09)),
          obsidianMat
        );
        frameGroup.add(bezel);

        // Front photo plane
        let photoTex: THREE.Texture;
        if (!zoneLeadMedia.isPlaceholder && zoneLeadMedia.src) {
          photoTex = track(textureLoader.load(zoneLeadMedia.src));
          photoTex.colorSpace = THREE.SRGBColorSpace;
          photoTex.anisotropy = maxAnisotropy;
        } else {
          photoTex = track(
            createPlaceholderFrameTexture(zone.code, zone.name, zone.accentHex)
          );
        }

        const photoPlaneMat = track(
          new THREE.MeshStandardMaterial({
            map: photoTex,
            roughness: 0.32,
            metalness: 0.08,
          })
        );
        const photoPlane = new THREE.Mesh(
          track(new THREE.PlaneGeometry(1.26, 1.66)),
          photoPlaneMat
        );
        photoPlane.position.z = 0.052;
        photoPlane.layers.enable(1);
        photoPlane.userData = {
          zoneId: zone.id,
          mediaId: zoneLeadMedia.id,
        };
        interactiveMeshes.push(photoPlane);
        frameGroup.add(photoPlane);

        pavilion.add(frameGroup);
        floatingFrames.push({
          group: frameGroup,
          baseY,
          phase: idx * 1.15,
        });
      }

      scene.add(pavilion);
    });

    // ========================================================
    // 4. ATMOSPHERIC PARTICLE FIELD (Responsive density)
    // ========================================================
    const particleCount = isMobileViewport ? 160 : 440;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const goldColor = new THREE.Color(0xf4be2c);
    const cyanColor = new THREE.Color(0x22d3ee);

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 42;
      positions[i * 3 + 1] = 0.4 + Math.random() * 11;
      positions[i * 3 + 2] = 10 - Math.random() * 48;

      const c = i % 4 === 0 ? cyanColor : goldColor;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const particleGeo = track(new THREE.BufferGeometry());
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const particleMat = track(
      new THREE.PointsMaterial({
        size: isMobileViewport ? 0.09 : 0.075,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ========================================================
    // 5. POINTER PARALLAX, RAYCASTING & CONTEXT LOSS SAFETY
    // ========================================================
    let pointerX = 0;
    let pointerY = 0;
    let lastHoverCheck = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerX = nx;
      pointerY = ny;

      const now = performance.now();
      if (now - lastHoverCheck < 60) return;
      lastHoverCheck = now;

      _pointerNdc.set(nx, ny);
      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(interactiveMeshes, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default';
    };

    const handleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0) {
        const { zoneId, mediaId } = hits[0].object.userData as {
          zoneId?: LifestyleZoneId;
          mediaId?: string;
        };
        if (zoneId && zoneId !== stateRef.current.activeZone) {
          stateRef.current.onSelectZone(zoneId);
        } else if (mediaId) {
          stateRef.current.onOpenMedia(mediaId);
        }
      }
    };

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setWebglUnavailable(true);
      onWebGLStatusChange?.(false);
    };

    const handleContextRestored = () => {
      setWebglUnavailable(false);
      onWebGLStatusChange?.(true);
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('click', handleClick);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    window.addEventListener('resize', handleResize);

    // ========================================================
    // 6. ANIMATION LOOP (Software-WebGL paced via afterDraw)
    // ========================================================
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let firstFrameSignaled = false;

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const {
        entered: isEntered,
        activeZone: currentZone,
        scrollProgress: scrollVal,
      } = stateRef.current;

      // Animate gateway rings & floating frames unless reduced motion is set
      if (!prefersReducedMotion) {
        outerPortalRing.rotation.z = elapsed * 0.14;
        innerChromeRing.rotation.y = elapsed * 0.28;
        innerChromeRing.rotation.x = Math.sin(elapsed * 0.4) * 0.18;
        cyanFilamentRing.rotation.z = -elapsed * 0.35;
        crestGroup.position.y = 3.15 + Math.sin(elapsed * 1.1) * 0.08;
        particles.rotation.y = elapsed * 0.025;

        for (let i = 0; i < animatedRings.length; i++) {
          const item = animatedRings[i];
          item.mesh.rotation[item.axis] = elapsed * item.speed;
        }

        for (let i = 0; i < floatingFrames.length; i++) {
          const f = floatingFrames[i];
          f.group.position.y = f.baseY + Math.sin(elapsed * 1.15 + f.phase) * 0.09;
        }
      }

      // Compute smooth camera target based on active zone + scroll offset
      if (!isEntered || currentZone === 'portal') {
        const scrollShift = isEntered ? scrollVal * 10 : 0;
        _targetCamPos.set(
          PORTAL_CAMERA.position[0] + pointerX * 0.55,
          PORTAL_CAMERA.position[1] + pointerY * 0.25,
          PORTAL_CAMERA.position[2] - scrollShift
        );
        _targetLookAt.set(
          PORTAL_CAMERA.target[0] + pointerX * 0.25,
          PORTAL_CAMERA.target[1],
          PORTAL_CAMERA.target[2] - scrollShift * 0.6
        );
      } else {
        const zoneCfg =
          LIFESTYLE_ZONES.find((z) => z.id === currentZone) ?? LIFESTYLE_ZONES[0];
        _targetCamPos.set(
          zoneCfg.cameraPos[0] + pointerX * 0.45,
          zoneCfg.cameraPos[1] + pointerY * 0.22 - scrollVal * 0.35,
          zoneCfg.cameraPos[2] - scrollVal * 1.6
        );
        _targetLookAt.set(
          zoneCfg.cameraTarget[0] + pointerX * 0.18,
          zoneCfg.cameraTarget[1],
          zoneCfg.cameraTarget[2]
        );
      }

      const dampFactor = prefersReducedMotion ? 12 : 3.4;
      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        _targetCamPos.x,
        dampFactor,
        delta
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        _targetCamPos.y,
        dampFactor,
        delta
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        _targetCamPos.z,
        dampFactor,
        delta
      );

      _currentLookAt.x = THREE.MathUtils.damp(
        _currentLookAt.x,
        _targetLookAt.x,
        dampFactor,
        delta
      );
      _currentLookAt.y = THREE.MathUtils.damp(
        _currentLookAt.y,
        _targetLookAt.y,
        dampFactor,
        delta
      );
      _currentLookAt.z = THREE.MathUtils.damp(
        _currentLookAt.z,
        _targetLookAt.z,
        dampFactor,
        delta
      );
      camera.lookAt(_currentLookAt);

      renderer.render(scene, camera);

      if (!firstFrameSignaled) {
        firstFrameSignaled = true;
        stateRef.current.onReady?.();
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('click', handleClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('resize', handleResize);
      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // Ignore disposal errors
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onWebGLStatusChange]);

  if (webglUnavailable) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden bg-[radial-gradient(circle_at_50%_38%,rgba(244,190,44,0.16),rgba(6,16,38,0.92)_46%,#020611_85%)]"
      >
        <div className="absolute top-1/2 left-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#F4BE2C]/25" />
        <div className="absolute top-1/2 left-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#22D3EE]/20" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label="Interactive 3D Digital World Backdrop"
      className="fixed inset-0 z-0 h-full w-full select-none"
    />
  );
};
