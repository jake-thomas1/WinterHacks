import { useEffect, useRef } from 'react';

interface Light {
  hour: number;
  daylight: number;
  haze: number;
  mist: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

// Interpolate the lighting, not the clock, so a replay jump across midnight stays dark.
function lighting({ hour, daylight, haze, mist }: Light) {
  const morning = hour < 12;
  const twilight = clamp(1 - Math.abs(hour - (morning ? 6.5 : 17.5)) / 2.6);
  return [
    daylight,
    twilight,
    morning ? 1 : 0,
    haze,
    mist,
    0.55 + 0.17 * clamp((hour - 6) / 12),
    0.18 + 0.3 * clamp(Math.abs(hour - 12) / 5.6),
  ] as const;
}

function birds(ctx: CanvasRenderingContext2D, t: number, w: number, h: number, visibility: number) {
  const pass = Math.floor((t + 5) / 24);
  const elapsed = (t + 5) % 24;
  if (elapsed > 17 || visibility < 0.04) return;
  ctx.save();
  ctx.fillStyle = '#162e45';
  ctx.globalAlpha = visibility * 0.8;
  for (let i = 0; i < 3 + (pass % 3); i++) {
    const phase = i * 2.4 + pass;
    const progress = (elapsed - i * 0.63) / 13;
    const x = w * (pass % 2 ? progress : 1 - progress);
    const y = h * ((w < 600 ? 0.44 : 0.29) + 0.055 * Math.sin(phase) + 0.035 * Math.sin(t * 0.52 + phase));
    const span = (w > 800 ? 6 : 3.6) + Math.cos(phase);
    const flap = Math.sin(t * 18 + phase) * Math.max(0, Math.sin(t * 1.9 + phase));
    const tip = y - span * (0.35 + flap * 0.86);
    ctx.beginPath();
    ctx.moveTo(x - span, tip);
    ctx.quadraticCurveTo(x - span * 0.45, tip - 0.7, x, y);
    ctx.quadraticCurveTo(x + span * 0.45, tip - 0.7, x + span, tip);
    ctx.quadraticCurveTo(x + span * 0.45, tip + 0.2, x, y + 1);
    ctx.quadraticCurveTo(x - span * 0.45, tip + 0.2, x - span, tip);
    ctx.fill();
  }
  ctx.restore();
}

function render(
  ctx: CanvasRenderingContext2D,
  field: HTMLImageElement,
  clouds: HTMLImageElement,
  wisps: HTMLImageElement,
  w: number,
  h: number,
  t: number,
  values: number[],
  wide: boolean,
) {
  const [day, dusk, dawn, haze, mist, sunX, sunY] = values as [number, number, number, number, number, number, number];
  const veil = clamp(haze * 0.75 + mist * 0.22);
  const x = (wide ? sunX : 0.88 + (sunX - 0.64) * 0.45) * w;
  const y = sunY * h;
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.69);
  sky.addColorStop(0, '#081736');
  sky.addColorStop(1, '#5764a5');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const blue = ctx.createLinearGradient(0, 0, 0, h * 0.7);
  blue.addColorStop(0, '#127bdb');
  blue.addColorStop(0.68, '#78d2fc');
  blue.addColorStop(1, '#fff5ce');
  ctx.globalAlpha = day;
  ctx.fillStyle = blue;
  ctx.fillRect(0, 0, w, h);
  const evening = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  evening.addColorStop(0, '#594f92');
  evening.addColorStop(0.56, 'rgb(244, ' + mix(133, 175, dawn) + ', ' + mix(100, 172, dawn) + ')');
  evening.addColorStop(1, '#ffdda3');
  ctx.globalAlpha = dusk;
  ctx.fillStyle = evening;
  ctx.fillRect(0, 0, w, h);

