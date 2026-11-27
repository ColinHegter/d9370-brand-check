// Brand rules and prompt for the District 9370 Brand Check proof of concept.
// Summarised from public Rotary Brand Center pages (November 2026). Not an official RI ruleset.

export const RULES_VERSION = "2026-11-27";

export const RULES = [
  ["R1", "Logo identifies the club, district or zone", "The Masterbrand Signature must not appear alone; it must carry the club name or district or zone number."],
  ["R2", "Current logo only", "No earlier Rotary logo versions, such as the wheel-only emblem retired in July 2013, except in historic photos of events before then."],
  ["R3", "Logo not redrawn, distorted or rearranged", "Components not moved, stretched, rotated or redrawn. AI-generated wheels often have the wrong number of spokes or cogs, a missing keyway, or garbled lettering."],
  ["R4", "Logo shown in full", "No cropping, covering or partial use, and its elements not reused in another logo."],
  ["R5", "Official colours only", "\"Rotary\" in Royal Blue and the wheel in Rotary Gold, or an approved one-colour version (azure or black for the Mark of Excellence). No other colours in the logo."],
  ["R6", "Club name styled as in the template", "Club name not recoloured or set in a different font, and no images added to the club logo."],
  ["R7", "No extra words in the logo", "No mottos, event themes or descriptions in, above or below the logo; place them elsewhere."],
  ["R8", "Nothing to the right of the wheel except a partner", "The club name must not sit to the right of the wheel; that space is reserved for a lockup partner."],
  ["R9", "Lockup has one partner only", "One partner, sponsor, program or event per lockup, with a single divider; no extra vertical lines for more partners."],
  ["R10", "Clear space around the logo", "Empty space on all sides at least the height of the capital R in \"Rotary\" (capital I for Interact)."],
  ["R11", "Mark of Excellence used correctly", "Wheel not used alone or as a club logo (except an identified club or district social profile picture), placed near the club logo, \"Rotary International\" in the wheel, no simplified version."],
  ["R12", "Not inside another logo", "Rotary logos are not placed inside, or made a subordinate part of, another logo."],
  ["R13", "\"Rotary\" not translated", "The word Rotary stays in English; the club name may be in the local language."],
  ["R14", "Legible at the intended size", "Logo readable; the Simplified Masterbrand Signature is used below 1.25 cm or for embroidery."],
  ["R15", "Name spelled as given", "Club, district or zone name in the logo matches the official name entered (checked only if a name is given)."],
];

export const USES = {
  social: "Social media post or web graphic",
  print: "Flyer, poster or brochure",
  banner: "Banner or event signage",
  small: "Small item, such as a name badge or pin",
  embroidery: "Embroidered apparel",
  profile: "Social media profile picture",
};

const HEX = /^#[0-9a-f]{6}$/i;

// Accept only well-formed colour measurements from the browser.
export function cleanColours(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 6).filter(c => c && HEX.test(c.measured) && HEX.test(c.official) && typeof c.family === "string")
    .map(c => ({
      family: c.family.slice(0, 40).replace(/[^\w ()-]/g, ""),
      measured: c.measured.toLowerCase(),
      official: c.official.toLowerCase(),
      delta_e: Math.round(Number(c.delta_e) * 10) / 10 || 0,
      share: Math.round(Number(c.share) * 10) / 10 || 0,
    }));
}

