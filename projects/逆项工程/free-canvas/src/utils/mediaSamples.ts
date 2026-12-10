function encodeUtf8Base64(text: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(text, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function makeSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${encodeUtf8Base64(svg)}`;
}

export const SAMPLE_CHARACTER_SVG = makeSvgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="robe" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
  </defs>
  <rect width="640" height="480" fill="url(#bg)"/>
  <circle cx="510" cy="110" r="68" fill="#fde047" opacity="0.22"/>
  <circle cx="320" cy="175" r="74" fill="#fde68a"/>
  <path d="M246 170 C246 92, 394 92, 394 170 C385 128, 255 128, 246 170 Z" fill="#1e1b4b"/>
  <path d="M238 178 C220 260, 232 330, 256 340 L268 230 Z" fill="#1e1b4b"/>
  <path d="M402 178 C420 260, 408 330, 384 340 L372 230 Z" fill="#1e1b4b"/>
  <circle cx="295" cy="178" r="8" fill="#0f172a"/>
  <circle cx="345" cy="178" r="8" fill="#0f172a"/>
  <path d="M308 208 Q320 220 332 208" stroke="#be123c" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M230 260 Q320 232 410 260 L446 460 L194 460 Z" fill="url(#robe)"/>
  <path d="M285 256 L320 302 L355 256" stroke="#f8fafc" stroke-width="5" fill="none"/>
  <rect x="20" y="20" width="215" height="34" rx="8" fill="#020617" opacity="0.72"/>
  <text x="34" y="42" font-family="sans-serif" font-size="16" fill="#7dd3fc">角色参考图 · 古装少女</text>
</svg>`);

export const SAMPLE_SCENE_SVG = makeSvgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#312e81"/>
      <stop offset="55%" stop-color="#be185d"/>
      <stop offset="100%" stop-color="#fdba74"/>
    </linearGradient>
  </defs>
  <rect width="640" height="480" fill="url(#sky)"/>
  <circle cx="480" cy="145" r="56" fill="#fef08a" opacity="0.88"/>
  <path d="M0 320 L180 245 L350 300 L520 235 L640 285 L640 480 L0 480 Z" fill="#1e1b4b" opacity="0.65"/>
  <rect x="0" y="340" width="640" height="140" fill="#1f2937"/>
  <path d="M260 480 L300 340 L345 340 L410 480 Z" fill="#475569"/>
  <circle cx="110" cy="210" r="88" fill="#f9a8d4" opacity="0.85"/>
  <circle cx="170" cy="180" r="70" fill="#f472b6" opacity="0.85"/>
  <circle cx="520" cy="240" r="76" fill="#f9a8d4" opacity="0.85"/>
  <circle cx="290" cy="160" r="5" fill="#fbcfe8"/>
  <circle cx="360" cy="210" r="4" fill="#fbcfe8"/>
  <circle cx="410" cy="135" r="6" fill="#fbcfe8"/>
  <rect x="20" y="20" width="225" height="34" rx="8" fill="#020617" opacity="0.72"/>
  <text x="34" y="42" font-family="sans-serif" font-size="16" fill="#f9a8d4">场景参考图 · 春日樱花古街</text>
</svg>`);

/**
 * Generates a small valid PCM WAV audio clip (soft chime chord) encoded as base64 Data URL.
 */
export function generateDemoWavDataUrl(durationSec = 1.6): string {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.08) * Math.max(0, 1 - t / durationSec);
    const sig =
      (Math.sin(2 * Math.PI * 523.25 * t) * 0.45 +
        Math.sin(2 * Math.PI * 659.25 * t) * 0.35 +
        Math.sin(2 * Math.PI * 783.99 * t) * 0.2) *
      env;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sig)) * 22000, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof Buffer !== 'undefined' ? Buffer.from(bytes).toString('base64') : btoa(binary);
  return `data:audio/wav;base64,${b64}`;
}
