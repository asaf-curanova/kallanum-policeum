import { Crown, Trash2, Wifi } from 'lucide-react';
import { useState } from 'react';
import { Btn, Confirm, Panel, Screen, Segmented, Toggle } from '../components/ui';
import { useT } from '../lib/useT';
import { useStore, type Theme } from '../store/store';
import type { Lang } from '../lib/i18n';

export function SettingsScreen() {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const clearData = useStore((s) => s.clearData);
  const [confirm, setConfirm] = useState(false);

  return (
    <Screen title={t('settings')} onBack={() => go('menu')}>
      <div className="space-y-4">
        <Panel>
          <h2 className="mb-2 font-display text-lg font-bold">{t('language')}</h2>
          <Segmented<Lang>
            value={settings.lang}
            onChange={(lang) => update({ lang })}
            options={[
              { value: 'en', label: 'English' },
              { value: 'ml', label: 'മലയാളം' },
            ]}
          />
        </Panel>
        <Panel>
          <h2 className="mb-2 font-display text-lg font-bold">{t('theme')}</h2>
          <Segmented<Theme>
            value={settings.theme}
            onChange={(theme) => update({ theme })}
            options={[
              { value: 'carnival', label: t('themeCarnival') },
              { value: 'midnight', label: t('themeMidnight') },
              { value: 'classic', label: t('themeClassic') },
            ]}
          />
        </Panel>
        <Panel className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-bold">{t('sound')}</span>
            <Toggle label={t('sound')} checked={settings.sound} onChange={(sound) => update({ sound })} />
          </div>
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-bold">{t('vibration')}</span>
            <Toggle label={t('vibration')} checked={settings.vibration} onChange={(vibration) => update({ vibration })} />
          </div>
        </Panel>
        <Panel>
          <h2 className="font-display text-lg font-bold">{t('privacyCountdown')}</h2>
          <p className="mb-2 text-sm text-muted">{t('privacyCountdownSub')}</p>
          <Segmented<number>
            value={settings.privacySeconds}
            onChange={(privacySeconds) => update({ privacySeconds })}
            options={[
              { value: 0, label: t('off') },
              { value: 3, label: t('seconds', { n: 3 }) },
              { value: 5, label: t('seconds', { n: 5 }) },
              { value: 10, label: t('seconds', { n: 10 }) },
            ]}
          />
        </Panel>
        <Btn variant="ghost" size="md" className="w-full text-maroon" onClick={() => setConfirm(true)}>
          <Trash2 size={18} /> {t('clearData')}
        </Btn>
        <p className="text-center text-xs text-muted">
          {t('version')} 1.3.0
        </p>
      </div>
      <Confirm
        open={confirm}
        danger
        title={t('clearData')}
        body={t('clearConfirm')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          clearData();
          setConfirm(false);
        }}
      />
    </Screen>
  );
}

export function HistoryScreen() {
  const { t, lang } = useT();
  const go = useStore((s) => s.go);
  const history = useStore((s) => s.history);
  const fmt = new Intl.DateTimeFormat(lang === 'ml' ? 'ml-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Screen title={t('history')} onBack={() => go('menu')}>
      {history.length === 0 ? (
        <p className="pt-10 text-center text-muted">{t('noHistory')}</p>
      ) : (
        <ul className="space-y-3">
          {history.map((h) => (
            <li key={h.id}>
              <Panel>
                <div className="flex items-center justify-between text-sm text-muted">
                  <span>{fmt.format(h.endedAt)}</span>
                  <span className="flex items-center gap-1">
                    {h.mode === 'online' && <Wifi size={14} />} {h.rounds} {t('rounds')}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-2 font-display text-xl font-bold text-leaf">
                  <Crown size={20} className="text-gold" /> {h.winners.join(' & ')}
                </p>
                <p className="mt-1 text-sm text-muted">{h.players.map((p) => `${p.name} ${p.total}`).join(' · ')}</p>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}

export function StatsScreen() {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const stats = Object.values(useStore((s) => s.stats)).sort((a, b) => b.wins - a.wins || b.points - a.points);
  return (
    <Screen title={t('stats')} onBack={() => go('menu')}>
      {stats.length === 0 ? (
        <p className="pt-10 text-center text-muted">{t('noStats')}</p>
      ) : (
        <ul className="space-y-3">
          {stats.map((s) => (
            <li key={s.name}>
              <Panel>
                <p className="font-display text-xl font-bold">{s.name}</p>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  {[
                    [t('gamesPlayed'), s.games],
                    [t('gamesWon'), s.wins],
                    [t('totalPoints'), s.points],
                    [t('timesPolice'), `${s.catches}/${s.police}`],
                    [t('timesThief'), s.thief],
                    [t('escapes'), `${s.escapes}/${s.thief}`],
                  ].map(([k, v]) => (
                    <div key={k as string} className="rounded-xl border-2 border-edge bg-paper2/60 py-2">
                      <div className="font-display text-xl font-extrabold">{v}</div>
                      <div className="text-xs text-muted">{k}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-right text-xs text-muted">
                  {s.rounds} {t('rounds')} · {t('catches')} {s.police ? Math.round((s.catches / s.police) * 100) : 0}%
                </p>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
