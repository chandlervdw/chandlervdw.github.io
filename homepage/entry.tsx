import { hydrateRoot } from "react-dom/client"
import { GameBoy } from "./GameBoy"

hydrateRoot(document.getElementById("root")!, <GameBoy />)
