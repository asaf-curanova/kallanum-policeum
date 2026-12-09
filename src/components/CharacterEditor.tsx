import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, ChevronDown, Plus, RotateCcw, Trash2, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { BASE_CHARACTERS, cardCount, DEFAULT_RULES, fitCharacters, MAX_PLAYERS, uid, validateConfig } from '../game/engine';
import { ICON_KEYS, type Character, type GameConfig, type RoleKind } from '../game/types';
import { useT } from '../lib/useT';
import { ICONS, RoleArt } from './RoleArt';
import { Btn, NumberInput, Panel, Segmented, Stepper, TextInput } from './ui';

export function CharacterEditor({
  config,
  players,
  onChange,
  readOnly,
}: {
  config: GameConfig;
  players: number;
  onChange: (c: GameConfig) => void;
  readOnly?: boolean;
}) {
  const { t, cn, it } = useT();
  const [open, setOpen] = useState<string | null>(null);
  const issues = validateConfig(config, players);
  const cards = cardCount(config.characters);

  const setChars = (characters: Character[]) => onChange({ ...config, characters });
  const update = (id: string, patch: Partial<Character>) =>
    setChars(config.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold">{t('characters')}</h2>
            <p className="text-sm text-muted">{t('charactersSub')}</p>
          </div>
        </div>
        <div
          className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 font-display font-semibold ${
            issues.length ? 'bg-maroon/10 text-maroon' : 'bg-leaf/10 text-leaf'
          }`}
        >
          {issues.length ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          {t('cardsVsPlayers', { cards, players })}
        </div>

        <ul className="mt-3 divide-y divide-line/60">
          {config.characters.map((c) => (
            <li key={c.id} className={`py-2 ${c.count === 0 ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-2">
                <button
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  onClick={() => !readOnly && setOpen(open === c.id ? null : c.id)}
                  aria-expanded={open === c.id}
                >
                  <RoleArt icon={c.icon} kind={c.kind} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-lg font-bold leading-tight">{cn(c) || '—'}</span>
                    <span className="block text-xs text-muted">
                      {c.points} {t('points')}
                    </span>
                  </span>
                  {!readOnly && <ChevronDown size={18} className={`shrink-0 text-muted transition ${open === c.id ? 'rotate-180' : ''}`} />}
                </button>
                <Stepper
                  label={t('count')}
                  value={c.count}
                  min={0}
                  max={MAX_PLAYERS}
                  disabled={readOnly}
                  onChange={(n) => update(c.id, { count: n })}
                />
              </div>
              <AnimatePresence initial={false}>
                {open === c.id && !readOnly && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-3 pb-2 pt-3">
                      <label className="block text-sm text-muted">
                        {t('nameEnglish')}
                        <TextInput value={c.nameEn} maxLength={20} onChange={(e) => update(c.id, { nameEn: e.target.value })} />
                      </label>
                      <label className="block text-sm text-muted">
                        {t('nameMalayalam')}
                        <TextInput value={c.nameMl} maxLength={20} onChange={(e) => update(c.id, { nameMl: e.target.value })} />
                      </label>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted">{t('points')}</span>
                        <NumberInput label={t('points')} value={c.points} onChange={(n) => update(c.id, { points: n })} />
                      </div>
                      <div>
                        <span className="text-sm text-muted">{t('role')}</span>
                        <Segmented<RoleKind>
                          value={c.kind}
                          onChange={(kind) => update(c.id, { kind })}
                          options={[
                            { value: 'normal', label: t('kindNormal') },
                            { value: 'police', label: t('kindPolice').split(' (')[0] },
                            { value: 'thief', label: t('kindThief').split(' (')[0] },
                          ]}
                        />
                      </div>
                      <div>
                        <span className="text-sm text-muted">{t('icon')}</span>
                        <div className="mt-1 grid grid-cols-5 gap-2">
                          {ICON_KEYS.map((k) => {
                            const I = ICONS[k];
                            return (
                              <button
                                key={k}
                                aria-label={k}
                                onClick={() => update(c.id, { icon: k })}
                                className={`flex h-11 items-center justify-center rounded-xl border ${
                                  c.icon === k ? 'border-edge bg-leaf text-leafink' : 'border-line text-muted'
                                }`}
                              >
                                <I size={20} />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <Btn
                        variant="ghost"
                        size="md"
                        className="w-full text-maroon"
                        onClick={() => {
                          setChars(config.characters.filter((x) => x.id !== c.id));
                          setOpen(null);
                        }}
                      >
                        <Trash2 size={18} /> {t('remove')}
                      </Btn>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          ))}
        </ul>

        {!readOnly && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Btn
              variant="outline"
              size="md"
              onClick={() => {
                const id = uid('c');
                const chars = [...config.characters];
                const thiefIdx = chars.findIndex((x) => x.kind === 'thief');
                const nc: Character = { id, nameEn: 'New', nameMl: '', points: 200, kind: 'normal', count: 0, icon: 'star' };
                chars.splice(thiefIdx >= 0 ? thiefIdx : chars.length, 0, nc);
                setChars(chars);
                setOpen(id);
              }}
            >
              <Plus size={18} /> {t('addCharacter')}
            </Btn>
            <Btn variant="outline" size="md" onClick={() => setChars(fitCharacters(config.characters, players))}>
              <Wand2 size={18} /> {t('autoFit')}
            </Btn>
            <Btn
              variant="ghost"
              size="md"
              className="col-span-2"
              onClick={() => onChange({ ...config, characters: fitCharacters(BASE_CHARACTERS.map((c) => ({ ...c })), players), rules: { ...DEFAULT_RULES } })}
            >
              <RotateCcw size={16} /> {t('resetDefaults')}
            </Btn>
          </div>
        )}
      </Panel>

      <Panel>
        <h2 className="font-display text-xl font-bold">{t('scoringRules')}</h2>
        <p className="mt-1 text-sm text-muted">{t('ruleOthers')}</p>
        <div className="mt-3 space-y-3">
          {(
            [
              ['thiefPointsWhenCaught', t('ruleThiefCaught')],
              ['policeWrongPoints', t('rulePoliceWrong')],
              ['thiefBonusOnEscape', t('ruleThiefBonus')],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <span className="text-[15px] leading-tight">{label}</span>
              {readOnly ? (
                <span className="font-display text-lg font-bold">{config.rules[k]}</span>
              ) : (
                <NumberInput label={label} value={config.rules[k]} onChange={(n) => onChange({ ...config, rules: { ...config.rules, [k]: n } })} />
              )}
            </div>
          ))}
          <div>
            <span className="text-[15px]">{t('roundsLimit')}</span>
            <div className="mt-1">
              {readOnly ? (
                <span className="font-display text-lg font-bold">{config.roundsLimit || t('unlimited')}</span>
              ) : (
                <Segmented<number>
                  value={config.roundsLimit}
                  onChange={(roundsLimit) => onChange({ ...config, roundsLimit })}
                  options={[
                    { value: 0, label: '∞' },
                    { value: 3, label: '3' },
                    { value: 5, label: '5' },
                    { value: 10, label: '10' },
                    { value: 20, label: '20' },
                  ]}
                />
              )}
            </div>
          </div>
        </div>
      </Panel>

      {issues.length > 0 && (
        <Panel className="border-maroon/40">
          <h3 className="flex items-center gap-2 font-display font-bold text-maroon">
            <AlertTriangle size={18} /> {t('fixIssues')}
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {issues.map((i) => (
              <li key={i.code}>{it(i)}</li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
