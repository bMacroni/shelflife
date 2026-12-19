// A picture for every grocery on the list. The pictures are Microsoft's Fluent Emoji 3D art (MIT license),
// saved small in public/food (see public/food/LICENSE.md). Matching runs on the phone and is cached per name.

import { normalizeName } from "./normalize";

/** Picture name (a file in public/food) -> the groceries it stands for, written as people write them. */
const PICTURES: Record<string, string[]> = {
  "onion": ["onion", "shallot", "scallion", "green onion", "leek", "pearl onion"],
  "garlic": ["garlic", "garlic clove", "clove garlic"],
  "ginger": ["ginger", "ginger root", "turmeric root"],
  "potato": ["potato", "russet", "yukon gold", "hash brown", "tater tot"],
  "sweet-potato": ["sweet potato", "yam"],
  "carrot": ["carrot", "baby carrot", "parsnip"],
  "broccoli": ["broccoli", "broccolini", "cauliflower", "romanesco"],
  "leafy-green": [
    "lettuce", "romaine", "spinach", "kale", "arugula", "spring mix", "mixed green", "greens", "cabbage",
    "bok choy", "chard", "collard", "celery", "iceberg", "butter lettuce", "salad kit", "coleslaw mix", "coleslaw",
    "brussels sprout", "sprout", "green", "brussels sprouts", "sprouts",
  ],
  "salad": ["salad"],
  "tomato": ["tomato", "cherry tomato", "grape tomato", "roma", "tomatillo"],
  "cucumber": ["cucumber", "zucchini", "pickle", "gherkin", "yellow squash", "squash"],
  "bell-pepper": [
    "bell pepper", "pepper red", "sweet pepper", "mini pepper", "green pepper", "red pepper", "yellow pepper",
    "orange pepper",
  ],
  "hot-pepper": [
    "jalapeno", "poblano", "serrano", "habanero", "chili", "chile", "green chile", "chipotle", "red pepper flake",
    "cayenne", "hot sauce", "sriracha", "chili powder", "chili flake",
  ],
  "mushroom": ["mushroom", "cremini", "portobello", "shiitake", "button mushroom"],
  "corn": ["corn", "sweet corn", "corn on cob", "cornmeal", "polenta", "masa"],
  "pea-pod": [
    "pea", "snap pea", "snow pea", "green bean", "edamame", "string bean", "haricot vert", "asparagus", "okra",
  ],
  "eggplant": ["eggplant", "aubergine"],
  "avocado": ["avocado", "guacamole"],
  "lemon": ["lemon", "lemon juice", "lemon zest"],
  "lime": ["lime", "lime juice", "key lime"],
  "orange": ["orange", "clementine", "mandarin", "tangerine", "cutie", "grapefruit", "orange juice", "citrus"],
  "apple": ["apple", "honeycrisp", "gala", "fuji", "granny smith", "applesauce"],
  "banana": ["banana", "plantain"],
  "strawberry": ["strawberry"],
  "blueberry": ["blueberry", "berry", "blackberry", "raspberry", "cranberry", "mixed berry"],
  "grape": ["grape", "raisin"],
  "pear": ["pear"],
  "peach": ["peach", "nectarine", "apricot", "plum"],
  "cherry": ["cherry"],
  "mango": ["mango", "papaya"],
  "pineapple": ["pineapple"],
  "watermelon": ["watermelon"],
  "melon": ["melon", "cantaloupe", "honeydew"],
  "kiwi": ["kiwi"],
  "coconut": ["coconut", "coconut milk", "coconut cream", "coconut oil"],
  "herb": [
    "herb", "cilantro", "parsley", "basil", "mint", "dill", "rosemary", "thyme", "chive", "sage", "oregano leaf",
    "tarragon", "bay leaf", "fennel", "microgreen",
  ],
  "bread": [
    "bread", "loaf", "sandwich bread", "sourdough", "whole wheat bread", "texas toast", "toast", "brioche", "roll",
    "dinner roll", "bun", "hamburger bun", "slider bun", "breadcrumb", "panko", "crouton", "stuffing",
  ],
  "baguette": ["baguette", "french bread", "ciabatta", "hoagie", "sub roll", "hot dog bun"],
  "croissant": ["croissant", "pastry", "puff pastry", "danish", "crescent roll"],
  "bagel": ["bagel", "english muffin"],
  "flatbread": [
    "flatbread", "naan", "pita", "tortilla", "flour tortilla", "corn tortilla", "wrap", "lavash", "pizza dough",
  ],
  "taco": ["taco", "taco shell", "tostada"],
  "pretzel": ["pretzel"],
  "pancake": ["pancake", "pancake mix", "crepe", "bisquick", "maple syrup", "syrup", "pancakes"],
  "waffle": ["waffle", "waffles"],
  "cake": ["cake", "pie crust", "cake mix", "frosting", "cheesecake", "pie"],
  "cupcake": ["cupcake", "muffin", "muffin mix", "sprinkles"],
  "doughnut": ["doughnut", "donut"],
  "steak": [
    "beef", "steak", "ground beef", "sirloin", "ribeye", "flank steak", "chuck", "roast", "pot roast", "stew meat",
    "brisket", "pork", "pork chop", "pork tenderloin", "pork shoulder", "pork loin", "lamb", "venison", "veal",
    "short rib", "rib", "ground pork", "meat", "bison",
  ],
  "chicken": [
    "chicken", "chicken breast", "chicken thigh", "drumstick", "chicken wing", "wing", "whole chicken",
    "rotisserie chicken", "ground chicken", "chicken tender", "tender", "cutlet", "nugget", "chicken nugget",
  ],
  "turkey": ["turkey", "ground turkey", "deli turkey", "turkey breast"],
  "bacon": [
    "bacon", "pancetta", "prosciutto", "ham", "deli ham", "salami", "pepperoni", "deli meat", "lunch meat",
    "cold cut", "capicola",
  ],
  "sausage": [
    "sausage", "italian sausage", "breakfast sausage", "bratwurst", "brat", "kielbasa", "chorizo", "hot dog",
    "frank",
  ],
  "pasta": [
    "meatball", "spaghetti", "pasta", "penne", "macaroni", "rigatoni", "linguine", "fettuccine", "lasagna",
    "lasagna noodle", "rotini", "ziti", "orzo", "tortellini", "ravioli", "gnocchi", "egg noodle", "noodle",
    "mac and cheese", "shell", "noodles", "egg noodles", "lasagna noodles",
  ],
  "fish": [
    "fish", "salmon", "cod", "tilapia", "tuna steak", "halibut", "trout", "mahi", "catfish", "haddock",
    "fish stick", "fish fillet", "fillet", "anchovy", "sardine",
  ],
  "shrimp": ["shrimp", "prawn", "frozen shrimp"],
  "crab": ["crab", "imitation crab", "lobster", "scallop"],
  "cheese": [
    "cheese", "cheddar", "mozzarella", "parmesan", "parmigiano reggiano", "pecorino", "monterey jack", "jack",
    "pepper jack", "colby", "swiss", "provolone", "feta", "goat cheese", "ricotta", "brie", "gouda", "blue cheese",
    "american cheese", "string cheese", "cotija", "queso", "queso fresco", "gruyere", "havarti",
    "mexican cheese blend", "cheese blend", "mascarpone", "burrata", "manchego", "asiago", "cottage cheese",
    "cream cheese",
  ],
  "egg": ["egg", "egg white", "dozen egg"],
  "butter": ["butter", "margarine", "ghee", "unsalted butter", "salted butter", "shortening", "lard"],
  "milk": [
    "milk", "whole milk", "2% milk", "2 milk", "skim milk", "almond milk", "oat milk", "soy milk", "heavy cream",
    "cream", "heavy whipping cream", "whipping cream", "half and half", "buttermilk", "coffee creamer", "creamer",
    "evaporated milk", "condensed milk", "kefir", "eggnog",
  ],
  "bowl": [
    "yogurt", "greek yogurt", "plain yogurt", "sour cream", "cereal", "granola", "oat", "rolled oat", "oatmeal",
    "muesli", "cheerios", "grits", "cream of wheat", "oats", "rolled oats", "steel cut oats", "quick oats",
  ],
  "ice-cream": [
    "ice cream", "gelato", "sorbet", "frozen yogurt", "popsicle", "whipped cream", "whipped topping", "cool whip",
  ],
  "rice": [
    "rice", "white rice", "brown rice", "jasmine rice", "basmati rice", "quinoa", "couscous", "risotto", "arborio",
    "wild rice", "barley", "farro",
  ],
  "noodles": [
    "ramen", "udon", "soba", "rice noodle", "lo mein", "pho", "instant noodle", "ramen noodles", "rice noodles",
  ],
  "flour": [
    "flour", "all purpose flour", "bread flour", "wheat", "cornstarch", "baking soda", "baking powder", "yeast",
    "bran", "flaxseed", "chia seed", "seed", "sesame seed", "sunflower seed",
  ],
  "salt": [
    "taco seasoning",
    "salt", "kosher salt", "sea salt", "black pepper", "pepper", "peppercorn", "garlic powder", "onion powder",
    "paprika", "smoked paprika", "cumin", "oregano", "italian seasoning", "cinnamon", "nutmeg", "curry powder",
    "coriander", "seasoning", "spice", "allspice", "clove", "cardamom", "garam masala",
    "everything bagel seasoning", "ranch seasoning", "msg", "sugar", "brown sugar", "powdered sugar", "sweetener",
  ],
  "honey": ["honey", "agave", "molasses"],
  "jar": [
    "jar", "jam", "jelly", "preserve", "peanut butter", "almond butter", "nutella", "salsa", "pasta sauce",
    "marinara", "marinara sauce", "alfredo", "pesto", "sauce", "tomato sauce", "bbq sauce", "barbecue sauce",
    "mayonnaise", "mayo", "mustard", "dijon mustard", "ketchup", "relish", "dressing", "ranch", "caesar",
    "vinaigrette", "hummus", "dip", "queso dip", "enchilada sauce", "curry paste", "tahini", "capers",
    "olive tapenade", "pickled",
  ],
  "can": [
    "canned tuna", "tuna", "canned chicken", "spam",
    "can", "canned", "canned tomato", "diced tomato", "crushed tomato", "whole tomato", "tomato paste", "paste",
    "soup", "condensed soup", "cream of mushroom", "cream of chicken", "pumpkin puree", "pumpkin", "canned corn",
    "canned bean", "refried bean", "black bean", "kidney bean", "pinto bean", "cannellini bean", "navy bean",
    "bean", "chickpea", "garbanzo bean", "lentil", "broth", "stock", "chicken broth", "chicken stock", "beef broth",
    "beef stock", "vegetable broth", "bouillon",
  ],
  "beans": ["dry bean", "dried bean", "split pea", "black eyed pea", "lima bean"],
  "bottle": [
    "oil", "vegetable oil", "canola oil", "avocado oil", "sesame oil", "cooking spray", "vinegar", "white vinegar",
    "apple cider vinegar", "red wine vinegar", "balsamic vinegar", "balsamic", "rice vinegar", "soy sauce",
    "tamari", "fish sauce", "worcestershire sauce", "worcestershire", "vanilla", "vanilla extract", "extract",
    "liquid smoke", "teriyaki",
  ],
  "olive": ["olive", "olive oil", "extra virgin olive oil", "kalamata", "green olive", "black olive"],
  "peanut": [
    "peanut", "almond", "walnut", "pecan", "cashew", "pistachio", "nut", "mixed nut", "hazelnut", "macadamia",
    "pine nut", "trail mix",
  ],
  "chestnut": ["chestnut", "pumpkin seed"],
  // Produce with no picture of its own.
  "basket": ["butternut squash", "acorn squash", "spaghetti squash", "beet", "radish", "turnip", "rutabaga", "jicama", "produce"],
  "chocolate": [
    "chocolate", "chocolate chip", "dark chocolate", "cocoa", "cocoa powder", "chocolate bar", "candy bar",
    "peanut butter cup", "brownie mix", "brownie",
  ],
  "cookie": ["cookie", "oreo", "graham cracker", "biscotti", "wafer", "animal cracker", "oreos"],
  "candy": ["candy", "gummy", "fruit snack", "marshmallow", "lollipop", "mint candy", "jelly bean"],
  "coffee": ["coffee", "espresso", "cold brew", "coffee bean", "k cup", "coffee pod"],
  "tea": ["tea", "green tea", "matcha", "chai", "tea bag"],
  "juice": ["juice", "juice box", "apple juice", "lemonade", "capri sun"],
  "soda": [
    "soda", "pop", "cola", "sparkling water", "seltzer", "la croix", "energy drink", "sports drink", "gatorade",
    "drink", "water", "bottled water", "drink mix",
  ],
  "wine": ["wine", "red wine", "white wine", "cooking wine", "sherry"],
  "beer": ["beer", "ale", "lager", "cider", "hard seltzer"],
  "soup": ["chili mix", "stew", "soup mix", "ramen soup"],
  "dumpling": ["dumpling", "potsticker", "gyoza", "pierogi", "wonton", "egg roll", "spring roll"],
  "burrito": ["burrito", "frozen burrito", "enchilada"],
  "pizza": ["pizza", "frozen pizza", "pizza roll", "calzone", "bagel bite"],
  "fries": [
    "fry", "fries", "french fry", "chip", "chips", "potato chip", "tortilla chip", "veggie straw", "dorito",
    "cheeto", "doritos", "cheetos",
  ],
  "popcorn": ["popcorn", "kettle corn"],
  "cracker": [
    "cracker", "crackers", "rice cake", "goldfish", "saltine", "ritz", "wheat thin", "triscuit", "pita chip",
  ],
  "sandwich": ["sandwich", "lunchable", "sub"],
  "ice": ["ice", "ice cube", "frozen vegetable", "frozen mixed vegetable", "frozen"],
  "sushi": ["sushi", "nori", "seaweed"],
  "falafel": ["falafel"],
  "paper-roll": [
    "paper towel", "toilet paper", "tissue", "napkin", "kleenex", "paper plate", "paper", "aluminum foil", "foil",
    "plastic wrap", "parchment paper", "wax paper", "zip bag", "ziploc", "sandwich bag", "freezer bag",
    "storage bag", "bag",
  ],
  "soap": [
    "soap", "hand soap", "bar soap", "body wash", "dish soap", "dishwasher detergent", "dishwasher pod",
    "detergent", "laundry detergent", "laundry pod", "fabric softener", "dryer sheet", "bleach", "cleaner",
    "disinfectant", "clorox",
  ],
  "sponge": ["sponge", "scrubber", "steel wool"],
  "lotion": [
    "lotion", "shampoo", "conditioner", "sunscreen", "deodorant", "hand sanitizer", "sanitizer", "moisturizer",
    "face wash", "baby wash", "diaper cream",
  ],
  "toothbrush": ["toothbrush", "toothpaste", "floss", "mouthwash"],
  "trash": ["trash bag", "garbage bag", "trash", "bin liner"],
  "baby": [
    "diapers", "diaper", "wipes", "baby wipe", "wipe", "formula", "baby food", "baby bottle", "pull up", "pacifier",
  ],
  "battery": ["battery", "batteries"],
  "bulb": ["light bulb", "bulb"],
  "pet": ["dog food", "dog treat", "cat food", "cat litter", "litter", "pet food", "treat", "bone"],
  "candle": ["candle"],
  "flower": ["flower", "bouquet"],
  "pill": ["vitamin", "medicine", "ibuprofen", "tylenol", "advil", "allergy"],
  "bandage": ["bandage", "band aid"],
};

