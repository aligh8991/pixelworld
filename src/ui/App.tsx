import { useState } from 'react';
import { loadSettings, saveSettings } from '../save/settings';
import type { Settings } from '../save/settings';
import { Game } from './Game';
import type { StartConfig } from './Game';
import { TitleScreen, NewWorldScreen, SavesScreen, SettingsScreen } from './StartScreens';

type Screen = 'title' | 'new' | 'saves' | 'settings' | 'game';

// Which screen is showing: the title, the new world, the saved worlds, the settings or the game itself. The screens before the game are in StartScreens.tsx.
export function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [start, setStart] = useState<StartConfig | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings());
  const update = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };
  if (screen === 'game' && start) {
    return <Game start={start} settings={settings} onExit={() => setScreen('title')} />;
  }
  if (screen === 'new') {
    return <NewWorldScreen onBack={() => setScreen('title')} onStart={(c) => { setStart(c); setScreen('game'); }} />;
  }
  if (screen === 'saves') {
    return <SavesScreen onBack={() => setScreen('title')} onLoad={(d) => { setStart({ mode: 'load', data: d }); setScreen('game'); }} />;
  }
  if (screen === 'settings') {
    return <SettingsScreen settings={settings} onChange={update} onBack={() => setScreen('title')} />;
  }
  return <TitleScreen go={setScreen} />;
}
