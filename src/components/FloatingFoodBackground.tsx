import React, { useMemo } from 'react';
import { 
  UtensilsCrossed, 
  Pizza, 
  Sparkles, 
  Wine, 
  Soup, 
  Cake, 
  Flame, 
  Coffee,
  Heart
} from 'lucide-react';

interface FloatingItem {
  id: number;
  icon: 'utensils' | 'pizza' | 'sparkles' | 'wine' | 'soup' | 'cake' | 'flame' | 'coffee' | 'heart';
  left: string;
  top: string;
  size: number;
  duration: number;
  delay: number;
  opacity: number;
  color: string;
}

export const FloatingFoodBackground: React.FC = () => {
  const items: FloatingItem[] = useMemo(() => [
    { id: 1, icon: 'pizza', left: '7%', top: '16%', size: 32, duration: 9, delay: 0, opacity: 0.22, color: '#f59e0b' },
    { id: 2, icon: 'soup', left: '89%', top: '22%', size: 34, duration: 11, delay: 1, opacity: 0.2, color: '#f97316' },
    { id: 3, icon: 'wine', left: '10%', top: '78%', size: 32, duration: 10, delay: 1.5, opacity: 0.18, color: '#ec4899' },
    { id: 4, icon: 'utensils', left: '86%', top: '72%', size: 30, duration: 12, delay: 2, opacity: 0.2, color: '#eab308' },
    { id: 5, icon: 'flame', left: '20%', top: '42%', size: 28, duration: 8, delay: 0.5, opacity: 0.16, color: '#ef4444' },
    { id: 6, icon: 'cake', left: '80%', top: '45%', size: 30, duration: 10.5, delay: 2.2, opacity: 0.18, color: '#a855f7' },
  ], []);

  const renderIcon = (type: FloatingItem['icon'], size: number, color: string) => {
    const props = { size, style: { color } };
    switch (type) {
      case 'pizza': return <Pizza {...props} />;
      case 'soup': return <Soup {...props} />;
      case 'wine': return <Wine {...props} />;
      case 'utensils': return <UtensilsCrossed {...props} />;
      case 'flame': return <Flame {...props} />;
      case 'cake': return <Cake {...props} />;
      case 'coffee': return <Coffee {...props} />;
      case 'heart': return <Heart {...props} />;
      case 'sparkles':
      default:
        return <Sparkles {...props} />;
    }
  };

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10 bg-slate-950">
      {/* High-efficiency ambient background gradient (single layer, 0ms paint) */}
      <div 
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(circle at 50% 15%, rgba(225, 29, 72, 0.18) 0%, transparent 55%), radial-gradient(circle at 85% 75%, rgba(147, 51, 234, 0.16) 0%, transparent 50%), radial-gradient(circle at 15% 85%, rgba(245, 158, 11, 0.14) 0%, transparent 45%), linear-gradient(180deg, #090a15 0%, #120b1f 50%, #0d0714 100%)'
        }}
      />
      
      {/* Floating appetizing food icons */}
      {items.map((item) => (
        <div
          key={item.id}
          className="absolute will-change-transform pointer-events-none"
          style={{
            left: item.left,
            top: item.top,
            opacity: item.opacity,
            animation: `floatFood ${item.duration}s ease-in-out infinite alternate`,
            animationDelay: `${item.delay}s`,
          }}
        >
          {renderIcon(item.icon, item.size, item.color)}
        </div>
      ))}

      {/* GPU transform animation */}
      <style>{`
        @keyframes floatFood {
          0% {
            transform: translate3d(0, 0, 0) rotate(0deg);
          }
          100% {
            transform: translate3d(0, -22px, 0) rotate(4deg);
          }
        }
        @keyframes boxRattle {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
          25% { transform: translate3d(-2px, 0, 0) rotate(-4deg) scale(1.03); }
          50% { transform: translate3d(2px, 0, 0) rotate(4deg) scale(1.04); }
          75% { transform: translate3d(-1px, 0, 0) rotate(-3deg) scale(1.02); }
        }
        .animate-box-rattle {
          animation: boxRattle 0.25s cubic-bezier(.36,.07,.19,.97) infinite;
        }
      `}</style>
    </div>
  );
};
