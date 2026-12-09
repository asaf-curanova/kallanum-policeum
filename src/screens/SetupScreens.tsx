import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ChevronRight, Play, Trash2, UserPlus } from 'lucide-react';
import { CharacterEditor } from '../components/CharacterEditor';
import { Btn, IconBtn, Panel, Screen, TextInput } from '../components/ui';
import { MAX_PLAYERS, MIN_PLAYERS, validateConfig, validatePlayers } from '../game/engine';
import { sfx } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';

function StepChip({ n }: { n: number }) {
  const { t } = useT();
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="rounded-full border-2 border-edge bg-leaf px-3 py-0.5 font-display text-sm font-bold text-leafink">{t('stepOf', { n, total: 2 })}</span>
      <span className="flex flex-1 gap-1">
        {[1, 2].map((i) => (
          <span key={i} className={`h-2 flex-1 rounded-full border border-edge ${i <= n ? 'bg-leaf' : 'bg-card'}`} />
        ))}
      </span>
    </div>
  );
}

export function PlayerSetup() {
  const { t, it } = useT();
  const go = useStore((s) => s.go);
  const names = useStore((s) => s.setup.names);
  const setNames = useStore((s) => s.setNames);
  // Blank names fall back to "Player N" so a quick start is possible.
  const filled = names.map((n, i) => (n.trim() ? n : t('playerN', { n: i + 1 })));
  const issues = validatePlayers(filled);

  return (
    <Screen
      title={t('players')}
      onBack={() => go('mode')}
      footer={
        <Btn className="w-full" disabled={issues.length > 0} onClick={() => {
            setNames(filled);
            go('characters');
          }}>
          {t('next')} <ChevronRight />
        </Btn>
      }
    >
      <StepChip n={1} />
      <p className="mb-3 text-muted">{t('playersHint', { min: MIN_PLAYERS, max: MAX_PLAYERS })}</p>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {names.map((n, i) => (
            <motion.li
              key={i}
              layout
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex items-center gap-2"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-edge bg-gold font-display font-bold text-goldink">{i + 1}</span>
              <TextInput
                value={n}
                maxLength={20}
                placeholder={t('playerN', { n: i + 1 })}
                aria-label={t('playerN', { n: i + 1 })}
                onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
                enterKeyHint="next"
              />
              <IconBtn
                label={t('remove')}
                disabled={names.length <= MIN_PLAYERS}
                onClick={() => {
                  sfx.remove();
                  setNames(names.filter((_, j) => j !== i));
                }}
                className="text-maroon"
              >
                <Trash2 size={20} />
              </IconBtn>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <Btn
        variant="outline"
        size="md"
        className="mt-4 w-full"
        disabled={names.length >= MAX_PLAYERS}
        onClick={() => {
          sfx.add();
          setNames([...names, '']);
        }}
      >
        <UserPlus size={18} /> {t('addPlayer')} ({names.length}/{MAX_PLAYERS})
      </Btn>
      {issues.length > 0 && (
        <Panel className="mt-4 border-maroon/40">
          <ul className="space-y-1 text-sm text-maroon">
            {issues.map((i) => (
              <li key={i.code} className="flex items-center gap-2">
                <AlertTriangle size={16} /> {it(i)}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </Screen>
  );
}

export function CharacterSetup() {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const { names, config } = useStore((s) => s.setup);
  const setConfig = useStore((s) => s.setConfig);
  const startGame = useStore((s) => s.startGame);
  const ok = validateConfig(config, names.length).length === 0 && validatePlayers(names).length === 0;

  return (
    <Screen
      title={t('characters')}
      onBack={() => go('players')}
      footer={
        <Btn
          className="w-full text-xl"
          disabled={!ok}
          onClick={() => {
            if (startGame()) sfx.paper();
          }}
        >
          <Play /> {t('startGame')}
        </Btn>
      }
    >
      <StepChip n={2} />
      <CharacterEditor config={config} players={names.length} onChange={setConfig} />
    </Screen>
  );
}
