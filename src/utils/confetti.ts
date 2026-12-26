import confetti from 'canvas-confetti';

export function fireCelebration() {
  // Snappy, celebratory high-fps burst
  try {
    confetti({
      particleCount: 70,
      spread: 90,
      origin: { y: 0.65 },
      colors: ['#f59e0b', '#10b981', '#ec4899', '#38bdf8', '#fb923c'],
      ticks: 120,
      zIndex: 9999,
      disableForReducedMotion: true,
    });

    // Side pops after 100ms
    setTimeout(() => {
      confetti({
        particleCount: 35,
        angle: 60,
        spread: 55,
        origin: { x: 0.15, y: 0.7 },
        colors: ['#f59e0b', '#10b981', '#fb923c'],
        zIndex: 9999,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 35,
        angle: 120,
        spread: 55,
        origin: { x: 0.85, y: 0.7 },
        colors: ['#ec4899', '#38bdf8', '#f59e0b'],
        zIndex: 9999,
        disableForReducedMotion: true,
      });
    }, 100);
  } catch {
    // ignore
  }
}
