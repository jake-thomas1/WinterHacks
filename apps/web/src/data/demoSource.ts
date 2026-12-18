/**
 * Demo data source: the recorded real Delhi episode (demo/episode.json).
 * Loaded with a dynamic import so the 600 KB file is a separate chunk and the
 * app shell paints first.
 */
import { loadEpisode, type AirSnapshot, type Campus, type EpisodeFile } from '@caw/estimator';
import campusJson from '../../../../config/campus.json';

export const campus = campusJson as unknown as Campus;

export interface DemoData {
  snapshot: AirSnapshot;
  meta: EpisodeFile['meta'];
  /** Replay-clock limits: needs a day of history behind it and some model data ahead. */
  minAsOf: Date;
  maxAsOf: Date;
}

let cached: Promise<DemoData> | undefined;

export function loadDemo(): Promise<DemoData> {
  cached ??= import('../../../../demo/episode.json?raw').then(({ default: raw }) => {
    const episode = JSON.parse(raw) as EpisodeFile;
    const start = Date.parse(episode.meta.start);
    const end = Date.parse(episode.meta.end);
    return {
      snapshot: loadEpisode(episode),
      meta: episode.meta,
      minAsOf: new Date(start + 24 * 3_600_000),
      maxAsOf: new Date(end - 6 * 3_600_000),
    };
  });
  return cached;
}
