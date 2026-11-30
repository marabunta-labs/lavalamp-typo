import { Coiny, Fredoka } from "next/font/google";

// Typefaces the letters in the wax can be set in. The layout puts their variables on <html>
// so that their @font-face rules are in the page; the canvas then draws with their family.
export const coiny = Coiny({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--font-coiny" });
export const fredoka = Fredoka({ weight: "700", subsets: ["latin", "latin-ext"], variable: "--font-fredoka" });
