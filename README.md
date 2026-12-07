# Boggle Master AI

Open index.html in a current browser with coach.js, words.js, and familiar.js beside it.

1. Choose 60, 120, or 180 seconds and a 3×3, 4×4, or 5×5 board, then start a round. Swipe across neighboring tiles and lift to submit on touch screens. Typing and individual tile presses also work.
2. Replay missed words. The first review words can include extensions of words you already found.
3. Start a targeted drill. Before the coach has enough data, drills bring back individual misses. Once the last five eligible full rounds contain at least three missed extensions and at least three eligible full rounds, drills focus on extending words you already found.
4. Track words found and the fraction of reachable extensions you find on full rounds. Compare full rounds with matching board sizes and timers. Early finishes and drills are excluded from these metrics.

The app stores the latest 100 session logs on this browser. No account is required. The practice dictionary uses lowercase entries of three to eight letters from Webster's Second International (web2), plus a small set of training words. Accepted words and board distributions may differ from Boggle Party.

For convenient iPhone access, host these files together and open the site in Safari. With GitHub Pages, select Settings → Pages → Deploy from a branch, then main and /(root).

Review priority uses a bundled subset of the 2026.02.25 ESDB US standard list as a familiarity signal. The underlying accepted-word list stays the same. Lucide icons are bundled in the page. Motion 11.11.13 is loaded asynchronously from jsDelivr, with browser-native animation as a fallback. Reduced-motion settings are respected. See THIRD-PARTY-NOTICES.txt for attribution.
