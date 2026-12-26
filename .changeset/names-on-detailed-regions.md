---
"@borrowdale/geo": patch
---

Find the place of a name or a value faster on a region of many positions. Where the middle of a region had no room, the search went over all of its borders for each of some 500 places: a region drawn with 100,000 positions took up to 3 seconds more with a name than without, and now takes about half a second more at most. One whose name had room at the next place tried can take a few tenths of a second longer than before. Every label stays where it was.
