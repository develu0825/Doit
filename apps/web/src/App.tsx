import { PhaserGame } from './game/PhaserGame';
import { DevHud } from './ui/DevHud';

export function App() {
  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <PhaserGame />
      <div className="pointer-events-none absolute inset-0">
        <DevHud />
      </div>
    </div>
  );
}
