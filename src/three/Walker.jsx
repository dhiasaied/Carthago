// The player on foot, and the taxi / louage / bus the player is riding in.
import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { walker, tickWalker, tickExitHint } from '../game/onfoot.js';
import { ride, tickRide } from '../game/rides.js';
import Avatar from './Avatar.jsx';
import { FleetBatch } from './fleet.js';
import { useGame } from '../store/useGame.js';

function RideVehicle() {
  const batch = useMemo(() => new FleetBatch(1), []);
  const items = useMemo(() => [], []);
  useFrame((_, dt) => {
    tickRide(Math.min(dt, 0.05));
    items.length = 0;
    if (ride.active) items.push({ model: ride.model, x: ride.x, z: ride.z, h: ride.h, color: ride.color, plate: ride.plate, spin: ride.s / 0.36 });
    batch.update(items);
  });
  return <primitive object={batch.group} />;
}

export default function Walker() {
  const look = useGame((s) => s.look);
  useFrame((_, dt) => { tickWalker(Math.min(dt, 0.05)); tickExitHint(); });
  return (
    <group>
      <Avatar c={walker} look={look || { hair: 'quiff', beard: 'clean' }} />
      <RideVehicle />
    </group>
  );
}
