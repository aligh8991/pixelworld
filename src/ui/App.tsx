import { useState } from 'react';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import { loadSettings, saveSettings } from '../save/settings';
import type { Settings } from '../save/settings';
import { Game } from './Game';
import type { StartConfig } from './Game';
import { Gallery } from './Gallery';
import { TitleScreen, NewWorldScreen, SavesScreen, SettingsScreen } from './StartScreens';

type Screen = 'title' | 'new' | 'saves' | 'settings' | 'game' | 'gallery';

// Which screen is showing: the title, the new world, the saved worlds, the settings or the game itself. The screens before the game are in StartScreens.tsx.
// The developer gallery (Gallery.tsx) is not on any button: it opens when the address ends in #gallery.
// The two pixel fonts of the interface (Pixelify Sans and Silkscreen, both under the SIL Open Font License, see docs/fonts.md) are loaded from the packages, so the game needs no network for them.
export function App() {
  const [screen, setScreen] = useState<Screen>(window.location.hash === '#gallery' ? 'gallery' : 'title');
  const [start, setStart] = useState<StartConfig | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings());
  const update = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };
  if (screen === 'gallery') {
    return (
      <Gallery
        onBack={() => {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          setScreen('title');
        }}
      />
    );
  }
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
