// An original tune for four channels, like the hardware had:
// two pulse waves, one soft wave for bass, and noise for drums.
// Notes are "pitch:length" in sixteenths; "-" is a rest. Every bar adds up to 16.
const BPM = 132
const STEP = 60 / BPM / 4
const RATE = 32000

type Bar = { chord: string; lead: string; harmony?: string }

const A: Bar[] = [
  { chord: "C", lead: "E5:3 G5:3 E5:2 C5:4 D5:2 E5:2" },
  { chord: "Am", lead: "A5:3 G5:3 E5:2 C5:6 -:2" },
  { chord: "F", lead: "F5:3 A5:3 G5:2 F5:4 C5:2 F5:2" },
  { chord: "G", lead: "G5:3 F5:3 D5:2 B4:4 -:2 D5:2" },
  { chord: "C", lead: "E5:3 G5:3 E5:2 C5:4 D5:2 E5:2" },
  { chord: "Am", lead: "A5:3 B5:3 C6:2 A5:6 -:2" },
  { chord: "F G", lead: "A5:2 G5:2 F5:2 A5:2 G5:2 F5:2 D5:2 B4:2" },
  { chord: "C", lead: "C5:4 E5:2 G5:2 C6:4 -:4" },
]
const A2: Bar[] = [
  { chord: "C", lead: "E5:3 G5:3 E5:2 C5:2 E5:2 G5:2 C6:2" },
  { chord: "Am", lead: "B5:3 A5:3 E5:2 C5:6 -:2" },
  { chord: "F", lead: "A5:3 C6:3 A5:2 F5:4 G5:2 A5:2" },
  { chord: "G", lead: "B5:3 A5:3 G5:2 D5:4 -:2 G5:2" },
  { chord: "C", lead: "C6:3 G5:3 E5:2 G5:4 E5:2 C5:2" },
  { chord: "Am", lead: "E5:3 A5:3 C6:2 B5:2 A5:4 -:2" },
  { chord: "F G", lead: "A5:2 C6:2 A5:2 F5:2 G5:2 B5:2 D6:2 B5:2" },
  { chord: "C", lead: "C6:6 G5:2 C6:4 -:4" },
]
const B: Bar[] = [
  { chord: "F", lead: "A5:6 C6:2 A5:4 F5:4" },
  { chord: "G", lead: "B5:6 D6:2 B5:4 G5:4" },
  { chord: "Em", lead: "G5:6 B5:2 G5:4 E5:4" },
  { chord: "Am", lead: "A5:4 E5:4 C5:4 E5:4" },
  { chord: "F", lead: "F5:2 G5:2 A5:4 C6:4 A5:4" },
  { chord: "Fm", lead: "G#5:4 C6:4 F5:6 G5:2" },
  { chord: "C", lead: "E5:4 G5:4 C6:4 E6:4" },
  { chord: "G7", lead: "D6:3 B5:3 G5:2 F5:4 D5:4" },
]
// The tune comes home with a second voice under it.
const HARMONY = [
  "C5:3 E5:3 C5:2 G4:4 B4:2 C5:2",
  "E5:3 E5:3 C5:2 A4:6 -:2",
  "C5:3 F5:3 E5:2 C5:4 A4:2 C5:2",
  "D5:3 D5:3 B4:2 G4:4 -:2 B4:2",
  "C5:3 E5:3 C5:2 G4:4 B4:2 C5:2",
  "E5:3 G5:3 A5:2 E5:6 -:2",
  "F5:2 E5:2 C5:2 F5:2 D5:2 D5:2 B4:2 G4:2",
  "G4:4 C5:2 E5:2 G5:4 -:4",
]
export const SONG: Bar[] = [...A, ...A2, ...B, ...A.map((b, i) => ({ ...b, harmony: HARMONY[i] }))]

const CHORDS: Record<string, string[]> = {
  C: ["C", "E", "G"], Am: ["A", "C", "E"], F: ["F", "A", "C"], G: ["G", "B", "D"],
  Em: ["E", "G", "B"], Fm: ["F", "G#", "C"], G7: ["G", "B", "F"],
}
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
const midi = (n: string) => NAMES.indexOf(n.slice(0, -1)) + (Number(n.slice(-1)) + 1) * 12
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)
/** The octave of a pitch name that lands at or above `low`. */
const above = (name: string, low: number) => low + ((NAMES.indexOf(name) - low) % 12 + 12) % 12

