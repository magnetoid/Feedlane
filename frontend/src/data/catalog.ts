import { checkDigit13, PRINT_EDITIONS, type SourceVariant } from "@/domain/catalog";
import type { CatalogSpec } from "@/domain/types";

/*
  A generated sample catalog, standing in for a WooCommerce import.

  It's deterministic, and the problems a real bookshop catalog has are planted at known
  counts so the feeds come out with the numbers the dashboard shows:

    Irving Books: 1,284 variants. 72 are gift cards, event tickets and subscriptions.
      Among the books: 18 print editions with no GTIN (12 of them have a valid ISBN in book
      metadata), 9 small images, 9 sale prices without dates, 41 empty brands with a
      publisher, 17 short descriptions. 412 print editions are on the Walmart pilot list;
      11 of those have no page count (9 keep it in an older field) and 4 matched a Walmart
      item with a different title. The plain and clothbound editions of eight titles are
      tagged as bestsellers.

    Irving Books Outlet: 236 variants. 6 gift cards; 4 books with no condition set.
*/

export const CATALOG_REVISION = 4182;

export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const TITLES: [string, string, string][] = [
  ["Middlemarch", "George Eliot", "MM"],
  ["North and South", "Elizabeth Gaskell", "NS"],
  ["Vanity Fair", "William Makepeace Thackeray", "VF"],
  ["Jane Eyre", "Charlotte Brontë", "JE"],
  ["Cranford", "Elizabeth Gaskell", "CR"],
  ["Bleak House", "Charles Dickens", "BH"],
  ["Persuasion", "Jane Austen", "PE"],
  ["Oliver Twist", "Charles Dickens", "OT"],
  ["Wuthering Heights", "Emily Brontë", "WH"],
  ["Silas Marner", "George Eliot", "SM"],
  ["Emma", "Jane Austen", "EM"],
  ["Great Expectations", "Charles Dickens", "GE"],
  ["The Moonstone", "Wilkie Collins", "MO"],
  ["The Woman in White", "Wilkie Collins", "WW"],
  ["Sense and Sensibility", "Jane Austen", "SS"],
  ["Pride and Prejudice", "Jane Austen", "PP"],
  ["Mansfield Park", "Jane Austen", "MP"],
  ["Northanger Abbey", "Jane Austen", "NA"],
  ["Hard Times", "Charles Dickens", "HT"],
  ["Little Dorrit", "Charles Dickens", "LD"],
  ["David Copperfield", "Charles Dickens", "DC"],
  ["Our Mutual Friend", "Charles Dickens", "MF"],
  ["Adam Bede", "George Eliot", "AB"],
  ["The Mill on the Floss", "George Eliot", "FL"],
  ["Daniel Deronda", "George Eliot", "DD"],
  ["Wives and Daughters", "Elizabeth Gaskell", "WD"],
  ["Mary Barton", "Elizabeth Gaskell", "MB"],
  ["Shirley", "Charlotte Brontë", "SH"],
  ["Villette", "Charlotte Brontë", "VI"],
  ["Agnes Grey", "Anne Brontë", "AG"],
  ["The Tenant of Wildfell Hall", "Anne Brontë", "TW"],
  ["Tess of the d'Urbervilles", "Thomas Hardy", "TD"],
  ["Far from the Madding Crowd", "Thomas Hardy", "FM"],
  ["Jude the Obscure", "Thomas Hardy", "JO"],
  ["The Return of the Native", "Thomas Hardy", "RN"],
  ["The Mayor of Casterbridge", "Thomas Hardy", "MC"],
  ["Dracula", "Bram Stoker", "DR"],
  ["Frankenstein", "Mary Shelley", "FR"],
  ["The Picture of Dorian Gray", "Oscar Wilde", "DG"],
  ["Treasure Island", "Robert Louis Stevenson", "TI"],
  ["Kidnapped", "Robert Louis Stevenson", "KI"],
  ["Lorna Doone", "R. D. Blackmore", "LO"],
  ["Ivanhoe", "Walter Scott", "IV"],
  ["Rob Roy", "Walter Scott", "RR"],
  ["The Way We Live Now", "Anthony Trollope", "WL"],
  ["Barchester Towers", "Anthony Trollope", "BT"],
  ["The Warden", "Anthony Trollope", "WA"],
  ["Can You Forgive Her?", "Anthony Trollope", "CF"],
  ["Moby-Dick", "Herman Melville", "MD"],
  ["The Scarlet Letter", "Nathaniel Hawthorne", "SL"],
  ["Little Women", "Louisa May Alcott", "LW"],
  ["The Age of Innocence", "Edith Wharton", "AI"],
  ["The House of Mirth", "Edith Wharton", "HM"],
];

