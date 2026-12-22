// Everything the screens say. Text is wrapped to 18 characters; "\n" forces a line break.
export type LinkItem = { label: string; note: string; href: string }

export const MENU = [
  { id: "about", label: "ABOUT", note: "WHO IS THIS GUY?" },
  { id: "work", label: "WORK", note: "QUESTS, PAST AND PRESENT." },
  { id: "cubano", label: "CUBANO", note: "A TYPEFACE I MADE." },
  { id: "pickem", label: "PICK'EM", note: "A CLUB FOR TRASH TALKERS." },
  { id: "contact", label: "CONTACT", note: "SAY HELLO." },
  { id: "option", label: "OPTION", note: "SOUND, TEXT AND COLOR." },
] as const

export const ABOUT = [
  "HOLA! I'M CHANDLER.",
  "I DESIGN AND BUILD THINGS FOR THE WEB.",
  "I LIVE IN GREENVILLE, SC.",
  "I LOVE JESUS AND HIS PROMISES.",
  "HUSBAND TO LAUREN.",
  "DAD TO EVERLY, FINN, JUNE + JOSIE.",
  "I'M INTO BEER, BOTH CRAFT AND CHEAP,",
  "JAVASCRIPT, LIFTING, AND LAKE BURTON, GA.",
]

export const WORK = [
  { label: "FULLSTORY", tag: "NOW", pages: ["DEVELOPER"] },
  { label: "PICK'EM CLUB", tag: "NOW", pages: ["CO-FOUNDER"], goto: "pickem" },
  {
    label: "RUDDERSTACK",
    tag: "",
    pages: ["PRINCIPAL PRODUCT DESIGNER & ENG.", "REDESIGNED ACCESS MANAGEMENT.", "REBUILT THE MARKETING SITE."],
  },
  { label: "TWINTHREAD", tag: "", pages: ["PRINCIPAL OF\nFRONTEND & DESIGN", "INDUSTRIAL AI PLATFORM."] },
]

export const CUBANO_TEXT = [
  "A FRIENDLY AND CONFIDENT SANS.",
  "167 GLYPHS. FOUR STYLES. CYRILLIC.",
  "USED IT SOMEWHERE? SEND ME A PIC!",
]
export const CUBANO_LINKS: LinkItem[] = [
  { label: "CUBANOFONT.COM", note: "", href: "https://cubanofont.com" },
  { label: "BUY ME A BEER", note: "", href: "https://cash.app/$chandlervdw" },
]

export const PICKEM_TEXT = ["SPORTS PICK'EM WITH YOUR FRIENDS.", "PICK WINNERS. TALK TRASH.", "CLIMB THE BOARD."]
export const PICKEM_LINKS: LinkItem[] = [{ label: "PICK-EM.CLUB", note: "", href: "https://pick-em.club" }]

export const CONTACT: LinkItem[] = [
  { label: "EMAIL", note: "CHANDLER@\nCHANDLERVDW.COM", href: "mailto:chandler@chandlervdw.com" },
  { label: "DESIGNS", note: "DRIBBBLE\n@CHANDLERVDW", href: "https://dribbble.com/chandlervdw" },
  { label: "NONSENSE", note: "TWITTER\n@CHANDLERVDW", href: "https://twitter.com/chandlervdw" },
  { label: "CODE", note: "GITHUB\n@CHANDLERVDW", href: "https://github.com/chandlervdw" },
  { label: "RESUME STUFF", note: "LINKEDIN\n@CHANDLERVDW", href: "https://linkedin.com/in/chandlervdw" },
]
