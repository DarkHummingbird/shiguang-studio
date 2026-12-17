import { file, scoped } from "./ui";
const voice = (p) => (p.voice ? file(p.voice) : scoped("/api/voice"));
async function decode(ctx, url) {
  const r = await fetch(url);
  if (!r.ok) throw Error("声音文件无效或授权已变更");
  return ctx.decodeAudioData(await r.arrayBuffer());
}
export async function listen(ctx, p, mix, start, duration) {
  let tracks = [
    {
      url: voice(p),
      start: mix.offset,
      end: duration,
      trim: 0,
      gain: mix.gain,
      loop: false,
    },
  ];
  if (mix.music)
    tracks.push({
      url: file(mix.music),
      start: 0,
      end: duration,
      trim: 0,
      gain: mix.mix,
      loop: true,
    });
  for (let x of mix.layers || [])
    if (!x.mute && x.type === "音频")
      tracks.push({ ...x, url: file(x.asset), loop: false });
  let buffers = await Promise.all(tracks.map((x) => decode(ctx, x.url)));
  if (ctx.state === "closed") return;
  let at = ctx.currentTime;
  tracks.forEach((x, i) => {
    const node = ctx.createBufferSource(),
      level = ctx.createGain();
    node.buffer = buffers[i];
    node.loop = x.loop;
    level.gain.value = x.gain / 100;
    node.connect(level).connect(ctx.destination);
    let begin = Math.max(start, x.start),
      pos = (begin - x.start + x.trim) / 1000;
    if (x.end > begin && (x.loop || pos < node.buffer.duration))
      node.start(at + (begin - start) / 1000, pos, (x.end - begin) / 1000);
  });
  return at;
}
export async function alignWave(p, mix, list, dur) {
  let ctx = new OfflineAudioContext(1, 1, 16000);
  let audio = await decode(ctx, voice(p)),
    data = audio.getChannelData(0),
    width = Math.round(audio.sampleRate * 0.04);
  let energy: number[] = [];
  for (let i = 0; i < dur / 40; i++) {
    let sum = 0,
      offset = Math.round((i * 0.04 - mix.offset / 1000) * audio.sampleRate);
    for (let j = 0; j < width; j++) sum += Math.abs(data[offset + j] || 0);
    energy.push(sum / width);
  }
  let max = Math.max(...energy);
  if (max < 0.00001) throw Error("未检出声音，请核对配音与偏移");
  let voiced = energy
    .map((e, i) => (e >= max * 0.06 ? i : -1))
    .filter((i) => i >= 0);
  let begin = voiced[0],
    end = voiced.at(-1)! + 1;
  if (end - begin < list.length || !list.length)
    throw Error("有效口播过短，请减少词数或调整音源");
  let weights = list.map((x) => Math.max(1, Array.from(x.text).length)),
    total = weights.reduce((a, b) => a + b, 0);
  let sum = 0,
    cursor = begin;
  let words = list.map((x, i) => {
    let start = cursor;
    sum += weights[i];
    cursor =
      i === list.length - 1
        ? end
        : Math.min(
            end - list.length + i + 1,
            Math.max(
              start + 1,
              voiced[Math.floor((sum * voiced.length) / total)],
            ),
          );
    return { ...x, start: start * 40, end: cursor * 40 };
  });
  return {
    words,
    energy: Array.from(
      { length: 120 },
      (_, i) =>
        Math.max(
          ...energy.slice(
            Math.floor((i * energy.length) / 120),
            Math.ceil(((i + 1) * energy.length) / 120),
          ),
        ) / max,
    ),
  };
}
