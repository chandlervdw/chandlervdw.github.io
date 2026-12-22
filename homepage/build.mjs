// Bundles the homepage into a single file: ../index.html
import { build } from "esbuild"
import { readFile, writeFile } from "node:fs/promises"

const shared = { bundle: true, write: false, jsx: "automatic", outdir: "out", define: { "process.env.NODE_ENV": '"production"' } }

const client = await build({ ...shared, entryPoints: ["entry.tsx"], minify: true, target: "es2020" })
const file = (ext) => client.outputFiles.find((f) => f.path.endsWith(ext)).text

// Render the markup ahead of time so the text is there for search engines and without JavaScript.
const server = await build({
  ...shared,
  platform: "node",
  format: "cjs",
  loader: { ".css": "empty" },
  stdin: {
    contents: `import { renderToString } from "react-dom/server"; import { GameBoy } from "./GameBoy"; module.exports = renderToString(<GameBoy />)`,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
})
const { createRequire } = await import("node:module")
const mod = { exports: "" }
new Function("module", "exports", "require", server.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url))

const parts = { CSS: file(".css"), HTML: mod.exports, JS: file(".js").replaceAll("</script", "<\\/script") }
const page = (await readFile("template.html", "utf8")).replace(/<!--(CSS|HTML|JS)-->/g, (_, k) => parts[k])
await writeFile("../index.html", page)
console.log(`index.html: ${(page.length / 1024).toFixed(0)} KB`)
