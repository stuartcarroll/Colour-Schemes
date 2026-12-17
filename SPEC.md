# SPEC: Locked colours ("build a scheme around what I already know")

## Goal
Let the user lock one or more roles of a piece to a colour, then generate schemes
that fit those locks. Example: background locked to red, fill locked to green;
the generator returns every scheme type that works with that pairing, with the
remaining roles filled in.

## Current behaviour (for reference)
- Single file, `index.html`, served by the Cloudflare Worker `loop-schemes` at schemes.stuc.dev.
- `build(type)` picks a random base hue, then derives every role from fixed hue
  offsets per scheme type (e.g. triadic: fill = base, 3D = base+120, accent = base+240).
- Outline is always LP-104 Black. Highlight is always LP-100 White plus an optional accent.
- Background is an emulsion hex (computed, not a Loop can) plus up to three Loop sprays.

## Requirements

### Locks
1. Each of the six roles can be locked: fill, 3D, highlight/accent, outline, keyline, background.
2. A lock is either:
   - a colour family (red, orange, yellow, green, teal, blue, purple, pink, brown, grey, black, white), or
   - an exact Loop can, chosen from a searchable list (name or LP code) with a swatch.
3. Fill lock means "predominantly": the dominant fill hue sits in that family; an
   exact-can fill lock means that can must appear in the fill run.
4. Background lock applies to the wall colour: the emulsion hex and the sprays are built from the locked hue.
   An exact-can background lock puts that can in the sprays and matches the emulsion to its hue.
5. Locks can be cleared individually and all at once. With no locks, the app works as it does today
   (one card for the chosen type), apart from the wheel change in 7.

### Generation
6. Generate builds one scheme for every scheme type. A single row of tabs, always present, switches
   between them (sticky while scrolling, arrow keys work). Generate again keeps the selected type.
7. Hue maths runs on the painter's (RYB) wheel, where red sits opposite green, blue opposite
   orange and yellow opposite purple. This is one constant (`WHEEL`) and also applies with no locks.
7a. A type fits when a base hue exists that keeps every locked, coloured role within 20 degrees of a
   hue that type defines, so two locked roles are never more than 40 degrees off the ideal
   relationship (`TOL`, easy to tune). Neutral locks (black, white, grey) never rule a type out.
   A locked role may take any hue the scheme type defines, not only the one it gets today:
   e.g. in split-complementary the wall may sit on either split hue. The fill stays the dominant hue.
   Never return a card where a locked role reads as a different colour family.
7b. "Predominantly" for a family fill lock: every fill can is in the family for the single-hue types;
   at least half for multi-hue fade and hard-break clash, which need a second hue by definition.
8. Types that don't fit the locks stay in the tab row but are struck through and disabled. A line
   under the tabs says how many of the seven fit.
9. If no type fits, say so plainly and name the locks that conflict; Export is disabled.
10. A role's lock state shows on its header in the can list.
10a. Each can in the list has a padlock: tapping it keeps that exact can in that role. The scheme on
   screen does not change when you do this; the other types re-roll around the new lock.
11. Generate again gives different cans within the same constraints.
12. Existing rules still hold: fills in light-to-dark order; fill, 3D and wall sprays never share a can
    (the keyline may echo a fill, as it does today); keyline contrasts the wall.

### Preview
13. Every card shows a square mock-up: a single letter S on the wall, with each role painted where it
    goes (wall emulsion and sprays, fill as a fade or as hard blocks for clash, 3D, highlight edge,
    accent shines, outline, keyline). It redraws with every Generate and tab change.

### Defaults
14. Default highlight is LP-100 White (matt), never LP-101 Gloss White. No Maxi 600 badges anywhere.

### Export
15. Each card has an Export button. It offers an image (PNG: scheme name, the letter-S preview and a
    swatch row for every can and the wall emulsion) to save or share, and a bullet list of the same
    colours to copy. This replaces the old Copy can list button.

### Design
16. The page reads as a primed wall: neutral grey surround, black ink, no accent colour, so the only
    colour on screen is paint. One type family (Archivo), condensed for can names and labels.
17. The preview comes first. The can list doubles as the lock controls (no separate lock panel).
    Swatches are drawn as can tops with the coloured ring; the wall emulsion is a square.
18. Phone: Generate and Export sit in a bar fixed to the bottom. Desktop (900 px and up): preview and
    actions on the left, can list on the right.

### Several locked cans and section counts (added Dec 2026)
19. A section's lock can be a family, any number of exact cans, or both. Every padlocked can stays in
   its section; the generator fills the rest of the section around them. Example: lock two fill cans,
   or one fill can and the outline. Locked fill cans may sit on any hue the scheme's fill uses
   (e.g. both blocks of a clash, any step of a multi-hue fade), so two very different fill cans only fit
   the types that have room for both.
20. Adding and removing colours happens on the cans themselves, not with a counter. Every can row has
   an × that removes that can, and each section ends with an "Add a … colour" row shaped like an empty
   can. Limits: fill 1–6 (multi-hue fade 2–5, clash 2–6), 3D 1–4, highlight and accents 1–4, outline
   1–3, keyline 1–3, wall sprays 0–5. At the limit the × is disabled or the Add row disappears.
   Removing a padlocked can also unlocks it. The new can flashes briefly so you can see what arrived.