export function buildPrompt({ intendedUse, entityName, colours }) {
  const use = USES[intendedUse] || USES.social;
  const name = (entityName || "").toString().slice(0, 120).replace(/["\n\r]/g, " ").trim();
  const col = colours && colours.length
    ? colours.map(c => `${c.family}: measured ${c.measured}, official ${c.official}, ΔE ${c.delta_e}, ${c.share}% of image`).join("; ")
    : "not measured";
  return `You are a strict, careful brand-compliance auditor for Rotary logos. Examine the attached image, which may be AI-generated, and assess ONLY how it uses Rotary, Rotaract or Interact logos, against the numbered rules below.

Reference facts:
- Masterbrand Signature (MBS): the Rotary wheel in Rotary Gold (#f7a81b) beside the word "Rotary" in Rotary Royal Blue (#17458f). One-colour versions exist. A club, district or zone logo is the MBS plus the club name or district/zone number, built from the Brand Center template, with the name beneath the word "Rotary", never to the right of the wheel.
- The wheel (Mark of Excellence) has six spokes, 24 cogs and a keyway at the hub. The Mark of Excellence always carries the words "Rotary International". It must be Rotary Gold, or azure (#0067c8) or black when printing in one colour. There is no simplified Mark of Excellence; there is a Simplified MBS for small sizes and embroidery.
- Rotaract uses Cranberry (#d41367); Interact uses Sky Blue (#00a2e0).
- A lockup is the club logo, a single thin divider, and ONE partner, sponsor, program or event.
- Earlier logos, such as the blue-and-gold wheel used on its own before July 2013, are retired.

Rules:
${RULES.map(r => `${r[0]}: ${r[1]}. ${r[2]}`).join("\n")}

Context: intended use is "${use}". ${name ? `The official name entered is "${name}".` : "No official name was entered, so mark R15 \"n/a\"."}
Colour measurements from the image (saturated pixels, most common shade per family; ΔE above 12 suggests off-brand): ${col}.

Instructions:
- Judge only what you can actually see. If the logo is too small or blurry to judge a rule, use "unsure". If a rule does not apply (for example no lockup), use "n/a".
- Look closely for AI artefacts: garbled or misspelt letters, wrong number of spokes or cogs, missing keyway, warped proportions.
- Use "fail" for a clear breach, "warn" for a likely or minor problem, "pass" only when you are confident.
- If no Rotary, Rotaract or Interact logo is present, set logo_found to false and mark every rule "n/a".
- Keep each observation under 25 words and each fix under 20 words, in plain English.
- Write a correction_prompt: one instruction, under 90 words, that the user can paste into their image AI to fix every fail and warn. Never ask the AI to draw or redraw a Rotary logo; ask it to remove the faulty logo and leave clear space for the official logo file, or to place the official file unchanged. Use "" if the image passes or no logo is present.

Reply with ONLY a JSON object, no other text:
{"logo_found":true,"marks_detected":["..."],"identified_entity":"text read in the logo, or null","confidence":"high|medium|low","summary":"one sentence","findings":[{"id":"R1","status":"pass|warn|fail|unsure|n/a","observation":"...","fix":"..."}],"correction_prompt":"..."}
Include all 15 rules in findings, R1 to R15.`;
}

export function parseJson(text) {
  const t = String(text || "");
  const candidates = [];
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
  if (fence) candidates.push(fence[1]);
  const b = t.lastIndexOf("}");
  for (let a = t.indexOf("{"); a >= 0 && a < b; a = t.indexOf("{", a + 1)) {
    candidates.push(t.slice(a, b + 1));
    if (candidates.length > 6) break;
  }
  for (const c of candidates) {
    for (const v of [c, c.replace(/,\s*([}\]])/g, "$1")]) {
      try {
        const o = JSON.parse(v);
        if (o && typeof o === "object" && !Array.isArray(o)) return o;
      } catch { /* try the next candidate */ }
    }
  }
  throw new Error("The AI reply did not contain a readable report.");
}

const STATUSES = new Set(["pass", "warn", "fail", "unsure", "n/a"]);

// Normalise the model's report into a fixed shape, one finding per rule.
export function normalise(r) {
  const by = {};
  for (const f of Array.isArray(r.findings) ? r.findings : []) {
    if (f && f.id) by[String(f.id).toUpperCase()] = f;
  }
  const findings = RULES.map(([id, title]) => {
    const f = by[id] || {};
    let status = String(f.status || "unsure").toLowerCase().replace(/^na$/, "n/a");
    if (!STATUSES.has(status)) status = "unsure";
    return { id, rule: title, status, observation: String(f.observation || "").slice(0, 300), fix: String(f.fix || "").slice(0, 300) };
  });
  return {
    logo_found: r.logo_found !== false,
    marks_detected: Array.isArray(r.marks_detected) ? r.marks_detected.map(String).slice(0, 10) : [],
    identified_entity: r.identified_entity ? String(r.identified_entity).slice(0, 200) : null,
    confidence: ["high", "medium", "low"].includes(r.confidence) ? r.confidence : "low",
    summary: String(r.summary || "").slice(0, 400),
    findings,
    correction_prompt: String(r.correction_prompt || "").slice(0, 800),
  };
}

export function verdict(r) {
  if (!r.logo_found) return ["no_logo", "No logo found"];
  const s = r.findings;
  if (s.some(f => f.status === "fail")) return ["fail", "Fails check"];
  if (s.some(f => f.status === "warn")) return ["needs_changes", "Needs changes"];
  if (r.confidence === "low" || s.some(f => f.status === "unsure" && ["R1", "R2", "R3", "R4", "R5"].includes(f.id))) return ["needs_review", "Needs human review"];
  return ["pass", "Passes check"];
}
