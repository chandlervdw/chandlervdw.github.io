// A tiny handheld: 160x144 framebuffer, four shades, 8x8 tiles, 60 ticks a second.
// Nothing here is anti-aliased or scaled; the canvas is only ever enlarged by whole device pixels.
import { PORTRAIT, PORTRAIT_SMALL } from "./avatar"
import { Bits, EXTRA, FONT, WORDS } from "./bitmaps"
import * as C from "./content"
import { createMusic } from "./music"

export const W = 160
export const H = 144

export type Btn = "up" | "down" | "left" | "right" | "a" | "b" | "start" | "select"
export type Zone = { x: number; y: number; w: number; h: number; href: string; label: string; index: number }
type Hit = { x: number; y: number; w: number; h: number; tap: () => void; hover?: () => void }
type Scene = {
  draw: () => void
  press: (b: Btn) => void
  tick?: () => void
}

const PALETTES = [
  { name: "GREEN", c: ["#9bbc0f", "#6f8f16", "#306230", "#0f380f"] },
  { name: "GRAY", c: ["#c4cfa1", "#8b956d", "#4d533c", "#1f1f1f"] },
  { name: "GLOW", c: ["#00d9b0", "#00a98a", "#006e5b", "#00382f"] },
]
const SPEEDS = [
  { name: "SLOW", ticks: 6 },
  { name: "MID", ticks: 3 },
  { name: "FAST", ticks: 1 },
]
const SAVE_KEY = "vdw-options"

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const unpack = (b: Bits) => b.d.map((row) => BigInt("0x" + row).toString(2).padStart(b.w, "0"))

export function wrap(text: string, width: number) {
  const out: string[] = []
  for (const para of text.split("\n")) {
    let line = ""
    for (const word of para.split(" ")) {
      if (line && line.length + 1 + word.length > width) {
        out.push(line)
        line = word
      } else line = line ? line + " " + word : word
    }
    out.push(line)
  }
  return out
}

