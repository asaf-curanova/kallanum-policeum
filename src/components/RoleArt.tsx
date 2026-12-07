import { Crown, Feather, Gem, Home, ScrollText, Shield, Star, Swords, User, VenetianMask, type LucideIcon } from 'lucide-react';
import type { IconKey, RoleKind } from '../game/types';

export const ICONS: Record<IconKey, LucideIcon> = {
  crown: Crown,
  scroll: ScrollText,
  shield: Shield,
  swords: Swords,
  home: Home,
  mask: VenetianMask,
  star: Star,
  gem: Gem,
  feather: Feather,
  user: User,
};

export function kindColor(kind: RoleKind, icon?: IconKey) {
  if (kind === 'thief') return 'text-maroon border-maroon/60 bg-maroon/10';
  if (kind === 'police') return 'text-leaf border-leaf/60 bg-leaf/10';
  if (icon === 'crown' || icon === 'gem') return 'text-gold border-gold/60 bg-gold/10';
  return 'text-ink/80 border-ink/30 bg-ink/5';
}

/** A rubber-stamp style medallion with the character's icon. */
export function RoleArt({ icon, kind, size = 120 }: { icon: IconKey; kind: RoleKind; size?: number }) {
  const Icon = ICONS[icon] ?? User;
  return (
    <div
      className={`relative flex items-center justify-center rounded-full border-[3px] ${kindColor(kind, icon)}`}
      style={{ width: size, height: size }}
    >
      <div className="absolute inset-[6px] rounded-full border border-dashed border-current opacity-50" />
      <Icon size={size * 0.48} strokeWidth={1.6} />
    </div>
  );
}
