import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { OnlineFlow } from './online/OnlineFlow';
import { InvestigationPhase, ResultPhase, RevealPhase, ScoreboardPhase, Shuffle } from './screens/GameScreens';
import { HistoryScreen, SettingsScreen, StatsScreen } from './screens/InfoScreens';
import { MainMenu, ModeSelect, Rules, Splash } from './screens/MenuScreens';
import { CharacterSetup, PlayerSetup } from './screens/SetupScreens';
import { sfx } from './lib/sound';
import { useStore, type Screen } from './store/store';

const SCREENS: Record<Screen, () => JSX.Element | null> = {
  splash: Splash,
  menu: MainMenu,
  mode: ModeSelect,
  players: PlayerSetup,
  characters: CharacterSetup,
  shuffle: Shuffle,
  reveal: RevealPhase,
  investigate: InvestigationPhase,
  result: ResultPhase,
  scoreboard: ScoreboardPhase,
  settings: SettingsScreen,
  history: HistoryScreen,
  stats: StatsScreen,
  rules: Rules,
  online: OnlineFlow,
};

export default function App() {
  const screen = useStore((s) => s.screen);
  const { theme, lang } = useStore((s) => s.settings);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--leaf').trim().split(' ').join(',');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${bg})`);
  }, [theme, lang]);

  // A soft swish whenever the screen changes (not on first load).
  const prev = useRef(screen);
  useEffect(() => {
    if (prev.current !== screen) sfx.nav();
    prev.current = screen;
  }, [screen]);

  const View = SCREENS[screen] ?? MainMenu;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={screen}
        className="h-full"
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12 }}
        transition={{ duration: 0.18 }}
      >
        <View />
      </motion.div>
    </AnimatePresence>
  );
}
