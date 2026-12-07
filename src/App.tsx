import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';
import { OnlineFlow } from './online/OnlineFlow';
import { InvestigationPhase, ResultPhase, RevealPhase, ScoreboardPhase, Shuffle } from './screens/GameScreens';
import { HistoryScreen, SettingsScreen, StatsScreen } from './screens/InfoScreens';
import { MainMenu, ModeSelect, Rules, Splash } from './screens/MenuScreens';
import { CharacterSetup, PlayerSetup } from './screens/SetupScreens';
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

  const View = SCREENS[screen] ?? MainMenu;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={screen}
        className="h-full"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -12 }}
        transition={{ duration: 0.2 }}
      >
        <View />
      </motion.div>
    </AnimatePresence>
  );
}
