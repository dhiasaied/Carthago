import { useEffect, useMemo, useRef } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import { Sky, Stars, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { useGame } from '../store/useGame.js';
import World from './World.jsx';
import Landmarks from './Landmarks.jsx';
import Decor from './Decor.jsx';
import Car from './Car.jsx';
import CameraRig from './CameraRig.jsx';
import MissionRuntime from './MissionRuntime.jsx';
import Life from './Life.jsx';
import Emergency from './Emergency.jsx';
import Monuments from './Monuments.jsx';
import TrafficControl from './TrafficControl.jsx';
import Walker from './Walker.jsx';
import Venues from './Venues.jsx';
import { facadeUniforms } from './facades.js';

export const TIMES = {
  dawn: { sun: [-0.8, 0.18, -0.4], sunColor: '#ffc59a', sunI: 1.6, hemi: ['#b9c7e6', '#6b5a48', 0.5], fog: '#e7c7b6', turb: 6, ray: 2.2, exposure: 0.95 },
  day: { sun: [0.35, 0.85, 0.3], sunColor: '#fff6e8', sunI: 3.0, hemi: ['#cfe6ff', '#8f7a5a', 0.75], fog: '#cfe1ee', turb: 3, ray: 0.9, exposure: 1.0 },
  golden: { sun: [0.75, 0.22, 0.55], sunColor: '#ffbe7a', sunI: 2.6, hemi: ['#ffd9b0', '#7a6248', 0.6], fog: '#f2c99c', turb: 7, ray: 1.6, exposure: 1.0 },
  night: { sun: [-0.4, 0.55, 0.6], sunColor: '#8fb2ff', sunI: 0.45, hemi: ['#2a3a66', '#14110e', 0.25], fog: '#0b1222', turb: 1, ray: 0.2, exposure: 0.9 },
};

function FollowCam({ children }) {
  const g = useRef();
  useFrame(({ camera }) => g.current?.position.copy(camera.position));
  return <group ref={g}>{children}</group>;
}

function Atmosphere() {
  const tod = useGame((s) => s.settings.timeOfDay);
  const weather = useGame((s) => s.settings.weather);
  const quality = useGame((s) => s.settings.quality);
  const t = TIMES[tod] || TIMES.golden;
  const { scene, gl } = useThree();
  const dir = useMemo(() => new THREE.Vector3(...t.sun).normalize().toArray(), [t]);
  useEffect(() => {
    // Mediterranean weather: clear, coastal haze, or a sirocco carrying Saharan dust
    const far = quality === 'low' ? 900 : 1500;
    const fogC = new THREE.Color(t.fog);
    if (weather === 'sirocco') fogC.lerp(new THREE.Color(tod === 'night' ? '#3a2a1c' : '#d6a066'), 0.75);
    if (weather === 'haze') fogC.lerp(new THREE.Color('#e9eef0'), tod === 'night' ? 0.1 : 0.45);
    const [near2, far2] = weather === 'sirocco' ? [40, 520] : weather === 'haze' ? [120, 800] : [220, far];
    scene.fog = new THREE.Fog(fogC, near2, far2);
    scene.background = fogC.clone();
    gl.toneMappingExposure = t.exposure;
    facadeUniforms.uNight.value = { night: 1, dawn: 0.45, golden: 0.12, day: 0 }[tod] ?? 0;
  }, [t, tod, weather, quality, scene, gl]);
  const shadowSize = quality === 'high' ? 2048 : 1024;
  return (
    <>
      {tod !== 'night' && <FollowCam><Sky distance={2400} sunPosition={dir.map((v) => v * 100)} turbidity={weather === 'sirocco' ? 18 : weather === 'haze' ? t.turb + 4 : t.turb} rayleigh={t.ray} mieCoefficient={0.006} mieDirectionalG={0.85} /></FollowCam>}
      {tod === 'night' && <FollowCam><Stars radius={1500} depth={300} count={4000} factor={18} fade speed={0.4} /></FollowCam>}
      <hemisphereLight args={t.hemi} />
      <directionalLight
        name="sun"
        userData={{ dir }}
        color={t.sunColor}
        intensity={t.sunI * (weather === 'sirocco' ? 0.55 : weather === 'haze' ? 0.85 : 1)}
        castShadow={quality !== 'low'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-90} shadow-camera-right={90} shadow-camera-top={90} shadow-camera-bottom={-90}
        shadow-camera-near={10} shadow-camera-far={400} shadow-bias={-0.0004} shadow-normalBias={0.04}
      />
      {/* reflection environment rendered once from light panels — no HDR download */}
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.5} color={t.sunColor} position={[0, 6, -10]} scale={[20, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffffff" position={[-10, 3, 0]} rotation-y={Math.PI / 2} scale={[20, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#9cc7ff" position={[10, 3, 0]} rotation-y={-Math.PI / 2} scale={[20, 3, 1]} />
        <Lightformer form="ring" intensity={1.5} color={t.hemi[0]} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={8} />
        <mesh scale={50}><sphereGeometry args={[1, 16, 16]} /><meshBasicMaterial color={t.hemi[1]} side={THREE.BackSide} /></mesh>
      </Environment>
    </>
  );
}

export default function Experience() {
  return (
    <>
      <Atmosphere />
      <World />
      <Landmarks />
      <Decor />
      <Life />
      <Emergency />
      <TrafficControl />
      <Monuments />
      <Venues />
      <Car />
      <Walker />
      <MissionRuntime />
      <CameraRig />
    </>
  );
}