export function createEngine(
  canvas: HTMLCanvasElement,
  on: { zones: (z: Zone[]) => void; open: (href: string) => void; palette: (colors: string[]) => void }
) {
  const ctx = canvas.getContext("2d")!
  const off = document.createElement("canvas")
  off.width = W
  off.height = H
  const offCtx = off.getContext("2d")!
  const image = offCtx.createImageData(W, H)
  const fb = new Uint8Array(W * H)
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches

  const words: Record<string, string[]> = {}
  for (const k in WORDS) words[k] = unpack(WORDS[k])

  // ---------- options ----------
  const opt = { sound: true, speed: 1, color: 0 }
  try {
    const o = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}")
    if (typeof o.sound === "boolean") opt.sound = o.sound
    if (SPEEDS[o.speed]) opt.speed = o.speed
    if (PALETTES[o.color]) opt.color = o.color
  } catch {}
  let colors = PALETTES[opt.color].c.map(rgb)
  const applyOptions = () => {
    colors = PALETTES[opt.color].c.map(rgb)
    on.palette(PALETTES[opt.color].c)
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(opt))
    } catch {}
  }

  // ---------- sound: one square-wave channel ----------
  let audio: AudioContext | null = null
  const speaker = () => {
    audio ??= new AudioContext()
    if (audio.state !== "running") void audio.resume()
    return audio
  }
  const tone = (notes: [number, number][]) => {
    if (!opt.sound) return
    try {
      const audio = speaker()
      let t = audio.currentTime
      for (const [freq, dur] of notes) {
        const osc = audio.createOscillator()
        const gain = audio.createGain()
        osc.type = "square"
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.03, t)
        gain.gain.linearRampToValueAtTime(0.0001, t + dur)
        osc.connect(gain).connect(audio.destination)
        osc.start(t)
        osc.stop(t + dur)
        t += dur * 0.8
      }
    } catch {}
  }
  const sfx = {
    move: () => tone([[660, 0.05]]),
    ok: () => tone([[880, 0.05], [1320, 0.09]]),
    back: () => tone([[520, 0.05], [350, 0.08]]),
    start: () => tone([[1047, 0.08], [2093, 0.4]]),
  }

  const music = createMusic(speaker)
  const toggleMusic = () => {
    try {
      music.toggle()
    } catch {}
  }
  // Nobody wants a tune coming from a tab they can't see.
  const onHide = () => {
    if (!audio || !music.on) return
    if (document.hidden) void audio.suspend()
    else void audio.resume()
  }
  document.addEventListener("visibilitychange", onHide)

  // ---------- drawing ----------
  const px = (x: number, y: number, c: number) => {
    if (x >= 0 && x < W && y >= 0 && y < H) fb[y * W + x] = c
  }
  const rect = (x: number, y: number, w: number, h: number, c: number) => {
    for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) fb.fill(c, j * W + Math.max(0, x), j * W + Math.max(0, Math.min(W, x + w)))
  }
  const text = (s: string, x: number, y: number, c = 3) => {
    for (const ch of s) {
      const extra = EXTRA.indexOf(ch)
      const g = extra >= 0 ? 95 + extra : ch.charCodeAt(0) - 32
      for (let j = 0; j < 8; j++) {
        const row = parseInt(FONT.slice(g * 16 + j * 2, g * 16 + j * 2 + 2), 16)
        for (let i = 0; i < 8; i++) if (row & (128 >> i)) px(x + i, y + j, c)
      }
      x += 8
    }
  }
  const center = (s: string, y: number, c = 3, x0 = 0, w = W) => text(s, x0 + ((w - s.length * 8) >> 1), y, c)
  const bits = (rows: string[], x: number, y: number, c: number) =>
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) if (r[i] === "1") px(x + i, y + j, c)
    })
  const sprite = (rows: string[], x: number, y: number) =>
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) if (r[i] !== ".") px(x + i, y + j, +r[i])
    })
  const arrow = (x: number, y: number, dir: "r" | "l" | "d", c = 3) => {
    for (let i = 0; i < 4; i++)
      if (dir === "d") rect(x + i, y + 2 + i, 7 - i * 2, 1, c)
      else rect(dir === "r" ? x + 1 + i : x + 5 - i, y + i, 1, 7 - i * 2, c)
  }
  // Menu window, measured in tiles. Double rule, notched corners.
  const box = (tx: number, ty: number, tw: number, th: number) => {
    const x = tx * 8, y = ty * 8, w = tw * 8, h = th * 8
    rect(x, y, w, h, 0)
    const ring = (n: number, t: number, c: number) => {
      rect(x + n, y + n, w - 2 * n, t, c)
      rect(x + n, y + h - n - t, w - 2 * n, t, c)
      rect(x + n, y + n, t, h - 2 * n, c)
      rect(x + w - n - t, y + n, t, h - 2 * n, c)
    }
    ring(1, 2, 3)
    ring(4, 1, 2)
    for (const [cx, cy] of [[1, 1], [w - 3, 1], [1, h - 3], [w - 3, h - 3]]) rect(x + cx, y + cy, 2, 2, 0)
    for (const [cx, cy] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]]) px(x + cx, y + cy, 3)
  }
  // ---------- state ----------
  let frame = 0
  let play = 0
  let hits: Hit[] = []
  let zones: Zone[] = []
  let zoneKey = ""
  let scene: Scene
  let fade: { t: number; next: (() => void) | null } | null = null

  const go = (make: () => Scene) => {
    const next = () => {
      scene = make()
    }
    if (calm) return next()
    fade = { t: 0, next }
  }

  // Letter-by-letter message window: A finishes the page, then turns it.
  const dialog = (pages: string[], width = 18) => {
    let page = 0
    let shown = 0
    let idle = 0
    let lines = wrap(pages[0], width)
    const total = () => lines.join("").length
    if (calm) shown = 999
    return {
      tick() {
        if (shown >= total()) idle++
        else if (frame % SPEEDS[opt.speed].ticks === 0) shown++
      },
      /** Has the finished page been up long enough to read? */
      rested: () => idle > 150,
      /** Returns false when there is nothing left to show. */
      next() {
        if (shown < total()) {
          shown = total()
          return true
        }
        if (page === pages.length - 1) return false
        lines = wrap(pages[++page], width)
        shown = calm ? 999 : 0
        idle = 0
        return true
      },
      draw(x: number, y: number, gap: number) {
        let left = shown
        lines.forEach((l, i) => {
          text(l.slice(0, Math.max(0, left)), x, y + i * gap)
          left -= l.length
        })
        if (shown >= total() && page < pages.length - 1 && frame % 40 < 26) {
          rect(143, 128, 13, 5, 0)
          arrow(146, 126, "d")
        }
      },
    }
  }

  const list = (
    items: { label: string; href?: string }[],
    x: number, y: number, w: number, gap: number,
    cur: number, set: (i: number) => void, act: () => void
  ) => {
    items.forEach((it, i) => {
      const iy = y + i * gap
      if (i === cur) arrow(x, iy, "r")
      text(it.label, x + 10, iy)
      const zone = { x: x - 3, y: iy - 3, w, h: gap }
      if (it.href) zones.push({ ...zone, href: it.href, label: it.label, index: i })
      hits.push({ ...zone, tap: () => { set(i); act() }, hover: () => set(i) })
    })
  }
  const step = (cur: number, b: Btn, n: number) => (b === "down" ? (cur + 1) % n : b === "up" ? (cur + n - 1) % n : cur)

  const frameBars = (title: string, action = "") => {
    rect(0, 0, W, H, 1)
    rect(0, 0, W, 8, 3)
    center(title, 0, 0)
    rect(0, 136, W, 8, 3)
    text("B:BACK", 4, 136, 0)
    if (action) text("A:" + action, 156 - (action.length + 2) * 8, 136, 0)
    hits.push({ x: 0, y: 132, w: 64, h: 12, tap: () => press("b") })
  }
  const toMenu = () => {
    sfx.back()
    go(menu)
  }

  // ---------- scenes ----------
  const boot = (): Scene => {
    let t = 0
    return {
      tick() {
        if (++t === 210) go(title)
      },
      draw() {
        rect(0, 0, W, H, 0)
        const y = calm ? 58 : Math.min(58, -24 + Math.floor(t * 0.7))
        bits(words.vdw, 50, y, 3)
        if (y === 58) center("CHANDLERVDW.COM", 128, 2)
      },
      press() {
        if (!fade) go(title)
      },
    }
  }

  const ridge = (x: number, a: number, b: number, c: number) =>
    Math.round(a * Math.sin(x * 0.045 + c) + b * Math.sin(x * 0.11 + c * 2.3))

  const title = (): Scene => {
    let pressed = 0
    return {
      tick() {
        if (pressed && ++pressed === 48) go(menu)
      },
      draw() {
        const t = calm ? 0 : frame
        rect(0, 0, W, H, 0)
        // sun, setting behind the hills
        for (let j = -15; j <= 15; j++) {
          const half = Math.round(Math.sqrt(240 - j * j))
          if (j < 2 || j % 4 !== 0) rect(116 - half, 72 + j, half * 2, 1, 1)
        }
        // clouds
        const cloud = (x: number, y: number) => {
          rect(x + 4, y, 10, 2, 1)
          rect(x, y + 2, 22, 2, 1)
        }
        cloud(((t >> 4) % 190) - 26, 60)
        cloud((((t >> 5) + 90) % 190) - 26, 68)
        // two ranges of hills
        for (let x = 0; x < W; x++) {
          const far = 79 + ridge(x, 5, 2, 0.6)
          for (let y = far; y < 92; y++) px(x, y, y === far || (x + y) % 2 ? 2 : 1)
          const near = 87 + ridge(x, 2, 1, 3.1)
          for (let y = near; y < 92; y++) px(x, y, 3)
        }
        // the water: each scanline drifts at its own speed
        for (let y = 92; y < H; y++) {
          const d = y - 92
          rect(0, y, W, 1, d < 5 ? 1 : d < 16 ? 2 : 3)
          if (d === 5 || d === 16) for (let x = d % 2; x < W; x += 2) px(x, y, d === 5 ? 1 : 2)
          if (d % 3 === 1) {
            const period = 26 + d
            const shift = Math.floor(t * (0.05 + d * 0.006)) + d * 17
            const len = 4 + (d >> 2)
            for (let x = 0; x < W; x++) if ((x + shift) % period < len && !(y > 111 && y < 124) && y < 132) px(x, y, d < 16 ? 0 : 2)
          }
        }
        boat(38, 71 + (Math.floor(t / 36) % 2))
        // logo, set in Cubano
        bits(words.chandler, 10, 14, 1)
        bits(words.chandler, 9, 13, 2)
        bits(words.chandler, 8, 12, 3)
        center("VAN DE WATER", 42)
        const on = pressed ? pressed % 8 < 4 : calm || frame % 60 < 38
        if (on) center("PRESS START", 114, 0)
        center("©2026 CHANDLER VDW", 134, 1)
        hits.push({ x: 0, y: 0, w: W, h: H, tap: () => press("start") })
      },
      press(b) {
        if (pressed || (b !== "start" && b !== "a")) return
        sfx.start()
        if (calm) go(menu)
        else pressed = 1
      },
    }
  }
  const boat = (x: number, y: number) => {
    for (let i = 0; i < 20; i++) {
      // sails
      rect(x + 19, y + i, Math.floor(i * 0.75) + 1, 1, 0)
      px(x + 19 + Math.floor(i * 0.75), y + i, 3)
      if (i > 4) {
        rect(x + 16 - Math.floor((i - 4) * 0.7), y + i, Math.floor((i - 4) * 0.7), 1, 0)
        px(x + 16 - Math.floor((i - 4) * 0.7), y + i, 3)
      }
    }
    rect(x + 6, y + 20, 11, 1, 3)
    rect(x + 18, y + 20, 16, 1, 3)
    rect(x + 17, y - 2, 1, 26, 3)
    rect(x + 18, y - 2, 5, 3, 3) // pennant
    for (let j = 0; j < 6; j++) rect(x + 2 + j, y + 23 + j, 34 - j * 2, 1, j === 1 ? 0 : 3)
  }

  let menuCur = 0
  const PAGES: Record<string, () => Scene> = {}
  const menu = (): Scene => {
    const say = () => {
      const it = C.MENU[menuCur]
      return dialog([it.id === "music" ? (music.on ? "NOW PLAYING.\nA:STOP" : "OFF. PRESS A FOR A TUNE.") : it.note])
    }
    let was = music.on
    let note = say()
    const set = (i: number) => {
      if (i === menuCur) return
      menuCur = i
      note = say()
      sfx.move()
    }
    const act = () => {
      if (C.MENU[menuCur].id === "music") {
        toggleMusic()
        return
      }
      sfx.ok()
      go(PAGES[C.MENU[menuCur].id])
    }
    return {
      tick() {
        // the M key can flip the music from anywhere
        if (music.on !== was) {
          was = music.on
          note = say()
        }
        note.tick()
      },
      draw() {
        rect(0, 0, W, H, 1)
        box(0, 0, 11, 13)
        list(C.MENU as unknown as { label: string }[], 9, 13, 76, 14, menuCur, set, act)
        if (music.on) {
          // a little eighth note, nodding along
          const y = 13 + C.MENU.findIndex((it) => it.id === "music") * 14 - (calm ? 0 : (frame >> 4) & 1)
          rect(70, y, 1, 6, 3)
          rect(71, y, 2, 1, 3)
          rect(73, y + 1, 1, 2, 3)
          rect(67, y + 5, 4, 2, 3)
        }
        box(11, 0, 9, 8)
        sprite(PORTRAIT_SMALL, 93, 5)
        box(11, 8, 9, 5)
        text("TIME", 96, 73)
        const s = Math.floor(play / 60)
        text(`${String(Math.floor(s / 60)).padStart(2, " ")}:${String(s % 60).padStart(2, "0")}`, 112, 87)
        box(0, 13, 20, 5)
        note.draw(9, 113, 13)
      },
      press(b) {
        if (b === "a" || b === "start") act()
        else if (b === "b" || b === "select") {
          sfx.back()
          go(title)
        } else set(step(menuCur, b, C.MENU.length))
      },
    }
  }

  PAGES.about = () => {
    const d = dialog(C.ABOUT)
    return {
      tick: () => d.tick(),
      draw() {
        frameBars("CHANDLER", "NEXT")
        box(0, 1, 11, 10)
        sprite(PORTRAIT, 5, 13)
        box(11, 1, 9, 10)
        text("DESIGN", 97, 20)
        text("CODE", 97, 34)
        text("FONTS", 97, 48)
        rect(97, 61, 54, 1, 2)
        text("GVL,SC", 97, 68, 2)
        box(0, 11, 20, 6)
        d.draw(9, 95, 13)
        hits.push({ x: 64, y: 8, w: 96, h: 136, tap: () => press("a") }, { x: 0, y: 8, w: 64, h: 124, tap: () => press("a") })
      },
      press(b) {
        if (b === "b" || b === "select") toMenu()
        else if (b === "a" || b === "start") {
          if (d.next()) sfx.move()
          else toMenu()
        }
      },
    }
  }

  let workCur = 0
  PAGES.work = () => {
    let cur = workCur
    let d = dialog(C.WORK[cur].pages)
    const set = (i: number) => {
      if (i === cur) return
      cur = workCur = i
      d = dialog(C.WORK[i].pages)
      sfx.move()
    }
    const act = () => {
      const w = C.WORK[cur]
      if (w.goto) {
        sfx.ok()
        go(PAGES[w.goto])
      } else {
        sfx.move()
        if (!d.next()) d = dialog(w.pages)
      }
    }
    return {
      tick: () => d.tick(),
      draw() {
        frameBars("WORK", "MORE")
        box(0, 1, 20, 10)
        // Tapping the selected job turns its page; tapping another just selects it.
        list(C.WORK, 9, 19, 146, 16, cur, set, act)
        C.WORK.forEach((w, i) => w.tag && text(w.tag, 127, 19 + i * 16, 2))
        box(0, 11, 20, 6)
        d.draw(9, 99, 14)
        hits.push({ x: 64, y: 88, w: 96, h: 56, tap: act }, { x: 0, y: 88, w: 64, h: 44, tap: act })
      },
      press(b) {
        if (b === "b" || b === "select") toMenu()
        else if (b === "a" || b === "start") act()
        else set(step(cur, b, C.WORK.length))
      },
    }
  }

  // Cubano and Pick'em share a layout: picture on top, links, then a message.
  const product = (name: string, copy: string[], links: C.LinkItem[], art: () => void, side?: (d: number) => void, parent?: string) => (): Scene => {
    let cur = 0
    const d = dialog(copy)
    const set = (i: number) => {
      if (i === cur) return
      cur = i
      sfx.move()
    }
    const open = () => {
      sfx.ok()
      on.open(links[cur].href)
    }
    return {
      tick() {
        d.tick()
        if (d.rested()) d.next()
      },
      draw() {
        frameBars(name, "OPEN")
        art()
        box(0, 8, 20, 4)
        list(links, 9, links.length > 1 ? 71 : 76, 146, 11, cur, set, open)
        box(0, 12, 20, 5)
        d.draw(9, 105, 13)
        hits.push({ x: 0, y: 96, w: W, h: 36, tap: () => d.next() }, { x: 80, y: 132, w: 80, h: 12, tap: open })
      },
      press(b) {
        if (b === "b" || b === "select") {
          if (!parent) return toMenu()
          sfx.back()
          go(PAGES[parent])
        }
        else if (b === "a" || b === "start") open()
        else if (b === "left" || b === "right") side?.(b === "right" ? 1 : 3)
        else set(step(cur, b, links.length))
      },
    }
  }

  const STYLES = [["regular", "REGULAR"], ["italic", "ITALIC"], ["sharp", "SHARP"], ["sharpitalic", "SHARP ITALIC"]]
  let style = 0
  const swap = (d: number) => {
    style = (style + d) % 4
    sfx.move()
  }
  PAGES.cubano = product("CUBANO", C.CUBANO_TEXT, C.CUBANO_LINKS, () => {
    box(0, 1, 20, 7)
    const [key, name] = STYLES[style]
    bits(words[key], 21, 17, 1)
    bits(words[key], 20, 16, 3)
    center(name, 48, 2)
    arrow(12, 48, "l")
    arrow(141, 48, "r")
    hits.push({ x: 0, y: 8, w: 80, h: 56, tap: () => swap(3) }, { x: 80, y: 8, w: 80, h: 56, tap: () => swap(1) })
  }, swap)

  PAGES.pickem = product("PICK'EM CLUB", C.PICKEM_TEXT, C.PICKEM_LINKS, () => {
    box(0, 1, 7, 7)
    // trophy
    const x = 28, y = 17
    for (let j = 0; j < 18; j++) {
      const half = j < 9 ? 10 : 10 - Math.round((j - 8) * 0.85)
      rect(x - half, y + j, half * 2, 1, 3)
      if (j > 1 && half > 3) {
        rect(x - half + 2, y + j, half * 2 - 4, 1, 1)
        rect(x - half + 3, y + j, 3, 1, 0)
      }
    }
    for (const s of [-1, 1]) {
      const ex = s < 0 ? x - 15 : x + 10
      rect(ex, y + 2, 5, 2, 3)
      rect(ex, y + 9, 5, 2, 3)
      rect(s < 0 ? ex : ex + 3, y + 2, 2, 9, 3)
    }
    rect(x - 2, y + 18, 4, 7, 3)
    rect(x - 8, y + 25, 16, 6, 3)
    rect(x - 5, y + 27, 10, 1, 0)
    box(7, 1, 13, 7)
    text("PICK'EM", 65, 17)
    text("CLUB", 65, 28)
    rect(65, 39, 86, 1, 2)
    text("CO-FOUNDER", 65, 45, 2)
  }, undefined, "work")

  let contactCur = 0
  PAGES.contact = () => {
    let d = dialog([C.CONTACT[contactCur].note])
    const set = (i: number) => {
      if (i === contactCur) return
      contactCur = i
      d = dialog([C.CONTACT[i].note])
      sfx.move()
    }
    const open = () => {
      sfx.ok()
      on.open(C.CONTACT[contactCur].href)
    }
    return {
      tick: () => d.tick(),
      draw() {
        frameBars("CONTACT", "OPEN")
        box(0, 1, 20, 11)
        list(C.CONTACT, 9, 16, 146, 13, contactCur, set, open)
        box(0, 12, 20, 5)
        d.draw(9, 105, 13)
        hits.push({ x: 80, y: 96, w: 80, h: 48, tap: open })
      },
      press(b) {
        if (b === "b" || b === "select") toMenu()
        else if (b === "a" || b === "start") open()
        else set(step(contactCur, b, C.CONTACT.length))
      },
    }
  }

  PAGES.option = () => {
    let cur = 0
    const change = (d: number) => {
      if (cur === 0) opt.sound = !opt.sound
      if (cur === 1) opt.speed = (opt.speed + d + 3) % 3
      if (cur === 2) opt.color = (opt.color + d + 3) % 3
      applyOptions()
      sfx.ok()
    }
    const set = (i: number) => {
      if (i !== cur) sfx.move()
      cur = i
    }
    return {
      draw() {
        frameBars("OPTION", "CHANGE")
        box(0, 1, 20, 9)
        list([{ label: "SOUND" }, { label: "TEXT" }, { label: "COLOR" }], 9, 20, 146, 18, cur, set, () => change(1))
        ;[opt.sound ? "ON" : "OFF", SPEEDS[opt.speed].name, PALETTES[opt.color].name].forEach((v, i) => {
          center(v, 20 + i * 18, 3, 92, 44)
          if (i === cur) {
            arrow(82, 20 + i * 18, "l")
            arrow(139, 20 + i * 18, "r")
          }
        })
        box(0, 10, 20, 7)
        for (let i = 0; i < 4; i++) {
          rect(14 + i * 34, 92, 30, 32, 3)
          rect(16 + i * 34, 94, 26, 28, i)
        }
        hits.push({ x: 72, y: 80, w: 88, h: 64, tap: () => change(1) })
      },
      press(b) {
        if (b === "b" || b === "select" || b === "start") toMenu()
        else if (b === "a" || b === "right") change(1)
        else if (b === "left") change(-1)
        else set(step(cur, b, 3))
      },
    }
  }

  // ---------- loop ----------
  function press(b: Btn) {
    if (!fade) scene.press(b)
  }

  const render = () => {
    hits = []
    zones = []
    scene.draw()
    // Fades step the whole palette toward white, the way the hardware did it.
    const lift = fade ? (fade.next ? Math.min(3, fade.t >> 2) : Math.max(0, 3 - (fade.t >> 2))) : 0
    const data = image.data
    for (let i = 0; i < fb.length; i++) {
      const c = colors[Math.max(0, fb[i] - lift)]
      data[i * 4] = c[0]
      data[i * 4 + 1] = c[1]
      data[i * 4 + 2] = c[2]
      data[i * 4 + 3] = 255
    }
    offCtx.putImageData(image, 0, 0)
    // Slow LCD: each frame only covers part of the last one, so motion smears slightly.
    ctx.globalAlpha = calm ? 1 : 0.55
    ctx.drawImage(off, 0, 0)

    const key = zones.map((z) => z.href + z.y).join()
    if (key !== zoneKey) {
      zoneKey = key
      on.zones(zones)
    }
  }

  const tick = () => {
    frame++
    play++
    if (fade) {
      fade.t++
      if (fade.next && fade.t >= 16) {
        fade.next()
        fade = { t: 0, next: null }
      } else if (!fade.next && fade.t >= 12) fade = null
    } else scene.tick?.()
  }

  let raf = 0
  let last = performance.now()
  let debt = 0
  const loop = (now: number) => {
    debt = Math.min(debt + now - last, 100)
    last = now
    while (debt >= 1000 / 60) {
      tick()
      debt -= 1000 / 60
    }
    render()
    raf = requestAnimationFrame(loop)
  }

  scene = boot()
  on.palette(PALETTES[opt.color].c)
  raf = requestAnimationFrame(loop)

  const at = (x: number, y: number) => hits.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h)
  return {
    press,
    toggleMusic,
    tap(x: number, y: number) {
      if (!fade) (at(x, y)?.tap ?? (() => scene.press("a")))()
    },
    hover(x: number, y: number) {
      if (fade) return false
      const h = at(x, y)
      h?.hover?.()
      return !!h
    },
    stop() {
      cancelAnimationFrame(raf)
      document.removeEventListener("visibilitychange", onHide)
      void audio?.close()
    },
  }
}