const BY_NAME = new Map<string, string>();
for (const [picture, names] of Object.entries(PICTURES)) {
  for (const name of names) {
    const key = normalizeName(name);
    if (key && !BY_NAME.has(key)) BY_NAME.set(key, picture);
  }
}

export const FOOD_PICTURE_COUNT = Object.keys(PICTURES).length;
export const MATCH_WORDS = BY_NAME.size;

/** When no word in the name matches: a picture for the item's section, by words in the section's name. */
const SECTION_PICTURES: [RegExp, string][] = [
  [/produce|fruit|veg/, "basket"],
  [/bak|bread/, "bread"],
  [/meat|butcher|deli|seafood|fish/, "steak"],
  [/chees/, "cheese"],
  [/dairy|egg|milk/, "milk"],
  [/frozen|freez/, "ice"],
  [/snack|chip/, "popcorn"],
  [/drink|beverage|soda|juice/, "soda"],
  [/spice|baking/, "salt"],
  [/pantry|canned|dry|grocery/, "can"],
  [/household|clean|paper|home/, "soap"],
  [/baby|kid/, "baby"],
  [/pet|dog|cat/, "pet"],
  [/health|beauty|personal|pharm/, "lotion"],
];

/** The picture for anything that matches nothing: shopping bags. */
export const FALLBACK_PICTURE = "bags";

