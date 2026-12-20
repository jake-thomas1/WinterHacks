import { RadioTower, WifiOff } from 'lucide-react';
import type { StationStatus } from '@caw/estimator';

export interface SimulationControls {
  onMakeStale(id: string): void;
  onClearStale(id: string): void;
}

interface SimulationActionProps extends SimulationControls {
  station: Pick<StationStatus, 'name' | 'id' | 'simulatedStale'>;
  showStationName?: boolean;
}

export default function SimulationAction({ station, showStationName, onMakeStale, onClearStale }: SimulationActionProps) {
  const { id, name, simulatedStale: quiet } = station;
  const toggle = quiet ? onClearStale : onMakeStale;
  const shortName = name.split(',')[0];
  if (showStationName) {
    return (
      <button
        type="button"
        onClick={() => toggle(id)}
        className={quiet ? 'text-sm font-medium text-orange-100' : 'text-sm font-medium text-haze-300 hover:text-frost'}
        title={quiet ? `Restore ${name}` : `Simulate an outage at ${name}`}
      >
        {quiet ? `Restore ${shortName}` : `Simulate: ${shortName} goes quiet`}
      </button>
    );
  }
  return (
    <button
      className="monitor-action"
      type="button"
      data-quiet={quiet}
      aria-label={quiet ? `Restore ${name}` : `Make quiet · Simulate an outage at ${name}`}
      onClick={() => toggle(id)}
    >
      {quiet ? <RadioTower size={15} /> : <WifiOff size={15} />}
      {quiet ? 'Restore' : 'Make quiet'}
    </button>
  );
}
