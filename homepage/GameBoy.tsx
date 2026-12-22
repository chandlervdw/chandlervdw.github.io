
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { ABOUT, CONTACT, CUBANO_LINKS, CUBANO_TEXT, PICKEM_LINKS, PICKEM_TEXT, WORK } from "./content"
import { Btn, H, W, Zone, createEngine } from "./engine"
import "./gameboy.css"

const KEYS: Record<string, Btn> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right",
  x: "a", " ": "a", z: "b",
  Enter: "start", Escape: "b", Backspace: "b", Shift: "select",
}
const external = (href: string) => (href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})

export function GameBoy() {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const links = useRef<HTMLDivElement>(null)
  const engine = useRef<ReturnType<typeof createEngine> | null>(null)
  const [zones, setZones] = useState<Zone[]>([])

  // One screen pixel is always a whole number of device pixels.
  useLayoutEffect(() => {
    const fit = () => {
      const dpr = window.devicePixelRatio || 1
      const n = Math.max(1, Math.floor(Math.min((window.innerWidth * dpr) / W, (window.innerHeight * dpr) / H)))
      root.current?.style.setProperty("--u", `${n / dpr}px`)
      root.current?.style.setProperty("--hair", `${1 / dpr}px`)
    }
    fit()
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [])

  useEffect(() => {
    const e = createEngine(canvas.current!, {
      zones: setZones,
      // Click the real link so the browser treats it as an ordinary visit.
      open: (href) => links.current?.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)?.click(),
      palette: (c) => c.forEach((v, i) => root.current?.style.setProperty(`--c${i}`, v)),
    })
    engine.current = e
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key.toLowerCase() === "m" && !ev.repeat && !ev.metaKey && !ev.ctrlKey && !ev.altKey) return e.toggleMusic()
      const b = KEYS[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key]
      if (!b || ev.metaKey || ev.ctrlKey || ev.altKey) return
      ev.preventDefault()
      if (ev.repeat && !["up", "down"].includes(b)) return
      e.press(b)
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      e.stop()
    }
  }, [])

  const point = (ev: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect()
    return [((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H] as const
  }

  return (
    <div className="gb-root" ref={root} id="main-content">
      <div
        className="gb-lcd"
        onPointerMove={(ev) => {
          if (ev.pointerType !== "mouse") return
          const hot = engine.current?.hover(...point(ev))
          ev.currentTarget.style.cursor = hot ? "pointer" : ""
        }}
        onClick={(ev) => {
          if (!(ev.target as HTMLElement).closest("a")) engine.current?.tap(...point(ev))
        }}
      >
        <canvas ref={canvas} width={W} height={H} aria-hidden />
        <div ref={links} aria-hidden>
          {zones.map((z) => (
            <a
              key={z.href}
              href={z.href}
              {...external(z.href)}
              tabIndex={-1}
              style={{ left: `calc(${z.x} * var(--u))`, top: `calc(${z.y} * var(--u))`, width: `calc(${z.w} * var(--u))`, height: `calc(${z.h} * var(--u))` }}
            />
          ))}
        </div>
      </div>

      {/* The same content as plain text, for screen readers and search engines */}
      <div className="sr-only">
        <h1>Chandler Van De Water</h1>
        <p>Designer and developer in Greenville, SC. Creator of the Cubano typeface. Co-founder of Pick&apos;em Club.</p>
        <h2>About</h2>
        <p>{ABOUT.join(" ")}</p>
        <h2>Work</h2>
        <ul>
          {WORK.map((w) => (
            <li key={w.label}>{`${w.label}: ${w.pages.join(" ")}`}</li>
          ))}
        </ul>
        <h2>Cubano</h2>
        <p>{CUBANO_TEXT.join(" ")}</p>
        <h2>Pick&apos;em Club</h2>
        <p>{PICKEM_TEXT.join(" ")}</p>
        <h2>Links</h2>
        <ul>
          {[...CUBANO_LINKS, ...PICKEM_LINKS, ...CONTACT].map((l) => (
            <li key={l.href}>
              <a href={l.href} tabIndex={-1}>{`${l.label} ${l.note}`}</a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
