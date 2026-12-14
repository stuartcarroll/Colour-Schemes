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
5. Locks can be cleared individually and all at once. With no locks, the app behaves exactly as it does today.

### Generation
6. With locks set, Generate returns one scheme card per scheme type that fits, not a single card.
7. A type fits when a base hue exists that puts every locked role within 40 degrees of its lock
   (a constant, easy to tune). Neutral locks (black, white, grey) never rule a type out.
   A locked role may take any hue the scheme type defines, not only the one it gets today:
   e.g. in triadic the wall may sit on the third hue instead of the 3D hue. The fill stays the
   dominant hue. Never return a card where a locked role reads as a different colour family.
8. Types that don't fit are not shown. A line above the cards says how many of the seven fit.
9. If no type fits, say so plainly and name the lock pair that conflicts.
10. Locked roles are marked on the card (a small "locked" badge).
11. Generate again gives different cans within the same constraints.
12. Existing rules still hold: fills in light-to-dark order, no can used in two roles,
    keyline contrasts the wall, Maxi 600 badges, Copy can list (one list per card).

### Non-goals
- No new paint brands, no saved schemes, no share links, no accounts.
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
- 200 seeded runs across random lock combinations: fills are in descending lightness, no duplicate can
  across roles, no thrown errors.
- Browser check on a phone-width viewport: lock controls usable, cards scroll, Copy can list works.
