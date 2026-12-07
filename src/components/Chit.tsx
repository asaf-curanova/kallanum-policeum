import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import type { DealtCharacter } from '../game/types';
import { useT } from '../lib/useT';
import { RoleArt } from './RoleArt';

/** The folded-paper face of a chit. */
export function FoldedFace({ label, sub, small }: { label?: ReactNode; sub?: ReactNode; small?: boolean }) {
  return (
    <div className="paper-tex relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[18px] border border-line bg-card">
      {/* fold creases */}
      <div className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-line/80 shadow-[0_1px_0_rgb(255_255_255_/_0.6)]" />
      <div className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-line/80 shadow-[0_1px_0_rgb(255_255_255_/_0.6)]" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-line/60" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-ink/[0.03] to-transparent" />
      {/* dog-eared corner */}
      <div
        className="absolute right-0 top-0 bg-paper2"
        style={{ width: small ? 18 : 34, height: small ? 18 : 34, clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }}
      />
      <div className="absolute right-0 top-0 bg-paper" style={{ width: small ? 18 : 34, height: small ? 18 : 34, clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }} />
      <span className={`relative font-hand font-bold text-maroon/80 ${small ? 'text-3xl' : 'text-7xl'}`}>?</span>
      {label && <div className={`relative mt-1 px-2 text-center font-display font-bold ${small ? 'text-sm' : 'text-xl'}`}>{label}</div>}
      {sub && <div className="relative mt-1 px-3 text-center text-sm text-muted">{sub}</div>}
    </div>
  );
}

export function CharacterFace({ character, points = true, small }: { character: DealtCharacter; points?: boolean; small?: boolean }) {
  const { cn, lang } = useT();
  const other = lang === 'ml' ? character.nameEn : character.nameMl;
  return (
    <div className="paper-tex relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[18px] border border-line bg-card px-2">
      <div className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-line/50" />
      <div className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-line/50" />
      <RoleArt icon={character.icon} kind={character.kind} size={small ? 46 : 128} />
      <div className={`relative mt-2 text-center font-display font-extrabold leading-tight ${small ? 'text-sm' : 'text-4xl'}`}>{cn(character)}</div>
      {!small && other && other !== cn(character) && <div className="relative text-lg text-muted">{other}</div>}
      {points && (
        <div className={`relative mt-1 rounded-full bg-ink/5 px-3 font-display font-bold text-muted ${small ? 'text-xs' : 'text-xl'}`}>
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
        transition={{ type: 'spring', stiffness: 140, damping: 18 }}
      >
        <div className={`backface-hidden absolute inset-0 rounded-[18px] ${small ? 'shadow-paper' : 'shadow-lift'}`}>{front}</div>
        <div className={`backface-hidden absolute inset-0 rounded-[18px] [transform:rotateY(180deg)] ${small ? 'shadow-paper' : 'shadow-lift'}`}>
          {revealed && character ? <CharacterFace character={character} small={small} /> : <div className="h-full w-full rounded-[18px] bg-card" />}
        </div>
      </motion.div>
    </div>
  );
}
