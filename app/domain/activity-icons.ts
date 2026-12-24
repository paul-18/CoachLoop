import { foldedName } from "./exercise-identity";

/** Pictures for activities you name yourself. The first match wins, so narrower words come first. */
const ICONS: Array<{ slug: string; label: string; words: RegExp }> = [
  { slug: "own-table-tennis", label: "Table tennis", words: /table tennis|ping ?pong|pickle ?ball|padel|paddle ball/ },
  { slug: "own-badminton", label: "Badminton", words: /badminton/ },
  { slug: "own-tennis", label: "Tennis", words: /tennis|squash|racquet|racket/ },
  { slug: "own-basketball", label: "Basketball", words: /basketball|netball/ },
  { slug: "volleyball", label: "Volleyball", words: /volley ?ball/ },
  { slug: "dodgeball", label: "Dodgeball", words: /dodge ?ball|handball/ },
  { slug: "own-american-football", label: "American football", words: /football|rugby|nfl/ },
  { slug: "football-soccer", label: "Soccer", words: /soccer|futsal/ },
  { slug: "own-baseball", label: "Baseball", words: /baseball|softball|cricket/ },
  { slug: "own-golf", label: "Golf", words: /golf/ },
  { slug: "own-hockey", label: "Hockey", words: /hockey|lacrosse/ },
  { slug: "own-martial-arts", label: "Martial arts", words: /karate|taekwondo|martial|kung fu|aikido|hapkido|krav/ },
  { slug: "grappling", label: "Grappling", words: /bjj|jiu|wrestl|judo|grappl/ },
  { slug: "own-boxing", label: "Boxing", words: /box|muay|mma|sparring|punch|fight/ },
  { slug: "own-stairs", label: "Stairs", words: /stair|stepper|step mill/ },
  { slug: "own-climbing", label: "Climbing", words: /climb|boulder/ },
  { slug: "own-snowboarding", label: "Snowboarding", words: /snowboard/ },
  { slug: "own-ice-skating", label: "Skating", words: /ice skat|figure skat|roller skat|rollerblad|inline skat/ },
  { slug: "own-skateboarding", label: "Skateboarding", words: /skateboard|longboard|skat/ },
  { slug: "own-skiing", label: "Skiing", words: /\bski(?!p|ll)/ },
  { slug: "own-surfing", label: "Surfing", words: /surf/ },
  { slug: "own-paddling", label: "Paddling", words: /kayak|canoe|paddl|rafting|\bsup\b/ },
  { slug: "own-cold-plunge", label: "Cold plunge", words: /cold|plunge|ice bath|contrast/ },
  { slug: "own-sauna", label: "Sauna", words: /sauna|steam|hot tub/ },
  { slug: "own-foam-rolling", label: "Foam rolling", words: /foam|roll|massage/ },
  { slug: "stretching", label: "Stretching", words: /stretch|mobility|pilate|warm ?up|cool ?down/ },
  { slug: "yoga", label: "Yoga", words: /yoga|meditat|breath/ },
  { slug: "own-gymnastics", label: "Gymnastics", words: /gymnast|\bring|calisthenic/ },
  { slug: "own-dancing", label: "Dancing", words: /danc|zumba|ballet|aerobic/ },
  { slug: "own-horse-riding", label: "Horse riding", words: /horse|equestrian/ },
  { slug: "own-archery", label: "Archery", words: /archer|shooting|dart|\brange\b/ },
  { slug: "own-bowling", label: "Bowling", words: /bowling/ },
  { slug: "own-gardening", label: "Yard work", words: /garden|yard|shovel|digging/ },
  { slug: "skipping", label: "Skipping", words: /skipping|jump rope|rope jump/ },
  { slug: "assault-bike", label: "Air bike", words: /air bike|assault|echo bike/ },
  { slug: "ski-erg", label: "Ski machine", words: /ski erg/ },
  { slug: "cycling", label: "Cycling", words: /cycl|bike|spin/ },
  { slug: "walking", label: "Walking", words: /walk/ },
  { slug: "hike", label: "Hiking", words: /hik|trek/ },
  { slug: "running", label: "Running", words: /\brun|jog|sprint/ },
  { slug: "swimming", label: "Swimming", words: /swim|\bpool\b/ },
  { slug: "own-crossfit", label: "CrossFit", words: /cross ?fit|\bwod\b/ },
  { slug: "circuit", label: "Circuit", words: /circuit|hiit|bootcamp|boot camp|class/ },
];
export const DEFAULT_OWN_ICON = "own-star";
/** Every picture that can be chosen by hand, plain star first. */
export const OWN_ICONS: ReadonlyArray<{ slug: string; label: string }> = [{ slug: DEFAULT_OWN_ICON, label: "Star" }, ...ICONS.map(({ slug, label }) => ({ slug, label })), { slug: "other-activity", label: "Runner" }];

/** The picture that fits a typed name: "Tennis with Sam" gets a racket, and anything unknown gets a star. */
export function ownIconFor(name: string): string {
  const text = foldedName(name), plain = name.toLowerCase();
  const skiErg = /ski ?erg|ski machine/.test(plain);
  return skiErg ? "ski-erg" : ICONS.find((icon) => icon.words.test(text) || icon.words.test(plain))?.slug ?? DEFAULT_OWN_ICON;
}
