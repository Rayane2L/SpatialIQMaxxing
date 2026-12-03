import { lazy, Suspense, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Screen } from '@/core/types/game';
import { MainMenu } from './MainMenu';
import { LevelSelect } from '@/modes/parking/ui/LevelSelect';
import { ParkingScreen } from '@/modes/parking/ui/ParkingScreen';
// three.js + Rapier are only loaded when the 3D mode is opened
const MovingLevelSelect = lazy(() => import('@/modes/moving/ui/MovingLevelSelect').then((m) => ({ default: m.MovingLevelSelect })));
const MovingScreen = lazy(() => import('@/modes/moving/ui/MovingScreen').then((m) => ({ default: m.MovingScreen })));
import { sfx } from '@/audio/sfx';
import { useProgress } from '@/modes/parking/store/progressStore';

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'menu' });
  const sound = useProgress((s) => s.settings.sound);
  const go = (s: Screen) => {
    if (sound) sfx.ui();
    setScreen(s);
  };
  const key = screen.name === 'parking-play' || screen.name === 'moving-play' ? `${screen.name}-${screen.levelId}` : screen.name;
  return (
    <div className="h-full bg-ink-0 font-ui text-fg-hi antialiased">
      <AnimatePresence mode="wait">
        <motion.main
          key={key}
          className="h-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {screen.name === 'menu' && <MainMenu onParking={() => go({ name: 'parking-select' })} onMoving={() => go({ name: 'moving-select' })} />}
          {screen.name === 'parking-select' && (
            <LevelSelect onPlay={(id) => go({ name: 'parking-play', levelId: id })} onBack={() => go({ name: 'menu' })} />
          )}
          {screen.name === 'parking-play' && (
            <ParkingScreen
              levelId={screen.levelId}
              onExit={() => go({ name: 'parking-select' })}
              onLevel={(id) => go({ name: 'parking-play', levelId: id })}
            />
          )}
          {screen.name === 'moving-select' && (
            <Suspense fallback={null}>
              <MovingLevelSelect onPlay={(id) => go({ name: 'moving-play', levelId: id })} onBack={() => go({ name: 'menu' })} />
            </Suspense>
          )}
          {screen.name === 'moving-play' && (
            <Suspense fallback={<div className="flex h-full items-center justify-center font-mono text-[11px] tracking-[0.16em] text-fg-lo">CHARGEMENT DE LA SCÈNE 3D</div>}>
              <MovingScreen
                levelId={screen.levelId}
                onExit={() => go({ name: 'moving-select' })}
                onLevel={(id) => go({ name: 'moving-play', levelId: id })}
              />
            </Suspense>
          )}
        </motion.main>
      </AnimatePresence>
    </div>
  );
}
