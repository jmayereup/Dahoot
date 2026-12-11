import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const PASTEL_COLORS = ['#FFB7B2', '#BFFCC6', '#FFDAC1', '#B5E2FA', '#FFE599', '#C7CEEA'];

function createParticles(count) {
  return Array.from({ length: count }, (_, idx) => {
    const angle = ((idx / count) * 140 - 70) * (Math.PI / 180);
    const speed = 160 + ((idx * 53) % 240);
    const xDrift = Math.sin(angle) * speed * (idx % 2 === 0 ? 1.15 : 0.85);
    const yPeak = -(80 + ((idx * 37) % 130));
    const yFall = 260 + ((idx * 61) % 240);
    const size = 8 + (idx % 5) * 2;
    const rotateEnd = (idx % 2 === 0 ? 1 : -1) * (180 + ((idx * 47) % 360));
    const delay = (idx % 8) * 0.04;
    const color = PASTEL_COLORS[idx % PASTEL_COLORS.length];
    const isCircle = idx % 3 === 0;
    return { id: idx, xDrift, yPeak, yFall, size, rotateEnd, delay, color, isCircle };
  });
}

export function ConfettiBurst({ count = 32 }) {
  const prefersReducedMotion = useReducedMotion();
  const particles = useMemo(() => createParticles(count), [count]);

  if (prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-40 flex justify-center"
    >
      <div className="relative w-0 h-0 top-24">
        {particles.map((p) => (
          <motion.div
            key={p.id}
            initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
            animate={{
              x: [0, p.xDrift * 0.6, p.xDrift],
              y: [0, p.yPeak, p.yFall],
              scale: [0, 1.1, 0.9],
              rotate: [0, p.rotateEnd * 0.5, p.rotateEnd],
              opacity: [1, 1, 0]
            }}
            transition={{
              duration: 1.65,
              delay: p.delay,
              ease: [0.2, 0.8, 0.3, 1]
            }}
            style={{
              position: 'absolute',
              width: p.size,
              height: p.isCircle ? p.size : p.size * 0.6,
              backgroundColor: p.color,
              borderRadius: p.isCircle ? '9999px' : '3px',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.08)'
            }}
          />
        ))}
      </div>
    </div>
  );
}
