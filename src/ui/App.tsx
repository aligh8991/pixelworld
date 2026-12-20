import { useEffect, useState } from 'react';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import { loadSettings, saveSettings } from '../save/settings';
import type { Settings } from '../save/settings';
import { Game } from './Game';
import type { StartConfig } from './Game';
import { Gallery } from './Gallery';
import { SharpLab } from './SharpLab';
import { typeVars } from './type';
import { applyMotion } from './motion';
import { TitleScreen, NewWorldScreen, SavesScreen, SettingsScreen } from './StartScreens';

type Screen = 'title' | 'new' | 'saves' | 'settings' | 'game' | 'gallery' | 'sharp';

// Which screen is showing: the title, the new world, the saved worlds, the settings or the game itself. The screens before the game are in StartScreens.tsx.
// The developer screens are not on any button: the gallery (Gallery.tsx) opens when the address ends in #gallery, the sharpness lab (SharpLab.tsx) when it ends in #sharp.
// The two pixel fonts of the interface (Pixelify Sans and Silkscreen, both under the SIL Open Font License, see docs/fonts.md) are loaded from the packages, so the game needs no network for them.
// The type sizes and font names of type.ts are put on the page itself, so the loading cover, the map labels and the label of a pressed button use them too.
// The setting Interface motion is applied to the page when the game starts, and again whenever it is changed in the menu (see MenuPanels.tsx).
function firstScreen(): Screen {
  const h = window.location.hash;
  return h === '#gallery' ? 'gallery' : h === '#sharp' ? 'sharp' : 'title';
}

export function App() {
  const [screen, setScreen] = useState<Screen>(firstScreen());
  const [start, setStart] = useState<StartConfig | null>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings());
  useEffect(() => {
    const vars = typeVars() as Record<string, string>;
    Object.keys(vars).forEach((k) => document.documentElement.style.setProperty(k, vars[k]));
    applyMotion(settings.uiMotion);
  }, []);
  const update = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };
  const leave = () => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setScreen('title');
  };
  if (screen === 'gallery') return <Gallery onBack={leave} />;
  if (screen === 'sharp') return <SharpLab onBack={leave} />;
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
