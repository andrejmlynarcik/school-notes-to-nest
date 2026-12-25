// Where an event takes place. Read from the school's own words only: an event whose email gives no
// place keeps an empty location, which the parent can fill in.

export const MAX_LOCATION = 200;

const VENUE =
  "(?:Cathedral|Church|Chapel|School|College|Academy|University|Library|Hall|Theatre|Cinema|Museum|Gallery|Park|Gardens|Centre|Center|Arena|Stadium|Zoo|Farm|Castle|Abbey|Palace|Pool|Beach|O2)";
/** A capitalised word of a name: "St", "Helen’s", "O2". Never a class ("4R") or a number. */
const NAME = "[A-Z][\\w’'.-]*";
const JOINER = "(?:of|the|and|&|de|on)";
const PROPER = `${NAME}(?:\\s+(?:${JOINER}\\s+){0,2}${NAME}){0,6}`;

const IS_PLACE = new RegExp(`^(?:the\\s+)?${PROPER}$`);
const HAS_VENUE = new RegExp(`\\b${VENUE}\\b`);
/** Activities and groups of people that contain a venue word. */
const NOT_PLACE =
  /\b(?:Forest|Whole|All|After|Before|Breakfast|Summer|Sunday|Return|Back|Parents?|Children|Year|Class|Club|Choir|Mass|Assembly|Day|Week|Trip|Visit|Opens?|Closed|Closes)\b/;
const ROOM =
  /\b(?:in|at|on)\s+(?:the|our)\s+((?:(?:school|main|junior|juniors|infant|infants|lower|upper|small|large|parish|church|sports|dining)\s+)*(?:hall|library|playground|field|church|gym|chapel))\b/i;
const VISIT = new RegExp(`\\b(?:[Vv]isit|[Tt]rip|[Oo]uting)\\s+to\\s+((?:the\\s+)?${PROPER})`);
const AT = new RegExp(`\\bat\\s+((?:the\\s+)?${PROPER})`);

const isNamedVenue = (s: string) =>
  s.includes(" ") && IS_PLACE.test(s) && HAS_VENUE.test(s) && !NOT_PLACE.test(s);

/** The place an event's title or details name, or null when neither clearly does. */
export function locationFromText(title: string, details: string): string | null {
  // "O2 London. 12pm to 10pm." gives the place as a phrase of its own.
  const phrases = details
    .split(/\n|;|,|(?<!\bSt)\.(?=\s|$)/)
    .map((p) => p.trim())
    .filter(Boolean);
  const named = phrases.find(isNamedVenue);
  if (named) return named;
  for (const text of [title, ...phrases]) {
    const visit = VISIT.exec(text)?.[1];
    if (visit && !NOT_PLACE.test(visit)) return visit;
    const at = AT.exec(text)?.[1];
    if (at && isNamedVenue(at)) return at;
    const room = ROOM.exec(text)?.[1];
    if (room) return room.charAt(0).toUpperCase() + room.slice(1).toLowerCase();
  }
  return null;
}

/** Trims a location; blanks and stand-ins for "not known" become null. */
export function cleanLocation(value: string | null | undefined): string | null {
  const v = (value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;]+$/, "");
  if (
    !v ||
    /^(?:n\/?a|none|null|unknown|tb[acd]|to be (?:confirmed|announced)|not (?:given|stated|specified|known))$/i.test(
      v,
    )
  )
    return null;
  return v.slice(0, MAX_LOCATION);
}

const plain = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;

/** The parts of the AI's location that the email really contains, so a guessed place is dropped. */
export function groundedLocation(value: string | null | undefined, text: string): string | null {
  const location = cleanLocation(value);
  if (!location) return null;
  const source = plain(text);
  const found = location
    .split(",")
    .map((p) => p.trim())
    .filter((p) => plain(p).trim() && source.includes(plain(p)));
  return cleanLocation(found.join(", "));
}