21. Adding or removing keeps everything else on screen: the cans already in that section stay (the
   engine takes them as `keep` cans, which hold their place without steering the hue like locks do),
   and every other section is unchanged. The one exception is a multi-hue fade's fill, whose wall sits
   past the end of the route. The new number of colours applies to every scheme type. Generate keeps
   the counts and re-rolls the cans; Reset clears locks and counts.
22. With several 3D cans the preview's drop runs from the first can (next to the letter) to the last.

### Share links (added Dec 2026)
23. A Share button beside Export gives a link to the scheme on screen. Everything lives in the link's
   query string, nothing is stored on a server: the scheme type, every can in every section in order,
   the wall emulsion, padlocks and family locks, the section counts and the type's random seed.
   Cans go by LP number, e.g. `?t=split&f=green.106.108*.110&d=208&h=101.413&o=104&k=413&w=E3D4C5.131.137&n=f3&s=1x9k2a`
   (`*` = padlocked, a word = family lock, `w` starts with the emulsion hex). Typical links are about 100 characters.
24. Opening a link shows exactly that scheme on its tab, with its locks and counts in place; the other types
   are generated around the same locks. Adding or removing a colour then keeps every other section as shared.
   A broken or tampered link is ignored (unknown cans dropped, counts clamped), never an error.
25. The share sheet shows the link with Copy link, and Share link where the device offers a share menu.

### Non-goals
- No new paint brands, no saved schemes, no server-side storage, no accounts.
- No new libraries or build step. It stays one static HTML file.

## Engineering notes
- Move the scheme logic into pure functions that take the palette, locks and a random
  source as arguments, so they can be tested in Node without a browser.
- The random source must be seedable for tests.

## Acceptance checks (must be runnable, pass/fail)
- No locks: every type still produces a full scheme with all six roles.
- Background = red family, fill = green family: complementary is among the results; every
  returned card has a green-dominant fill and a red-hue background; no returned card violates a lock.
- Exact-can lock: that can appears in the locked role on every returned card.
- Impossible pair for a given type: that type is absent from the results.
- 200 seeded runs across random lock combinations: every lock held, fills in descending lightness,
  no can shared between fill, 3D and wall sprays, no thrown errors.
- Browser check on a phone-width viewport: lock controls usable, cards scroll, export image downloads and the list copies.

### Emulsion colour picker (added Dec 2026)
25. The wall emulsion swatch is a colour picker: tap it and choose any colour, not only one matched to a can.
   The wall's lock sheet has the same picker ("Pick any emulsion colour"). While dragging, the preview follows.
26. A picked emulsion is kept like a padlocked can (its own padlock on the emulsion row; tap to let it go).
   The card on screen keeps its cans; the other types re-roll around the emulsion's hue, as with a background
   lock. A neutral pick (grey, black, white) never rules a type out. It sits alongside any wall family or cans.
27. Share links mark a picked emulsion with `*` after its hex, e.g. `w=D13B8F*.317.280`; older links are unchanged.

### My scheme: build it by hand (added Dec 2026)
28. Two modes, switched at the top: **My scheme** (the default) and **Suggestions**. My scheme is built by hand;
   Suggestions are the generated types from 6–11.
29. My scheme starts with LP-100 White highlight, LP-104 Black outline and a light grey wall (#E3E3E0); fill, 3D,
   keyline and sprays start empty. "Add a … colour" opens the can list; tapping a can swaps it; × removes it. Any
   section may be empty (the preview paints an empty section as bare primer). Section limits are the upper limits in 20.
   Cans stay in the order picked; the first highlight can is the highlight, the rest are accents. The emulsion picker works as in 25.
30. Padlocks work in both modes and mean the same thing: Suggestions keep only padlocked cans (and family locks, and a
   padlocked emulsion) fixed. Swapping a padlocked can moves the padlock to the new can; removing it unlocks it.
31. A line under the mode switch names the scheme types My scheme already follows (`matchTypes`), judged on fill, 3D and a
   picked emulsion within 25 degrees (`MATCH_TOL`). It is information only and never blocks anything.
32. Each suggestion has "Use this as my scheme", which copies its cans and wall into My scheme.
33. When no type fits the locks, Suggestions still paints the padlocked cans themselves (`lockedScheme`), with the
   conflict named as in 9. Nothing is invented apart from the default white highlight and black outline.
34. Export and Share work on My scheme. Its link is `t=own` with the cans exactly as listed and no seed; older links
   still open in Suggestions.

### How much of each colour shows (added Dec 2026)
35. With two or more cans in the fill or the 3D, each can row has a small bars button that sets how much of that
   can shows in the preview and export: normal (the default), more or less. Tapping cycles normal → more → less.
   Each can gets a share of the run in proportion 2 / 4 / 1, so with three fills "more" is half the letter.
36. A fade holds each colour solid through the middle half of its share and blends across the edges; clash paints hard
   blocks the size of each share; several 3D cans split the drop the same way. Only the picture changes, never the cans.
37. Amounts belong to the can, in both modes, and Reset clears them. Share links carry them as `fa=`/`da=`, one letter
   per can in order (`n` normal, `m` more, `l` less), only when one isn't normal. Older links open with every can at normal.
