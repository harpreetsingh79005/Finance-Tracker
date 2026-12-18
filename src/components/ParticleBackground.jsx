import { useEffect, useRef } from 'react';

const PARTICLE_COLORS = [
  '129, 140, 248',
  '167, 139, 250',
  '96, 165, 250',
];
const CONNECTION_DISTANCE = 136;
const MOUSE_RADIUS = 128;
const MAX_PARTICLES = 96;

export function ParticleBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mouse = { x: 0, y: 0, active: false };
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let particles = [];
    let animationFrame = 0;
    let reducedMotion = motionPreference.matches;

    const createParticles = () => {
      const count = Math.min(
        MAX_PARTICLES,
        Math.max(32, Math.round((width * height) / 18000))
      );

      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        radius: 1 + Math.random() * 1.25,
        color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
        opacity: 0.38 + Math.random() * 0.3,
      }));
    };

    const draw = (moveParticles) => {
      context.clearRect(0, 0, width, height);

      if (mouse.active) {
        const glow = context.createRadialGradient(
          mouse.x,
          mouse.y,
          0,
          mouse.x,
          mouse.y,
          190
        );
        glow.addColorStop(0, 'rgba(99, 102, 241, 0.075)');
        glow.addColorStop(1, 'rgba(99, 102, 241, 0)');
        context.fillStyle = glow;
        context.fillRect(0, 0, width, height);
      }

      for (let index = 0; index < particles.length; index += 1) {
        const particle = particles[index];
        if (moveParticles) {
          if (mouse.active) {
            const dx = particle.x - mouse.x;
            const dy = particle.y - mouse.y;
            const distance = Math.hypot(dx, dy);
            if (distance > 0 && distance < MOUSE_RADIUS) {
              const force = (1 - distance / MOUSE_RADIUS) * 0.012;
              particle.vx += (dx / distance) * force;
              particle.vy += (dy / distance) * force;
            }
          }

          particle.vx = Math.max(-0.45, Math.min(0.45, particle.vx));
          particle.vy = Math.max(-0.45, Math.min(0.45, particle.vy));
          particle.x += particle.vx;
          particle.y += particle.vy;

          if (particle.x < 0 || particle.x > width) particle.vx *= -1;
          if (particle.y < 0 || particle.y > height) particle.vy *= -1;
          particle.x = Math.max(0, Math.min(width, particle.x));
          particle.y = Math.max(0, Math.min(height, particle.y));
        }

        for (let nextIndex = index + 1; nextIndex < particles.length; nextIndex += 1) {
          const next = particles[nextIndex];
          const distance = Math.hypot(particle.x - next.x, particle.y - next.y);
          if (distance >= CONNECTION_DISTANCE) continue;

          context.beginPath();
          context.moveTo(particle.x, particle.y);
          context.lineTo(next.x, next.y);
          context.strokeStyle = `rgba(129, 140, 248, ${
            (1 - distance / CONNECTION_DISTANCE) * 0.19
          })`;
          context.lineWidth = 0.75;
          context.stroke();
        }

        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(${particle.color}, ${particle.opacity})`;
        context.fill();
      }
    };

    const stopAnimation = () => {
      if (!animationFrame) return;
      window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    };

    const animate = () => {
      animationFrame = 0;
      if (document.hidden || reducedMotion) return;
      draw(true);
      animationFrame = window.requestAnimationFrame(animate);
    };

    const startAnimation = () => {
      if (!document.hidden && !reducedMotion && !animationFrame) {
        animationFrame = window.requestAnimationFrame(animate);
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      createParticles();
      draw(false);
    };

    const handlePointerMove = (event) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      mouse.active = true;
      if (reducedMotion || document.hidden) draw(false);
    };

    const handlePointerLeave = () => {
      mouse.active = false;
      if (reducedMotion || document.hidden) draw(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopAnimation();
      } else {
        draw(false);
        startAnimation();
      }
    };

    const handleMotionChange = (event) => {
      reducedMotion = event.matches;
      stopAnimation();
      draw(false);
      startAnimation();
    };

    resize();
    startAnimation();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionPreference.addEventListener('change', handleMotionChange);

    return () => {
      stopAnimation();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionPreference.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
