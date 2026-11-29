import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import Experience from './three/Experience.jsx';
import { useKeyboard } from './game/controls.js';
import { useGame } from './store/useGame.js';
import TopNav from './ui/TopNav.jsx';
import HUD from './ui/HUD.jsx';
import TouchControls from './ui/TouchControls.jsx';
import MapPanel from './ui/MapPanel.jsx';
import MissionsPanel from './ui/MissionsPanel.jsx';
import Garage from './ui/Garage.jsx';
import Progress from './ui/Progress.jsx';
import Settings from './ui/Settings.jsx';
import { Hero, Toasts, ResultModal, QuizModal } from './ui/Overlays.jsx';
import { GarageModal } from './ui/EmergencyHUD.jsx';
import { vehicle } from './game/vehicleState.js';
import { useEffect, Fragment } from 'react';
import { useLang } from './i18n/core.js';
import { installAudio } from './game/audio.js';

const DPR = { low: [0.7, 1], medium: [1, 1.5], high: [1, 2] };

export default function App() {
  useKeyboard();
  useEffect(() => installAudio(), []);
  const quality = useGame((s) => s.settings.quality);
  const panel = useGame((s) => s.panel);
  const hero = useGame((s) => s.hero);
  const lang = useLang((s) => s.lang);
  return (
    <div className="app">
      <Canvas
        className="scene"
        shadows={quality !== 'low' ? { type: THREE.PCFSoftShadowMap } : false}
        dpr={DPR[quality] || DPR.high}
        gl={{ antialias: quality !== 'low', powerPreference: 'high-performance' }}
        camera={{ fov: 55, near: 0.3, far: 5000, position: [vehicle.x + 10, 4, vehicle.z + 10] }}
        onCreated={(state) => { state.gl.toneMapping = THREE.ACESFilmicToneMapping; if (import.meta.env.DEV) window.__r3f = state; }}
      >
        <Experience />
      </Canvas>
      <div className="vignette" />
      {/* the whole interface remounts on a language switch: every string re-reads the active language */}
      <Fragment key={lang}>
      <TopNav />
      {!hero && <HUD />}
      {!hero && !panel && <TouchControls />}
      {panel === 'map' && <MapPanel />}
      {panel === 'missions' && <MissionsPanel />}
      {panel === 'garage' && <Garage />}
      {panel === 'progress' && <Progress />}
      {panel === 'settings' && <Settings />}
      {hero && <Hero />}
      <QuizModal />
      <ResultModal />
      <GarageModal />
      <Toasts />
      </Fragment>
    </div>
  );
}