/**
 * The picture name for a list item: the longest run of words in its name that matches a known grocery
 * (rightmost first, since the last word is usually the thing itself: "cherry tomato", "tomato paste"),
 * then its section, then shopping bags.
 */
export function pictureFor(itemName: string, sectionName?: string | null): string {
  return matchName(normalizeName(itemName)) ?? sectionPicture(sectionName) ?? FALLBACK_PICTURE;
}

const cache = new Map<string, string | null>();

export function matchName(normalized: string): string | null {
  const hit = cache.get(normalized);
  if (hit !== undefined) return hit;
  const words = normalized.split(" ").filter(Boolean);
  // Some words stay plural when normalized ("chips", "noodles"), so try each run of words without a final s too.
  const bare = words.map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
  let found: string | null = null;
  search: for (let size = words.length; size > 0; size--) {
    for (let start = words.length - size; start >= 0; start--) {
      const picture =
        BY_NAME.get(words.slice(start, start + size).join(" ")) ?? BY_NAME.get(bare.slice(start, start + size).join(" "));
      if (picture) {
        found = picture;
        break search;
      }
    }
  }
  cache.set(normalized, found);
  return found;
}

function sectionPicture(sectionName?: string | null): string | null {
  if (!sectionName) return null;
  const name = sectionName.toLowerCase();
  return SECTION_PICTURES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/** Where the picture's file is served from. */
export function pictureSrc(picture: string): string {
  return `/food/${picture}.webp`;
}
