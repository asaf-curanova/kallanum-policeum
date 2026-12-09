import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import type { DealtCharacter } from '../game/types';
import { useT } from '../lib/useT';
import { RoleArt, roleColor } from './RoleArt';

/** The face-down side of a chit: striped back with a big question mark. */
export function FoldedFace({ label, sub, small }: { label?: ReactNode; sub?: ReactNode; small?: boolean }) {
  return (
    <div className="chit-back relative h-full w-full overflow-hidden rounded-[18px] border-pop border-edge">
      <div className={`pointer-events-none absolute rounded-[12px] border-card/90 ${small ? 'inset-[3px] border' : 'inset-[7px] border-2'}`} />
      <span
        className={`absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 font-hand font-bold leading-none text-maroon ${small ? 'text-3xl' : 'text-8xl'}`}
      >
        ?
      </span>
      {(label || sub) && (
        <div className={`absolute rounded-xl border-pop border-edge bg-card text-center ${small ? 'inset-x-1 bottom-1 px-1 py-0.5' : 'inset-x-3 bottom-3 px-3 py-2'}`}>
          {label && <div className={`truncate font-display font-bold leading-tight ${small ? 'text-sm' : 'text-2xl'}`}>{label}</div>}
          {sub && <div className="mt-0.5 text-sm text-muted">{sub}</div>}
        </div>
      )}
    </div>
  );
}

export function CharacterFace({ character, points = true, small }: { character: DealtCharacter; points?: boolean; small?: boolean }) {
  const { cn, lang } = useT();
  const other = lang === 'ml' ? character.nameEn : character.nameMl;
  const color = roleColor(character.kind, character.icon);
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[18px] border-pop border-edge bg-card px-2">
      {/* coloured header band */}
      <div className="absolute inset-x-0 top-0 h-[34%]" style={{ background: color }}>
        <div className="sunburst absolute inset-0 opacity-60" />
      </div>
      <div className={`pointer-events-none absolute rounded-[12px] border-white/70 ${small ? 'inset-[3px] border' : 'inset-[7px] border-2'}`} />
      <div className="relative rounded-full bg-card p-1">
        <RoleArt icon={character.icon} kind={character.kind} size={small ? 44 : 132} />
      </div>
      <div className={`relative mt-1 text-center font-display font-extrabold leading-tight ${small ? 'text-sm' : 'mt-2 text-4xl'}`}>{cn(character)}</div>
      {!small && other && other !== cn(character) && <div className="relative text-lg text-muted">{other}</div>}
      {points && (
        <div
          className={`relative mt-1 rounded-full border-edge bg-gold font-display font-bold text-goldink ${small ? 'border px-2 text-xs' : 'border-2 px-4 text-xl'}`}
        >
          {character.points}
        </div>
      )}
    </div>
  );
}

/**
 * Flippable chit. The character face is only rendered while `revealed` is true,
 * so the secret role never sits hidden in the DOM.
 */
export function Chit({
  revealed,
  character,
  front,
  onClick,
  className = '',
  small,
}: {
  revealed: boolean;
  character: DealtCharacter | null;
  front: ReactNode;
  onClick?: () => void;
  className?: string;
  small?: boolean;
}) {
  return (
    <div className={`relative [perspective:1200px] ${className}`} onClick={onClick}>
      <motion.div
        className="preserve-3d relative h-full w-full"
        initial={false}
        animate={{ rotateY: revealed ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 140, damping: 16 }}
      >
        <div className={`backface-hidden absolute inset-0 rounded-[18px] ${small ? 'shadow-paper' : 'shadow-lift'}`}>{front}</div>
        <div className={`backface-hidden absolute inset-0 rounded-[18px] [transform:rotateY(180deg)] ${small ? 'shadow-paper' : 'shadow-lift'}`}>
          {revealed && character ? <CharacterFace character={character} small={small} /> : <div className="h-full w-full rounded-[18px] border-pop border-edge bg-card" />}
        </div>
      </motion.div>
    </div>
  );
}
