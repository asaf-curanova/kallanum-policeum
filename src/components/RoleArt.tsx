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

/** Every character has its own poster colour, the same in every theme. */
const ICON_COLOR: Record<IconKey, string> = {
  crown: '#E8960C',
  scroll: '#7A3DB8',
  shield: '#2850D0',
  swords: '#1C9455',
  home: '#0E9AA0',
  mask: '#D8342A',
  star: '#DB4C8E',
  gem: '#0B93C9',
  feather: '#8A6234',
  user: '#56678C',
};

export function roleColor(kind: RoleKind, icon?: IconKey): string {
  if (kind === 'thief') return ICON_COLOR.mask;
  if (kind === 'police') return ICON_COLOR.shield;
  return ICON_COLOR[icon ?? 'user'] ?? ICON_COLOR.user;
}

/** A matchbox-label medallion: the character's icon on a coloured sunburst. */
export function RoleArt({ icon, kind, size = 120 }: { icon: IconKey; kind: RoleKind; size?: number }) {
  const Icon = ICONS[icon] ?? User;
  return (
    <div
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border-pop border-edge text-white"
      style={{ width: size, height: size, background: roleColor(kind, icon) }}
    >
      <div className="sunburst absolute inset-0" />
      {size >= 70 && <div className="absolute inset-[7%] rounded-full border-2 border-dashed border-white/60" />}
      <Icon className="relative" size={size * 0.5} strokeWidth={size >= 70 ? 1.8 : 2.2} style={{ filter: 'drop-shadow(0 2px 0 rgb(0 0 0 / 0.28))' }} />
    </div>
  );
}
