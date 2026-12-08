import React, { useEffect, useRef } from 'react';

interface SpherePoint {
  x: number;
  y: number;
  z: number;
  isCyan: boolean;
}

function buildFibonacciSphere(count: number): SpherePoint[] {
  const points: SpherePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    points.push({
      x: Math.cos(theta) * radiusAtY,
      y,
      z: Math.sin(theta) * radiusAtY,
      isCyan: i % 7 === 0,
    });
  }
  return points;
}

const SPHERE_POINTS = buildFibonacciSphere(156);

export const DottedSpherePreloader: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const size = 220;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const sphereRadius = 66;
    const focalLength = 240;
    const tiltX = 0.32;
    const cosTilt = Math.cos(tiltX);
    const sinTilt = Math.sin(tiltX);

    let angleY = 0.6;
    let frameId = 0;
    let lastTime = performance.now();

    const projected: {
      px: number;
      py: number;
      rz: number;
      scale: number;
      isCyan: boolean;
    }[] = new Array(SPHERE_POINTS.length);

    const drawFrame = (now: number) => {
      const deltaSec = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!prefersReducedMotion) {
        angleY += deltaSec * 0.95;
      }

      ctx.clearRect(0, 0, size, size);

      // Subtle atmospheric inner aura
      const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, sphereRadius * 1.45);
      glow.addColorStop(0, 'rgba(244, 190, 44, 0.14)');
      glow.addColorStop(0.55, 'rgba(34, 211, 238, 0.05)');
      glow.addColorStop(1, 'rgba(2, 6, 17, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereRadius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);

      for (let i = 0; i < SPHERE_POINTS.length; i += 1) {
        const pt = SPHERE_POINTS[i];
        // Rotate around Y
        const x1 = pt.x * cosY - pt.z * sinY;
        const z1 = pt.x * sinY + pt.z * cosY;
        // Tilt around X
        const y2 = pt.y * cosTilt - z1 * sinTilt;
        const z2 = pt.y * sinTilt + z1 * cosTilt;

        const worldZ = z2 * sphereRadius;
        const scale = focalLength / (focalLength + worldZ);
        projected[i] = {
          px: cx + x1 * sphereRadius * scale,
          py: cy + y2 * sphereRadius * scale,
          rz: z2,
          scale,
          isCyan: pt.isCyan,
        };
      }

      // Painter's algorithm: far dots first, near dots last
      projected.sort((a, b) => b.rz - a.rz);

      for (let i = 0; i < projected.length; i += 1) {
        const d = projected[i];
        // rz is in [-1, 1] where -1 is closest to viewer, +1 is farthest
        const depthNorm = (1 - d.rz) * 0.5; // 0 = back, 1 = front
        const alpha = 0.12 + depthNorm * 0.88;
        const radius = (0.95 + depthNorm * 1.45) * d.scale;

        ctx.beginPath();
        ctx.arc(d.px, d.py, radius, 0, Math.PI * 2);
        if (d.isCyan && depthNorm > 0.38) {
          ctx.fillStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
        } else if (depthNorm > 0.3) {
          ctx.fillStyle = `rgba(244, 190, 44, ${alpha.toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(148, 163, 184, ${(alpha * 0.7).toFixed(3)})`;
        }
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        frameId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(lastTime);

    return () => {
      if (frameId) {
        cancelAnimationFrame(frameId);
      }
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading DWAYZ Lifestyle"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#020611] bg-[radial-gradient(circle_at_50%_45%,rgba(244,190,44,0.08),#020611_65%)] select-none"
    >
      <canvas
        ref={canvasRef}
        className="h-[220px] w-[220px]"
        aria-hidden="true"
      />
      <p className="mt-2 font-['Orbitron',sans-serif] text-[11px] font-semibold tracking-[0.34em] text-[#F4BE2C]/85 uppercase">
        DWAYZ Lifestyle
      </p>
    </div>
  );
};