/** Plays the whole tune into one array of samples. Tails wrap to the start, so it loops without a seam. */
export function renderSong(): Float32Array<ArrayBuffer> {
  const total = Math.round(SONG.length * 16 * STEP * RATE)
  const out = new Float32Array(total)
  const add = (i: number, v: number) => {
    out[i < total ? i : i - total] += v
  }

  // duty 0 is the soft triangle used for bass; otherwise a pulse wave with its corners rounded to avoid aliasing
  const note = (m: number, step: number, len: number, duty: number, vol: number, sustain: number, gate = 0.9) => {
    const from = Math.round(step * STEP * RATE)
    const n = Math.floor(len * STEP * gate * RATE)
    const base = hz(m) / RATE
    const attack = 0.004 * RATE
    const release = 0.014 * RATE
    const fall = Math.pow(sustain, 1 / (0.26 * RATE))
    const wobble = len >= 6 && duty > 0
    let phase = 0
    let env = 1
    let inc = base
    const blep = (p: number) => (p < inc ? 2 * (p / inc) - (p / inc) ** 2 - 1 : p > 1 - inc ? ((p - 1) / inc) ** 2 + 2 * ((p - 1) / inc) + 1 : 0)
    for (let i = 0; i < n; i++) {
      if (wobble && i % 32 === 0) {
        const t = i / RATE
        inc = base * (1 + 0.005 * Math.min(1, Math.max(0, (t - 0.2) / 0.15)) * Math.sin(t * 5.5 * 2 * Math.PI))
      }
      let v
      if (duty === 0) v = 4 * Math.abs(phase - 0.5) - 1
      else {
        const back = phase + 1 - duty
        v = (phase < duty ? 1 : -1) + blep(phase) - blep(back >= 1 ? back - 1 : back) + 1 - 2 * duty
      }
      if (env > sustain) env *= fall
      add(from + i, v * vol * env * Math.min(1, i / attack, (n - i) / release))
      phase += inc
      if (phase >= 1) phase -= 1
    }
  }

  // drums: the hardware's shift-register noise, with the lows taken out
  let seed = 0x7fff
  const drum = (step: number, vol: number, dur: number, soft: number) => {
    const from = Math.round(step * STEP * RATE)
    const n = Math.floor(dur * RATE)
    let low = 0
    for (let i = 0; i < n; i++) {
      seed = (seed >> 1) | (((seed ^ (seed >> 1)) & 1) << 14)
      const v = seed & 1 ? 1 : -1
      low += (v - low) * soft
      add(from + i, (v - low) * vol * Math.exp((-5 * i) / n))
    }
  }
  const kick = (step: number) => {
    const from = Math.round(step * STEP * RATE)
    const n = Math.floor(0.13 * RATE)
    let phase = 0
    for (let i = 0; i < n; i++) {
      phase += (48 + 102 * Math.exp((-9 * i) / n)) / RATE
      add(from + i, Math.sin(phase * 2 * Math.PI) * 0.26 * Math.exp((-4.5 * i) / n) * Math.min(1, (n - i) / 200))
    }
  }

  const line = (text: string, start: number, play: (m: number, step: number, len: number) => void) => {
    let at = start
    for (const token of text.split(" ")) {
      const [p, l] = token.split(":")
      if (p !== "-") play(midi(p), at, Number(l))
      at += Number(l)
    }
  }

  SONG.forEach((bar, i) => {
    const at = i * 16
    const middle = i >= 16 && i < 24
    line(bar.lead, at, (m, s, l) => note(m, s, l, middle ? 0.5 : 0.25, middle ? 0.13 : 0.12, 0.5))

    const chords = bar.chord.split(" ")
    const each = 16 / chords.length
    chords.forEach((name, c) => {
      const [root, third, fifth] = CHORDS[name]
      const from = at + c * each
      const low = above(root, 40)
      const five = above(fifth, low)
      // bass bounces between the root, its octave and the fifth
      const walk = [low, low + 12, five, low + 12]
      for (let s = 0; s < each; s += 2) note(walk[(s / 2) % 4], from + s, 2, 0, 0.27, 0.55, 0.8)
      if (bar.harmony) return
      const tones = [above(root, 60), above(third, 60), above(fifth, 60)].sort((x, y) => x - y)
      if (middle) for (let s = 0; s < each; s++) note(tones[[0, 1, 2, 1][s % 4]], from + s, 1, 0.25, 0.035, 0.5)
      else for (let s = 2; s < each; s += 4) for (const m of tones.slice(0, 2)) note(m, from + s, 1.6, 0.5, 0.034, 0.4)
    })
    if (bar.harmony) line(bar.harmony, at, (m, s, l) => note(m, s, l, 0.5, 0.06, 0.5))

    kick(at)
    kick(at + 8)
    if (i % 2) kick(at + 10)
    drum(at + 4, 0.09, 0.12, 0.25)
    drum(at + 12, 0.09, 0.12, 0.25)
    for (let s = 2; s < 16; s += 4) drum(at + s, 0.035, 0.04, 0.6)
    if (i % 8 === 7) for (const s of [13, 14, 15]) drum(at + s, 0.055, 0.07, 0.25)
  })

  // Take the edge off, the way a tiny speaker does. The first lap only warms the filter up.
  const k = 1 - Math.exp((-2 * Math.PI * 5200) / RATE)
  let a = 0
  let b = 0
  for (let i = total - 2000; i < total; i++) b += ((a += (out[i] - a) * k) - b) * k
  for (let i = 0; i < total; i++) out[i] = b += ((a += (out[i] - a) * k) - b) * k
  return out
}

/** Off until asked. The tune is worked out the first time it is switched on. */
export function createMusic(context: () => AudioContext) {
  let buffer: AudioBuffer | null = null
  let playing: { src: AudioBufferSourceNode; vol: GainNode } | null = null
  return {
    get on() {
      return playing !== null
    },
    toggle() {
      const ctx = context()
      if (playing) {
        const { src, vol } = playing
        vol.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
        src.stop(ctx.currentTime + 0.25)
        playing = null
        return
      }
      if (!buffer) {
        const song = renderSong()
        buffer = ctx.createBuffer(1, song.length, RATE)
        buffer.copyToChannel(song, 0)
      }
      const src = ctx.createBufferSource()
      const vol = ctx.createGain()
      src.buffer = buffer
      src.loop = true
      vol.gain.value = 0.55
      src.connect(vol).connect(ctx.destination)
      src.start(ctx.currentTime + 0.08)
      playing = { src, vol }
    },
  }
}
