import { AQI_GUIDANCE_LINKS, type AqiStandard, type EpisodeFile } from '@caw/estimator';
import { dateTime } from './format';

/** Data credits, demo disclosures and the health disclaimer. */
export function Footer({ meta, aqiStandard }: { meta?: EpisodeFile['meta']; aqiStandard: AqiStandard }) {
  return (
    <footer className="mt-4 space-y-3 border-t border-white/10 pt-5 text-xs leading-relaxed text-haze-400">
      {meta && (
        <p>
          <span className="font-semibold text-haze-300">Demo:</span> replays real recorded data ({meta.title}). Nothing here is
          live.
          {meta.outages.map((o) => (
            <span key={o.stationId}>
              {' '}
              To show a common real-world problem, {o.stationName}'s readings from {dateTime(o.from)} to {dateTime(o.to)} IST are
              hidden, as if the station had gone quiet.
            </span>
          ))}
        </p>
      )}
      <p>
        Air quality is estimated, not measured at the ground, and is shown on an indicative hourly{' '}
        {aqiStandard === 'NAQI' ? 'India NAQI' : 'US EPA AQI'} scale. This is general information, not medical advice.{' '}
        <a className="underline" href={AQI_GUIDANCE_LINKS[aqiStandard]} target="_blank" rel="noreferrer">
          Official guidance
        </a>
        .
      </p>
      <p>
        Data:{' '}
        <a className="underline" href="https://openaq.org" target="_blank" rel="noreferrer">
          OpenAQ
        </a>{' '}
        (CPCB, DPCC, IMD, state boards, AirGradient; CC BY 4.0) and{' '}
        <a className="underline" href="https://open-meteo.com" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{' '}
        (CAMS air-quality model and weather; CC BY 4.0). Built on AWS for Winter Hacks 2026.
      </p>
    </footer>
  );
}

export default Footer;