const COLLECTIONS = [
  "",
  "Annotated Edition",
  "Illustrated Edition",
  "Pocket Edition",
  "Collector's Edition",
  "Study Edition",
  "Large Print",
  "Anniversary Edition",
  "Clothbound Classics",
  "Reading Group Edition",
  "Gift Edition",
  "Unabridged",
];

const EDITION_PAIRS = [
  ["Hardback", "Paperback"],
  ["Paperback", "Ebook"],
  ["Paperback", "Audiobook"],
  ["Hardback", "Ebook"],
] as const;

const ED_CODE: Record<string, string> = { Hardback: "HB", Paperback: "PB", Ebook: "EB", Audiobook: "AB" };
const BASE_PRICE: Record<string, number> = { Hardback: 34, Paperback: 14, Ebook: 9.99, Audiobook: 19.99 };
const PUBLISHER: Record<string, string> = {
  Hardback: "Harbour Classics",
  Paperback: "Harbour Classics",
  Ebook: "Harbour Digital",
  Audiobook: "Harbour Audio",
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

function isbn(n: number): string {
  const first12 = `978${String(100000000 + n).slice(-9)}`;
  return `${first12}${checkDigit13(first12)}`;
}

function brokenIsbn(n: number): string {
  const good = isbn(n);
  return `${good.slice(0, 12)}${(Number(good[12]) + 3) % 10}`;
}

function longDescription(title: string, author: string, edition: string, collection: string): string {
  return `${title} by ${author}${collection ? `, in the ${collection.toLowerCase()}` : ""}. This ${edition.toLowerCase()} edition includes an introduction, notes on the text and a short chronology of the author's life, set for comfortable reading.`;
}

interface BookOptions {
  shop: string;
  products: number;
  domain: string;
  skuPrefix: string;
  isbnOffset: number;
}

function generateBooks({ products, domain, skuPrefix, isbnOffset }: BookOptions): SourceVariant[] {
  const variants: SourceVariant[] = [];
  let n = 0;
  for (let p = 0; p < products; p++) {
    const [title, author, code] = TITLES[p % TITLES.length];
    const collection = COLLECTIONS[Math.floor(p / TITLES.length) % COLLECTIONS.length];
    const name = collection ? `${title}: ${collection}` : title;
    const slug = slugify(name);
    for (const edition of EDITION_PAIRS[p % EDITION_PAIRS.length]) {
      n++;
      const id = String(4000 + n + isbnOffset / 1000);
      const code13 = isbn(isbnOffset + n);
      const price = (BASE_PRICE[edition] + (p % 5)).toFixed(2);
      const outOfStock = n % 15 === 0;
      const backorder = !outOfStock && n % 40 === 0;
      const datedSale = n % 23 === 0;
      variants.push({
        key: `${skuPrefix}${code}-${ED_CODE[edition]}-${String(p + 1).padStart(3, "0")}`,
        fields: {
          id,
          sku: `${skuPrefix}${code}-${ED_CODE[edition]}-${String(p + 1).padStart(3, "0")}`,
          slug,
          title: name,
          author,
          edition,
          category: "Classics",
          gtin: code13,
          isbn: code13,
          brand: PUBLISHER[edition],
          publisher: PUBLISHER[edition],
          pageCount: PRINT_EDITIONS.has(edition) ? String(220 + ((p * 37) % 680)) : "",
          legacyPages: "",
          price,
          salePrice: datedSale ? (Number(price) * 0.8).toFixed(2) : "",
          stockStatus: outOfStock ? "outofstock" : backorder ? "onbackorder" : "instock",
          stockQuantity: outOfStock ? "0" : String(3 + (n % 40)),
          description: longDescription(name, author, edition, collection),
          image: `https://${domain}/images/${slug}-${ED_CODE[edition].toLowerCase()}.jpg`,
          permalink: `https://${domain}/books/${slug}?edition=${edition.toLowerCase()}`,
          condition: "new",
          tags: "",
          adResults: "",
        },
        imageSize: [600, 900],
        hasSaleDates: datedSale,
      });
    }
  }
  return variants;
}

function generateOther(
  count: number,
  kind: { category: string; edition: string; name: (i: number) => string; price: (i: number) => string },
  domain: string,
  skuPrefix: string,
): SourceVariant[] {
  return Array.from({ length: count }, (_, i) => {
    const name = kind.name(i);
    const slug = slugify(name);
    const sku = `${skuPrefix}${kind.category.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(3, "0")}`;
    return {
      key: sku,
      fields: {
        id: String(90 + i),
        sku,
        slug,
        title: name,
        author: "",
        edition: kind.edition,
        category: kind.category,
        gtin: "",
        isbn: "",
        brand: "Irving Books",
        publisher: "",
        pageCount: "",
        legacyPages: "",
        price: kind.price(i),
        salePrice: "",
        stockStatus: "instock",
        stockQuantity: "100",
        description: `${name} from Irving Books. Redeemable in store and online, and sent by email on the day you choose, with a personal message if you'd like one.`,
        image: `https://${domain}/images/${slug}.jpg`,
        permalink: `https://${domain}/shop/${slug}`,
        condition: "new",
        tags: "",
        adResults: "",
      },
      imageSize: [600, 600],
      hasSaleDates: false,
    };
  });
}

const BESTSELLERS = new Set([
  "Pride and Prejudice",
  "Jane Eyre",
  "Great Expectations",
  "Wuthering Heights",
  "Dracula",
  "Frankenstein",
  "Little Women",
  "The Picture of Dorian Gray",
]);

function irvingBooks(): SourceVariant[] {
  const domain = "irvingbooks.example";
  const books = generateBooks({ shop: "ib", products: 606, domain, skuPrefix: "", isbnOffset: 0 });
  const rand = mulberry32(20261205);
  const byKey = new Map(books.map((v) => [v.key, v]));
  const named = (key: string) => byKey.get(key)!;
  const isPrint = (v: SourceVariant) => PRINT_EDITIONS.has(v.fields.edition);
  const productIndex = (v: SourceVariant) => Number(v.key.slice(-3)) - 1;

  // Named examples come from the first eight titles; everything else is drawn at random.
  const used = new Set<string>();
  const pool = shuffle(books.filter((v) => productIndex(v) >= 8), rand);
  const take = (count: number, ok: (v: SourceVariant) => boolean = () => true) => {
    const picked: SourceVariant[] = [];
    for (const v of pool) {
      if (picked.length === count) break;
      if (!used.has(v.key) && ok(v)) {
        picked.push(v);
        used.add(v.key);
      }
    }
    return picked;
  };
  const claim = (...keys: string[]) => keys.map((k) => (used.add(k), named(k)));

  const gtinFixable = [...claim("MM-HB-001", "NS-PB-002"), ...take(10, isPrint)];
  const gtinBroken = [...claim("VF-PB-003"), ...take(5, isPrint)];
  const imageSmall = [...claim("CR-PB-005"), ...take(8)];
  const saleNoDates = [...claim("BH-PB-006"), ...take(8)];
  const brandEmpty = [...claim("JE-EB-004"), ...take(40)];
  const shortPilot = take(6, isPrint);
  const shortOther = [...claim("PE-AB-007"), ...take(10, (v) => !isPrint(v))];
  const pagesMissing = [...claim("MM-PB-001"), ...take(10, isPrint)];
  const matchTitle = [...claim("OT-HB-008"), ...take(3, isPrint)];
  const pilotRest = take(412 - shortPilot.length - pagesMissing.length - matchTitle.length, isPrint);

  for (const v of gtinFixable) v.fields.gtin = "";
  gtinBroken.forEach((v, i) => {
    v.fields.gtin = "";
    v.fields.isbn = i < 3 ? brokenIsbn(Number(v.fields.id)) : "";
  });
  imageSmall.forEach((v, i) => (v.imageSize = i % 2 ? [64, 96] : [80, 120]));
  for (const v of saleNoDates) {
    v.fields.salePrice = (Number(v.fields.price) * 0.7).toFixed(2);
    v.hasSaleDates = false;
  }
  for (const v of brandEmpty) v.fields.brand = "";
  for (const v of [...shortPilot, ...shortOther]) v.fields.description = `${v.fields.title}. A classic novel.`;
  pagesMissing.forEach((v, i) => {
    v.fields.pageCount = "";
    v.fields.legacyPages = i === 0 ? "880" : i < 9 ? String(300 + i * 41) : "";
  });
  for (const v of matchTitle) v.walmartMatchTitle = `${v.fields.title} (Illustrated)`;
  for (const v of [...shortPilot, ...pagesMissing, ...matchTitle, ...pilotRest]) v.fields.tags = "walmart-pilot";
  // Bestsellers, which the Google feed labels for ads: the plain and clothbound editions of eight titles.
  for (const v of books) {
    const [base, collection = ""] = v.fields.title.split(": ");
    if (BESTSELLERS.has(base) && (collection === "" || collection === "Clothbound Classics"))
      v.fields.tags = v.fields.tags ? `${v.fields.tags}, bestseller` : "bestseller";
  }

  const giftCards = generateOther(
    12,
    { category: "Gift cards", edition: "Gift card", name: (i) => `Gift card, $${[10, 25, 50, 100][i % 4]}`, price: (i) => `${[10, 25, 50, 100][i % 4]}.00` },
    domain,
    "",
  );
  const events = generateOther(
    24,
    { category: "Events", edition: "Ticket", name: (i) => `Reading evening ticket, ${["January", "February", "March", "April", "May", "June"][i % 6]} ${2027}, seat ${Math.floor(i / 6) + 1}`, price: () => "12.00" },
    domain,
    "",
  );
  const subscriptions = generateOther(
    36,
    { category: "Subscriptions", edition: "Subscription", name: (i) => `Classic of the month, ${[3, 6, 12][i % 3]} months, plan ${Math.floor(i / 3) + 1}`, price: (i) => `${[45, 85, 160][i % 3]}.00` },
    domain,
    "",
  );

  return [...books, ...giftCards, ...events, ...subscriptions];
}

function outlet(): SourceVariant[] {
  const domain = "outlet.irvingbooks.example";
  const books = generateBooks({ shop: "outlet", products: 115, domain, skuPrefix: "OUT-", isbnOffset: 500000 });
  const rand = mulberry32(7);
  for (const v of shuffle(books, rand).slice(0, 4)) v.fields.condition = "";
  const giftCards = generateOther(
    6,
    { category: "Gift cards", edition: "Gift card", name: (i) => `Outlet gift card, $${[10, 25, 50][i % 3]}`, price: (i) => `${[10, 25, 50][i % 3]}.00` },
    domain,
    "OUT-",
  );
  return [...books, ...giftCards];
}

/**
 * A shop added in the dashboard: its stand-in catalog is books like the sample's, with a few
 * gaps the first approval can show. Imports always produce the same catalog for the same spec.
 */
export function addedShopCatalog(domain: string, spec: CatalogSpec): SourceVariant[] {
  const books = generateBooks({ shop: domain, products: spec.products, domain, skuPrefix: spec.skuPrefix, isbnOffset: spec.isbnOffset });
  books.forEach((v, i) => {
    if (i % 13 === 5) v.fields.brand = "";
    if (i % 29 === 11 && PRINT_EDITIONS.has(v.fields.edition)) v.fields.gtin = "";
    if (i % 31 === 7) v.fields.description = `${v.fields.title}. A classic novel.`;
  });
  return books;
}

const cache = new Map<string, SourceVariant[]>();
const GENERATORS: Record<string, () => SourceVariant[]> = { "shop-ib": irvingBooks, "shop-outlet": outlet };

/** Shops added in the dashboard tell the catalog how to stand in for their store. */
export function registerCatalog(shopId: string, domain: string, spec: CatalogSpec) {
  if (!GENERATORS[shopId]) GENERATORS[shopId] = () => addedShopCatalog(domain, spec);
}

export function catalogFor(shopId: string): SourceVariant[] {
  const generate = GENERATORS[shopId];
  if (!generate) return [];
  if (!cache.has(shopId)) cache.set(shopId, generate());
  return cache.get(shopId)!;
}
