import { motion } from 'framer-motion';
import {
  BarChart3,
  BookOpen,
  Download,
  History,
  Play,
  PlayCircle,
  Settings as SettingsIcon,
  Smartphone,
  Users,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { FoldedFace } from '../components/Chit';
import { RoleArt } from '../components/RoleArt';
import { Btn, Panel, Screen } from '../components/ui';
import { roomCodeFromLocation } from '../online/joinLink';
import { isOnlineConfigured } from '../online/supabase';
import { sfx } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';

export function Splash() {
  const go = useStore((s) => s.go);
  const { t } = useT();
  // A scanned join link (…?room=ABC123) goes straight to the online join screen.
  const next = () => go(roomCodeFromLocation() && isOnlineConfigured() ? 'online' : 'menu');
  useEffect(() => {
    const id = setTimeout(next, 2200);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);
  return (
    <button
      className="flex h-full w-full flex-col items-center justify-center gap-6 p-6"
      onClick={() => {
        sfx.unfold();
        next();
      }}
    >
      <div className="relative h-44 w-72">
        {(['crown', 'shield', 'mask'] as const).map((icon, i) => (
          <motion.div
            key={icon}
            className="absolute left-1/2 top-0 h-44 w-32"
            initial={{ x: '-50%', rotate: 0, y: 30, opacity: 0 }}
            animate={{ x: `${-50 + (i - 1) * 70}%`, rotate: (i - 1) * 12, y: i === 1 ? -6 : 6, opacity: 1 }}
            transition={{ delay: 0.15 + i * 0.12, type: 'spring', stiffness: 120, damping: 14 }}
          >
            <div className="paper-tex flex h-full w-full items-center justify-center rounded-2xl border border-line bg-card shadow-lift">
              <RoleArt icon={icon} kind={icon === 'shield' ? 'police' : icon === 'mask' ? 'thief' : 'normal'} size={78} />
            </div>
          </motion.div>
        ))}
      </div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="text-center">
        <h1 className="font-display text-4xl font-extrabold text-leaf">കള്ളനും പോലീസും</h1>
        <p className="font-display text-2xl font-bold text-maroon">Kallanum Policeum</p>
        <p className="mt-2 text-muted">{t('tagline')}</p>
      </motion.div>
      <motion.p className="text-sm text-muted" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.8 }}>
        {t('tapToStart')}
      </motion.p>
    </button>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function MainMenu() {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const game = useStore((s) => s.game);
  const resume = useStore((s) => s.resumeGame);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const canResume = game && game.phase !== 'finished';

  return (
    <Screen>
      <div className="safe-top flex flex-col items-center pt-6 text-center">
        <div className="flex -space-x-3">
          <RoleArt icon="crown" kind="normal" size={58} />
          <RoleArt icon="shield" kind="police" size={58} />
          <RoleArt icon="mask" kind="thief" size={58} />
        </div>
        <h1 className="mt-3 font-display text-4xl font-extrabold leading-tight text-leaf">{t('appName')}</h1>
        <p className="font-display text-lg font-semibold text-maroon">{t('appNameAlt')}</p>
      </div>

      <div className="mt-8 space-y-3">
        {canResume && (
          <Btn variant="gold" className="w-full" onClick={resume}>
            <PlayCircle /> {t('resume')}
            <span className="text-sm font-normal opacity-90">
              · {t('resumeSub', { round: game.round, players: game.players.length })}
            </span>
          </Btn>
        )}
        <Btn className="w-full text-xl" onClick={() => go('mode')}>
          <Play /> {t('play')}
        </Btn>
        <div className="grid grid-cols-2 gap-3">
          <Btn variant="outline" size="md" onClick={() => go('history')}>
            <History size={18} /> {t('history')}
          </Btn>
          <Btn variant="outline" size="md" onClick={() => go('stats')}>
            <BarChart3 size={18} /> {t('stats')}
          </Btn>
          <Btn variant="outline" size="md" onClick={() => go('rules')}>
            <BookOpen size={18} /> {t('howToPlay')}
          </Btn>
          <Btn variant="outline" size="md" onClick={() => go('settings')}>
            <SettingsIcon size={18} /> {t('settings')}
          </Btn>
        </div>
        {installEvt && (
          <Btn
            variant="ghost"
            size="md"
            className="w-full"
            onClick={async () => {
              await installEvt.prompt();
              setInstallEvt(null);
            }}
          >
            <Download size={18} /> {t('install')}
          </Btn>
        )}
      </div>
    </Screen>
  );
}

export function ModeSelect() {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const online = isOnlineConfigured();
  return (
    <Screen title={t('chooseMode')} onBack={() => go('menu')}>
      <div className="space-y-4 pt-2">
        {[
          { key: 'one', icon: Smartphone, title: t('onePhone'), sub: t('onePhoneSub'), badge: t('worksOffline'), ok: true, to: 'players' as const },
          { key: 'multi', icon: Users, title: t('multiPhone'), sub: t('multiPhoneSub'), badge: online ? null : t('needsBackend'), ok: online, to: 'online' as const },
        ].map((m) => (
          <motion.button
            key={m.key}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              sfx.paper();
              go(m.to);
            }}
            className="block w-full text-left"
          >
            <Panel className="flex items-center gap-4 !p-5">
              <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${m.key === 'one' ? 'bg-leaf/10 text-leaf' : 'bg-maroon/10 text-maroon'}`}>
                <m.icon size={34} />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-bold">{m.title}</h2>
                <p className="text-muted">{m.sub}</p>
                {m.badge && (
                  <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${m.ok ? 'bg-leaf/10 text-leaf' : 'bg-maroon/10 text-maroon'}`}>
                    {m.key === 'multi' && <Wifi size={12} />} {m.badge}
                  </span>
                )}
              </div>
            </Panel>
          </motion.button>
        ))}
      </div>
    </Screen>
  );
}

export function Rules() {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const keys = ['rules1', 'rules2', 'rules3', 'rules4', 'rules5', 'rules6'] as const;
  return (
    <Screen title={t('rulesTitle')} onBack={() => go('menu')}>
      <div className="mx-auto mb-4 h-40 w-32">
        <FoldedFace />
      </div>
      <ol className="space-y-3">
        {keys.map((k, i) => (
          <li key={k}>
            <Panel className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-leaf font-display font-bold text-leafink">{i + 1}</span>
              <p className="text-[17px] leading-snug">{t(k)}</p>
            </Panel>
          </li>
        ))}
      </ol>
    </Screen>
  );
}