  const night = (1 - day) * (1 - dusk);
  if (night > 0.01) {
    ctx.fillStyle = '#e2eeff';
    for (let i = 1; i <= 95; i++) {
      ctx.globalAlpha = night * (0.45 + 0.22 * Math.sin(i + t * 0.9)) * (1 - veil * 0.7);
      ctx.beginPath();
      ctx.arc(w * ((i * 0.618) % 1), h * ((i * i * 0.381) % 1) * 0.47, 0.45 + (i % 4) * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = night;
    ctx.beginPath();
    ctx.arc(w * (wide ? 0.73 : 0.89), h * (wide ? 0.23 : 0.22), h * 0.029, 0, Math.PI * 2);
    ctx.fill();
  }

  // Higher, more distant clouds cross the horizon more slowly than the foreground bank.
  function bank(image: HTMLImageElement, speed: number, height: number, width: number, phase: number, opacity: number) {
    const span = w * width;
    const drift = (phase + speed * t) % 1;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = opacity * (0.19 + day * 0.74 + dusk * 0.27) * (1 - veil * 0.44);
    const lift = Math.sin(t * 0.22 + phase * 10) * 0.012;
    const depth = Math.min(h * 0.45, span * 0.36);
    for (let i = 0; i < Math.ceil(w / span + drift); i++) {
      const left = span * (i - drift);
      if (left >= w || left + span < 0) continue;
      ctx.drawImage(image, left, h * (height + lift), span, depth * (1 + 0.065 * Math.sin(t * 0.19 + phase)));
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  bank(wisps, 0.007, -0.05, 1.85, 0.15, 0.45);
  bank(clouds, 0.009, 0.29, 0.86, 0.42, 0.63);
  const radius = h * 0.44;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, '#fffff1');
  light.addColorStop(0.096, '#fffef0');
  light.addColorStop(0.11, '#fff7d9ac');
  light.addColorStop(0.29, '#ffedb678');
  light.addColorStop(1, '#ffd38000');
  ctx.globalAlpha = Math.max(day, dusk * 0.72) * (1 - veil * 0.55);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  bank(clouds, 0.015, 0.015, wide ? 1.02 : 1.55, wide ? 0.025 : 0.175, 0.94);
  ctx.globalAlpha = 1;
  birds(ctx, t, w, h, day * (1 - veil));

  // Anchor the pitch to the horizon regardless of viewport aspect ratio.
  const baseline = h * (wide ? 0.57 : 0.76);
  const fieldWidth = Math.max(w * 1.12, h * (wide ? 1.48 : 1.94));
  const fieldHeight = Math.min(fieldWidth / 3, h * 0.72);
  const horizon = baseline - fieldHeight * 0.72;
  const left = (w - fieldWidth) * 0.71;
  const grass = Math.floor(field.height * 0.82);
  const split = horizon + fieldHeight * 0.82;
  // Trees flex most at the crown. The pavilion and wicket line remain stationary.
  const crown = field.width * 0.81;
  const sway = Math.sin(t * 1.6) * 1.8 + Math.sin(t * 3.8) * 0.48;
  ctx.drawImage(field, 0, 0, crown, grass, left, horizon, fieldWidth * 0.81, fieldHeight * 0.82);
  ctx.save();
  ctx.translate(left + fieldWidth * 0.81, baseline);
  ctx.transform(1, 0, sway / fieldHeight, 1, 0, 0);
  ctx.drawImage(
    field,
    crown - 3,
    0,
    field.width - crown + 3,
    grass,
    (-3 * fieldWidth) / field.width,
    -fieldHeight * 0.72,
    fieldWidth * (0.19 + 3 / field.width),
    fieldHeight * 0.82,
  );
  ctx.restore();
  ctx.drawImage(field, 0, grass, field.width, field.height - grass, left, split - 1, fieldWidth, Math.max(1, h - split + 1));
  const tint = ctx.createLinearGradient(0, horizon, 0, baseline);
  tint.addColorStop(0, '#101e4300');
  tint.addColorStop(0.23, '#101e437a');
  tint.addColorStop(1, '#101e43');
  ctx.fillStyle = tint;
  ctx.globalAlpha = (1 - day) * 0.85;
  ctx.fillRect(0, horizon, w, h - horizon);
  ctx.globalAlpha = dusk * 0.3;
  const warmth = ctx.createLinearGradient(0, horizon, 0, baseline);
  warmth.addColorStop(0, '#ea8e5600');
  warmth.addColorStop(1, '#ea8e56');
  ctx.fillStyle = warmth;
  ctx.fillRect(0, horizon, w, h - horizon);

  // Distant warm light in the pavilion at night.
  ctx.globalAlpha = night * 0.9;
  ctx.fillStyle = '#ffd895';
  for (const p of [0.266, 0.287, 0.308, 0.33, 0.351, 0.372]) {
    ctx.fillRect(left + p * fieldWidth, baseline - fieldHeight * 0.058, fieldWidth * 0.003, fieldHeight * 0.015);
  }

  // Veiling light is strongest at the distant tree line. Moving shade crosses the grass.
  const fog = ctx.createLinearGradient(0, 0, 0, h);
  const fogColor = `rgb(${mix(107, 243, day)} ${mix(127, 224, day)} ${mix(158, 204, day)} / `;
  fog.addColorStop(0, fogColor + veil * 0.13 + ')');
  fog.addColorStop(wide ? 0.46 : 0.6, fogColor + (0.05 + veil * 0.68) + ')');
  fog.addColorStop(wide ? 0.61 : 0.82, fogColor + veil * 0.09 + ')');
  ctx.globalAlpha = 1;
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, w, h);
  const shadeX = w * (0.45 + 0.74 * Math.sin(t * 0.084));
  const shade = ctx.createLinearGradient(shadeX - w * 0.32, 0, shadeX + w * 0.32, h * 0.12);
  shade.addColorStop(0, '#102a4700');
  shade.addColorStop(0.52, '#102a4755');
  shade.addColorStop(1, '#102a4700');
  ctx.fillStyle = shade;
  ctx.globalAlpha = day * (1 - veil);
  ctx.fillRect(0, baseline, w, h - baseline);
  ctx.globalAlpha = 1;
}

export default function FieldSky(props: Light) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef(lighting(props));
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    target.current = lighting(props);
    refresh.current();
  }, [props]);

  useEffect(() => {
    const canvas = ref.current!;

    // Match the page layout even when the scrollbar narrows the canvas.
    const desktop = window.matchMedia('(min-width: 960px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const field = new Image();
    const clouds = new Image();
    const wisps = new Image();
    let visible = false;
    let frame = 0;
    let last = 0;
    let time = 0;
    const current = [...target.current];

    function draw(now: number) {
      if (!still.matches) frame = requestAnimationFrame(draw);
      if (!still.matches && now - last < 40) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      time += dt;
      last = now;
      current.forEach((v, i) => {
        current[i] = mix(v, target.current[i]!, still.matches ? 1 : 1 - Math.exp(-dt * 2.1));
      });
      render(ctx!, field, clouds, wisps, canvas.clientWidth, canvas.clientHeight, time, current, desktop.matches);
    }
    function update() {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden || !canvas.clientWidth || !canvas.clientHeight) return;
      if (!field.src) {
        field.src = '/park.webp';
        clouds.src = '/cumulus.jpg';
        wisps.src = '/cirrus.jpg';
      }
      if (!field.naturalWidth || !clouds.naturalWidth || !wisps.naturalWidth) return;
      const ratio = Math.min(devicePixelRatio, 1.75, 1800 / canvas.clientWidth);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
      frame = requestAnimationFrame(draw);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry!.isIntersecting;
      update();
    });
    const resize = new ResizeObserver(update);
    observer.observe(canvas);
    resize.observe(canvas);
    field.onload = clouds.onload = wisps.onload = update;
    still.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    refresh.current = () => {
      if (still.matches) update();
    };
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      field.onload = clouds.onload = wisps.onload = null;
      still.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
      refresh.current = () => {};
    };
  }, []);
  return <canvas ref={ref} className="field-sky" aria-hidden="true" />;
}
