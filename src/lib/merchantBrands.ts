/**
 * A curated table of merchants common in Germany, Austria and the wider EU.
 *
 * Each entry gives the brand's display name, its website domain (which is also
 * where the logo comes from) and, where the brand sells one kind of thing, the
 * default category it usually belongs to. The hint is only a fallback: a
 * tracker's own rules, history and the AI all outrank it.
 *
 * Aliases are matched against folded text (lowercase, umlauts spelled out,
 * punctuation except `&` turned into spaces) on whole-token boundaries. An alias
 * starting with `^` must open the text, which keeps short or ambiguous names
 * ("dm", "bp", "jet") from matching in the middle of something else. The
 * longest matching alias wins, so "uber eats" beats "uber".
 *
 * `mixed` marks marketplaces and wallets that sell everything: a single
 * correction there says nothing about the next purchase, so no rule is learned.
 */

export interface Brand {
  name: string;
  domain: string;
  /** A default category name, valid for expenses unless noted otherwise. */
  category: string | null;
  aliases: readonly string[];
  mixed?: boolean;
}

const b = (
  name: string,
  domain: string,
  category: string | null,
  aliases: string[],
  mixed = false,
): Brand => ({ name, domain, category, aliases, mixed });

export const BRANDS: readonly Brand[] = [
  // Groceries and supermarkets
  b("REWE", "rewe.de", "food", ["rewe"]),
  b("EDEKA", "edeka.de", "food", ["edeka", "e center", "marktkauf"]),
  b("Lidl", "lidl.de", "food", ["lidl"]),
  b("Aldi", "aldi.com", "food", ["aldi", "aldi sued", "aldi nord", "aldi suisse"]),
  b("Hofer", "hofer.at", "food", ["hofer"]),
  b("Penny", "penny.de", "food", ["penny", "penny markt"]),
  b("Netto", "netto-online.de", "food", ["netto marken", "netto filiale", "^netto"]),
  b("Kaufland", "kaufland.de", "food", ["kaufland"]),
  b("Norma", "norma-online.de", "food", ["norma filiale", "^norma"]),
  b("Globus", "globus.de", "food", ["globus sb", "^globus"]),
  b("tegut", "tegut.com", "food", ["tegut"]),
  b("Alnatura", "alnatura.de", "food", ["alnatura"]),
  b("denn's Biomarkt", "denns-biomarkt.de", "food", ["denns", "denn s biomarkt"]),
  b("Bio Company", "biocompany.de", "food", ["bio company"]),
  b("Billa", "billa.at", "food", ["billa", "billa plus"]),
  b("Spar", "spar.at", "food", ["spar", "eurospar", "interspar", "spar gourmet"]),
  b("MPreis", "mpreis.at", "food", ["mpreis", "m preis"]),
  b("Unimarkt", "unimarkt.at", "food", ["unimarkt"]),
  b("Migros", "migros.ch", "food", ["migros"]),
  b("Coop", "coop.ch", "food", ["^coop"]),
  b("Denner", "denner.ch", "food", ["denner"]),
  b("Albert Heijn", "ah.nl", "food", ["albert heijn"]),
  b("Carrefour", "carrefour.com", "food", ["carrefour"]),
  b("Flink", "goflink.com", "food", ["flink se", "^flink"]),
  b("Picnic", "picnic.app", "food", ["picnic"]),
  b("Knuspr", "knuspr.de", "food", ["knuspr"]),
  b("Getränke Hoffmann", "getraenke-hoffmann.de", "food", ["getraenke hoffmann"]),

  // Drugstores
  b("dm", "dm.de", "shopping", ["dm drogerie", "dm drogeriemarkt", "dm fil", "^dm"]),
  b("Rossmann", "rossmann.de", "shopping", ["rossmann"]),
  b("Müller", "mueller.de", "shopping", [
    "mueller drogerie",
    "mueller handels",
    "drogerie mueller",
  ]),
  b("Bipa", "bipa.at", "shopping", ["bipa"]),
  b("Budni", "budni.de", "shopping", ["budni", "budnikowsky"]),

  // Restaurants, cafes, bakeries, delivery
  b("Lieferando", "lieferando.de", "food", ["lieferando", "takeaway com", "just eat"]),
  b("Wolt", "wolt.com", "food", ["wolt"]),
  b("Uber Eats", "ubereats.com", "food", ["uber eats", "ubereats"]),
  b("foodora", "foodora.com", "food", ["foodora"]),
  b("mjam", "mjam.net", "food", ["mjam"]),
  b("Deliveroo", "deliveroo.com", "food", ["deliveroo"]),
  b("McDonald's", "mcdonalds.com", "food", ["mcdonalds", "mcdonald s", "mc donalds"]),
  b("Burger King", "burgerking.de", "food", ["burger king"]),
  b("KFC", "kfc.de", "food", ["kfc"]),
  b("Subway", "subway.com", "food", ["subway"]),
  b("Starbucks", "starbucks.com", "food", ["starbucks"]),
  b("Vapiano", "vapiano.com", "food", ["vapiano"]),
  b("Nordsee", "nordsee.com", "food", ["nordsee"]),
  b("dean&david", "deananddavid.com", "food", ["dean&david", "dean & david", "dean david"]),
  b("BackWerk", "back-werk.de", "food", ["backwerk", "back werk"]),
  b("Ditsch", "ditsch.de", "food", ["ditsch"]),
  b("Kamps", "kamps.de", "food", ["kamps"]),
  b("Le Crobag", "lecrobag.de", "food", ["le crobag", "crobag"]),
  b("Domino's", "dominos.de", "food", ["dominos", "domino s"]),
  b("Too Good To Go", "toogoodtogo.com", "food", ["too good to go", "toogoodtogo"]),

  // Transport: public transit, rail, coaches, rides, fuel, parking, flights
  b("Deutsche Bahn", "bahn.de", "transport", [
    "deutsche bahn",
    "db vertrieb",
    "db fernverkehr",
    "db regio",
    "db bahn",
    "bahn de",
    "^db",
  ]),
  b("BVG", "bvg.de", "transport", ["bvg", "berliner verkehrsbetriebe"]),
  b("MVG", "mvg.de", "transport", ["mvg", "muenchner verkehrsgesellschaft"]),
  b("HVV", "hvv.de", "transport", ["hvv", "hamburger hochbahn"]),
  b("RMV", "rmv.de", "transport", ["rmv"]),
  b("VBB", "vbb.de", "transport", ["vbb"]),
  b("KVB", "kvb.koeln", "transport", ["kvb", "koelner verkehrs"]),
  b("ÖBB", "oebb.at", "transport", ["oebb", "oebb personenverkehr"]),
  b("Wiener Linien", "wienerlinien.at", "transport", ["wiener linien"]),
  b("WESTbahn", "westbahn.at", "transport", ["westbahn"]),
  b("SBB", "sbb.ch", "transport", ["sbb"]),
  b("FlixBus", "flixbus.de", "transport", ["flixbus", "flixtrain", "flix se", "flixmobility"]),
  b("Uber", "uber.com", "transport", ["uber", "uber trip", "uber bv"]),
  b("Bolt", "bolt.eu", "transport", ["bolt", "bolt eu"]),
  b("FREENOW", "free-now.com", "transport", ["free now", "freenow", "mytaxi"]),
  b("Lime", "li.me", "transport", ["lime", "lime ride"]),
  b("TIER", "tier.app", "transport", ["tier mobility", "tier dott", "^tier"]),
  b("Voi", "voi.com", "transport", ["voi technology", "^voi"]),
  b("SHARE NOW", "share-now.com", "transport", ["share now", "sharenow"]),
  b("MILES", "miles-mobility.com", "transport", ["miles mobility"]),
  b("Sixt", "sixt.de", "transport", ["sixt"]),
  b("Europcar", "europcar.de", "transport", ["europcar"]),
  b("Shell", "shell.de", "transport", ["shell"]),
  b("Aral", "aral.de", "transport", ["aral"]),
  b("OMV", "omv.at", "transport", ["omv"]),
  b("BP", "bp.com", "transport", ["bp tankstelle", "bp station", "^bp"]),
  b("Esso", "esso.de", "transport", ["esso"]),
  b("JET", "jet.de", "transport", ["jet tankstelle", "^jet"]),
  b("TotalEnergies", "totalenergies.de", "transport", ["totalenergies", "total tankstelle"]),
  b("Eni", "eni.com", "transport", ["eni service", "agip"]),
  b("Avia", "avia.de", "transport", ["avia"]),
  b("Turmöl", "turmoel.at", "transport", ["turmoel"]),
  b("EasyPark", "easypark.de", "transport", ["easypark"]),
  b("APCOA", "apcoa.de", "transport", ["apcoa"]),
  b("Contipark", "contipark.de", "transport", ["contipark"]),
  b("ASFINAG", "asfinag.at", "transport", ["asfinag"]),
  b("Lufthansa", "lufthansa.com", "transport", ["lufthansa"]),
  b("Austrian Airlines", "austrian.com", "transport", ["austrian airlines"]),
  b("Eurowings", "eurowings.com", "transport", ["eurowings"]),
  b("Ryanair", "ryanair.com", "transport", ["ryanair"]),
  b("easyJet", "easyjet.com", "transport", ["easyjet"]),
  b("Wizz Air", "wizzair.com", "transport", ["wizz air", "wizzair"]),
  b("ADAC", "adac.de", "transport", ["adac"]),

  // Online and high-street shopping
  b("Amazon", "amazon.de", "shopping", ["amazon", "amzn", "amzn mktp", "amazon payments"], true),
  b("eBay", "ebay.de", "shopping", ["ebay"], true),
  b("Etsy", "etsy.com", "shopping", ["etsy"], true),
  b("Otto", "otto.de", "shopping", ["otto gmbh", "otto versand", "otto de", "^otto"], true),
  b("Zalando", "zalando.de", "shopping", ["zalando"]),
  b("ABOUT YOU", "aboutyou.de", "shopping", ["about you", "aboutyou"]),
  b("H&M", "hm.com", "shopping", ["h&m", "h & m", "hennes mauritz", "hennes & mauritz"]),
  b("Zara", "zara.com", "shopping", ["zara"]),
  b("Primark", "primark.com", "shopping", ["primark"]),
  b("C&A", "c-and-a.com", "shopping", ["c&a", "c & a"]),
  b("Deichmann", "deichmann.com", "shopping", ["deichmann"]),
  b("Uniqlo", "uniqlo.com", "shopping", ["uniqlo"]),
  b("TK Maxx", "tkmaxx.de", "shopping", ["tk maxx", "tkmaxx"]),
  b("Decathlon", "decathlon.de", "shopping", ["decathlon"]),
  b("IKEA", "ikea.com", "shopping", ["ikea"]),
  b("MediaMarkt", "mediamarkt.de", "shopping", ["mediamarkt", "media markt"]),
  b("Saturn", "saturn.de", "shopping", ["saturn"]),
  b("Galeria", "galeria.de", "shopping", ["galeria", "kaufhof"]),
  b("Douglas", "douglas.de", "shopping", ["douglas"]),
  b("Thalia", "thalia.de", "shopping", ["thalia"]),
  b("Hugendubel", "hugendubel.de", "shopping", ["hugendubel"]),
  b("OBI", "obi.de", "shopping", ["obi", "obi markt"]),
  b("Hornbach", "hornbach.de", "shopping", ["hornbach"]),
  b("Bauhaus", "bauhaus.info", "shopping", ["bauhaus"]),
  b("toom", "toom.de", "shopping", ["toom baumarkt", "^toom"]),
  b("Action", "action.com", "shopping", ["action filiale", "^action"]),
  b("TEDi", "tedi.com", "shopping", ["tedi"]),
  b("KiK", "kik.de", "shopping", ["kik textilien", "^kik"]),
  b("Woolworth", "woolworth.de", "shopping", ["woolworth"]),
  b("Temu", "temu.com", "shopping", ["temu"]),
  b("SHEIN", "shein.com", "shopping", ["shein"]),
  b("AliExpress", "aliexpress.com", "shopping", ["aliexpress", "alipay"]),
  b("Apple Store", "apple.com", "shopping", ["apple store", "apple retail"]),
  b("Cyberport", "cyberport.de", "shopping", ["cyberport"]),
  b("Conrad", "conrad.de", "shopping", ["conrad electronic"]),

  // Subscriptions, streaming, software
  b("Netflix", "netflix.com", "bills", ["netflix"]),
  b("Spotify", "spotify.com", "bills", ["spotify"]),
  b("Disney+", "disneyplus.com", "bills", ["disney plus", "disneyplus", "disney"]),
  b("Amazon Prime", "primevideo.com", "bills", ["amazon prime", "prime video", "amzn prime"]),
  b("DAZN", "dazn.com", "bills", ["dazn"]),
  b("Sky", "sky.de", "bills", ["sky deutschland", "sky österreich", "sky oesterreich", "^sky"]),
  b("YouTube", "youtube.com", "bills", ["youtube", "youtube premium"]),
  b("Audible", "audible.de", "bills", ["audible"]),
  b("Apple", "apple.com", "bills", ["apple", "apple com bill", "itunes"]),
  b("Google", "google.com", "bills", ["google", "google one", "google storage", "google play"]),
  b("Microsoft", "microsoft.com", "bills", ["microsoft", "msft", "xbox"]),
  b("Adobe", "adobe.com", "bills", ["adobe"]),
  b("Dropbox", "dropbox.com", "bills", ["dropbox"]),
  b("OpenAI", "openai.com", "bills", ["openai", "chatgpt"]),
  b("GitHub", "github.com", "bills", ["github"]),
  b("Patreon", "patreon.com", "bills", ["patreon"]),

  // Telecom, energy, broadcasting fee, insurance
  b("Vodafone", "vodafone.de", "bills", ["vodafone"]),
  b("Telekom", "telekom.de", "bills", ["telekom", "deutsche telekom", "t mobile"]),
  b("O2", "o2online.de", "bills", ["o2", "telefonica", "o2 germany"]),
  b("1&1", "1und1.de", "bills", ["1&1", "1und1", "eins und eins"]),
  b("congstar", "congstar.de", "bills", ["congstar"]),
  b("A1", "a1.net", "bills", ["a1 telekom", "^a1"]),
  b("Magenta", "magenta.at", "bills", ["magenta telekom", "^magenta"]),
  b("Drei", "drei.at", "bills", ["hutchison drei", "drei austria", "^drei"]),
  b("Swisscom", "swisscom.ch", "bills", ["swisscom"]),
  b("Vattenfall", "vattenfall.de", "bills", ["vattenfall"]),
  b("E.ON", "eon.de", "bills", ["e on energie", "eon energie", "^eon"]),
  b("EnBW", "enbw.com", "bills", ["enbw"]),
  b("LichtBlick", "lichtblick.de", "bills", ["lichtblick"]),
  b("Wien Energie", "wienenergie.at", "bills", ["wien energie"]),
  b("Verbund", "verbund.com", "bills", ["verbund"]),
  b("Rundfunkbeitrag", "rundfunkbeitrag.de", "bills", ["rundfunk ard", "beitragsservice"]),
  b("GIS", "gis.at", "bills", ["gis gebuehren", "gis gebuhren"]),
  b("Allianz", "allianz.de", "bills", ["allianz"]),
  b("HUK-COBURG", "huk.de", "bills", ["huk coburg", "huk24"]),
  b("AXA", "axa.de", "bills", ["axa"]),
  b("ERGO", "ergo.de", "bills", ["ergo versicherung", "^ergo"]),
  b("Generali", "generali.de", "bills", ["generali"]),
  b("UNIQA", "uniqa.at", "bills", ["uniqa"]),
  b("Wiener Städtische", "wienerstaedtische.at", "bills", ["wiener staedtische"]),
  b("DEVK", "devk.de", "bills", ["devk"]),

  // Health and fitness
  b("Techniker Krankenkasse", "tk.de", "health", ["techniker krankenkasse"]),
  b("AOK", "aok.de", "health", ["aok"]),
  b("Barmer", "barmer.de", "health", ["barmer"]),
  b("DocMorris", "docmorris.de", "health", ["docmorris"]),
  b("Shop Apotheke", "shop-apotheke.com", "health", ["shop apotheke"]),
  b("McFIT", "mcfit.com", "health", ["mcfit", "rsg group"]),
  b("FitX", "fitx.de", "health", ["fitx"]),
  b("clever fit", "clever-fit.com", "health", ["clever fit"]),
  b("Urban Sports Club", "urbansportsclub.com", "health", ["urban sports", "urbansportsclub"]),
  b("John Reed", "johnreed.fitness", "health", ["john reed"]),

  // Entertainment and leisure
  b("Steam", "steampowered.com", "entertainment", ["steam", "steam games", "valve"]),
  b("PlayStation", "playstation.com", "entertainment", ["playstation", "sony interactive"]),
  b("Nintendo", "nintendo.com", "entertainment", ["nintendo"]),
  b("Eventim", "eventim.de", "entertainment", ["eventim", "cts eventim"]),
  b("Ticketmaster", "ticketmaster.de", "entertainment", ["ticketmaster"]),
  b("CinemaxX", "cinemaxx.de", "entertainment", ["cinemaxx"]),
  b("Cineplex", "cineplex.de", "entertainment", ["cineplex"]),
  b("UCI Kinowelt", "uci-kinowelt.de", "entertainment", ["uci kinowelt"]),
  b("Twitch", "twitch.tv", "entertainment", ["twitch"]),
  b("Booking.com", "booking.com", "entertainment", ["booking com", "booking"]),
  b("Airbnb", "airbnb.com", "entertainment", ["airbnb"]),

  // Wallets, payment processors and banks: identity only, no category
  b("PayPal", "paypal.com", null, ["paypal", "paypal europe"], true),
  b("Klarna", "klarna.com", null, ["klarna"], true),
  b("N26", "n26.com", null, ["n26"], true),
  b("Revolut", "revolut.com", null, ["revolut"], true),
  b("Trade Republic", "traderepublic.com", null, ["trade republic"], true),
  b("Scalable Capital", "scalable.capital", null, ["scalable capital"], true),
];

/** The brand's stable key: its name, folded the same way descriptions are. */
export function brandKey(brand: Brand): string {
  return foldText(brand.name);
}

/**
 * Lowercases, spells out umlauts, drops other diacritics and turns everything
 * but letters, digits and `&` into single spaces.
 */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9&]+/g, " ")
    .trim();
}

interface CompiledAlias {
  brand: Brand;
  text: string;
  anchored: boolean;
}

const ALIASES: CompiledAlias[] = BRANDS.flatMap((brand) =>
  brand.aliases.map((alias) => ({
    brand,
    anchored: alias.startsWith("^"),
    text: foldText(alias.replace(/^\^/, "")),
  })),
).sort((a, b) => b.text.length - a.text.length);

/** The curated brand named in already folded text, if any. */
export function findBrand(folded: string): Brand | null {
  const padded = ` ${folded} `;
  for (const alias of ALIASES) {
    const hit = alias.anchored
      ? padded.startsWith(` ${alias.text} `)
      : padded.includes(` ${alias.text} `);
    if (hit) return alias.brand;
  }
  return null;
}
