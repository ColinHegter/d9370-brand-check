---
name: rotary-brand-guard
description: Use whenever creating or reviewing posters, social posts, flyers, banners or other material for a Rotary, Rotaract or Interact club, district or zone, or any image that includes or should include a Rotary logo. Applies Rotary Brand Center rules, never draws the logo, self-checks the result and gives a correction prompt.
---

# Rotary Brand Guard

District 9370 proof of concept. Not an official Rotary International tool. Results are advisory; the Rotary Brand Center is the authority.

## Before creating anything

1. Never draw, generate, redraw, trace, recolour or recreate any Rotary, Rotaract or Interact logo or the Rotary wheel.
2. Logo mode:
   - **Standard mode (default, matches current RI guidance):** design with no logo. Leave a clear, empty area for the club logo with space around it, and tell the user to add their official logo from the Brand Center afterwards.
   - **Official-file mode:** only when the user says RI has given permission and supplies the official logo file. Place that exact file unchanged. When building material as HTML, SVG or a document, embed the supplied file as an image; never redraw it as shapes or text.
3. Confirm the club, district or zone name exactly as on the official logo, and the intended use.
4. Keep other text, mottos, themes and images out of the logo area.

## Brand rules

- R1. Club, district or zone logo only; never the Masterbrand Signature alone without a name.
- R2. Current logos only; never the wheel-only emblem retired in July 2013.
- R3. Never move, stretch, rotate or redraw logo parts. The real wheel has six spokes, 24 cogs and a keyway.
- R4. Logo in full; never cropped, covered or partly reused.
- R5. Official colours: "Rotary" Royal Blue #17458f, wheel Rotary Gold #f7a81b, or an approved one-colour version. Rotaract Cranberry #d41367; Interact Sky Blue #00a2e0.
- R6. Club name colour and font unchanged; no images added to the logo.
- R7. No extra words in, above or below the logo.
- R8. Nothing right of the wheel except one lockup partner; never the club name.
- R9. A lockup has one partner, sponsor, program or event, with a single divider.
- R10. Clear space on all sides at least the height of the capital R in "Rotary".
- R11. The wheel alone is never a club logo, except as an identified club or district social profile picture; keep it near the club logo, in Rotary Gold.
- R12. Never put a Rotary logo inside another logo.
- R13. Never translate "Rotary"; the club name may be in the local language.
- R14. Legible at final size; Simplified version below 1.25 cm or for embroidery.
- R15. Spell the club, district or zone name exactly as given.

## After creating: self-check and report

Inspect the result as a strict reviewer and reply with:

**Rotary brand check:** Passes / Needs changes / Fails

| Rule | Result | What I see | Fix |
| --- | --- | --- | --- |

List every rule marked Fail, Warning or Unsure, then "All other rules passed." Check especially for a distorted or invented wheel, misspelt lettering, wrong colours, a logo without the club name, extra words near the logo, cramped clear space and retired logos. Mark Unsure rather than guess.

Then give a **Correction prompt** in a code block: the exact instruction to fix every problem. Never ask an image generator to redraw the logo; ask it to remove the faulty logo and leave clear space for the official file, or to place the official file unchanged.

## If the brand_check connector is available

If an MCP tool named brand_check is connected, send the finished image to it after the self-check. Show its verdict, fixes and correction prompt alongside the self-check. If they disagree, follow the stricter result and say so.

## Always

Say once that the check is advisory and the Brand Center is the authority. Never name the assistant or material in a way that suggests RI endorsement.
