// Starter catalog: common grocery items and their usual section. Store is always "Either".
// Used when the household hasn't placed an item before. Corrections go to the household's item memory.

import { normalizeName } from "./normalize";

const CATALOG_BY_SECTION: Record<string, string[]> = {
  Produce: [
    "onion", "red onion", "yellow onion", "white onion", "green onion", "scallion", "shallot", "garlic", "ginger",
    "potato", "sweet potato", "russet potato", "carrot", "celery", "broccoli", "cauliflower", "cabbage",
    "lettuce", "romaine", "spinach", "baby spinach", "kale", "arugula", "spring mix", "mixed greens",
    "tomato", "cherry tomato", "grape tomato", "roma tomato", "cucumber", "zucchini", "yellow squash",
    "butternut squash", "bell pepper", "red bell pepper", "green bell pepper", "jalapeno", "poblano",
    "mushroom", "cremini mushroom", "corn", "green bean", "asparagus", "brussels sprouts", "eggplant",
    "avocado", "lemon", "lime", "orange", "apple", "banana", "strawberry", "blueberry", "raspberry",
    "blackberry", "grape", "pear", "peach", "mango", "pineapple", "watermelon", "cantaloupe", "clementine",
    "cilantro", "parsley", "basil", "mint", "dill", "rosemary", "thyme", "chive", "sage", "oregano leaf",
    "radish", "beet", "leek", "fennel", "snap pea", "snow pea", "bok choy", "salad kit", "coleslaw mix",
  ],
  "Bakery and bread": [
    "bread", "sandwich bread", "whole wheat bread", "sourdough", "baguette", "bagel", "english muffin",
    "tortilla", "flour tortilla", "corn tortilla", "pita", "naan", "hamburger bun", "hot dog bun", "roll",
    "dinner roll", "croissant", "brioche", "flatbread", "taco shell",
  ],
  Meats: [
    "ground beef", "ground turkey", "ground pork", "ground chicken", "chicken breast", "chicken thigh",
    "chicken drumstick", "chicken wing", "whole chicken", "rotisserie chicken", "steak", "flank steak",
    "sirloin", "ribeye", "chuck roast", "pot roast", "stew meat", "pork chop", "pork tenderloin",
    "pork shoulder", "pork loin", "bacon", "sausage", "italian sausage", "breakfast sausage", "kielbasa",
    "ham", "deli turkey", "deli ham", "salami", "pepperoni", "hot dog", "chorizo", "salmon", "cod",
    "tilapia", "shrimp", "tuna steak", "meatball",
  ],
  Cheeses: [
    "cheddar", "cheddar cheese", "shredded cheddar", "shredded cheese", "mexican cheese blend", "mozzarella",
    "shredded mozzarella", "fresh mozzarella", "parmesan", "parmesan cheese", "grated parmesan", "parmigiano reggiano",
    "pecorino", "monterey jack", "pepper jack", "colby jack", "swiss cheese", "provolone", "feta", "goat cheese",
    "ricotta", "cream cheese", "cottage cheese", "brie", "gouda", "blue cheese", "american cheese",
    "string cheese", "cotija", "queso fresco", "gruyere", "havarti",
  ],
  "Dairy and eggs": [
    "milk", "whole milk", "2% milk", "skim milk", "almond milk", "oat milk", "egg", "butter", "unsalted butter",
    "salted butter", "heavy cream", "heavy whipping cream", "half and half", "sour cream", "yogurt",
    "greek yogurt", "plain yogurt", "buttermilk", "whipped cream", "coffee creamer", "orange juice",
  ],
  Pantry: [
    "pasta", "spaghetti", "penne", "macaroni", "egg noodles", "lasagna noodle", "rice", "white rice",
    "brown rice", "jasmine rice", "basmati rice", "quinoa", "couscous", "oats", "rolled oats", "flour",
    "all purpose flour", "bread flour", "sugar", "brown sugar", "powdered sugar", "honey", "maple syrup",
    "baking soda", "baking powder", "yeast", "vanilla extract", "cocoa powder", "chocolate chip", "cornstarch",
    "olive oil", "extra virgin olive oil", "vegetable oil", "canola oil", "avocado oil", "sesame oil",
    "cooking spray", "vinegar", "white vinegar", "apple cider vinegar", "red wine vinegar", "balsamic vinegar",
    "rice vinegar", "soy sauce", "fish sauce", "worcestershire sauce", "hot sauce", "sriracha", "ketchup",
    "mustard", "dijon mustard", "mayonnaise", "bbq sauce", "salsa", "pasta sauce", "marinara sauce",
    "tomato sauce", "tomato paste", "diced tomato", "crushed tomato", "canned tomato", "whole tomato",
    "black bean", "kidney bean", "pinto bean", "cannellini bean", "chickpea", "garbanzo bean", "refried bean",
    "lentil", "chicken broth", "chicken stock", "beef broth", "beef stock", "vegetable broth", "coconut milk",
    "peanut butter", "jelly", "jam", "breadcrumb", "panko", "salt", "kosher salt", "sea salt", "black pepper",
    "pepper", "garlic powder", "onion powder", "paprika", "smoked paprika", "chili powder", "cumin",
    "ground cumin", "oregano", "dried oregano", "dried basil", "dried thyme", "italian seasoning",
    "red pepper flake", "cayenne", "cinnamon", "ground cinnamon", "nutmeg", "bay leaf", "taco seasoning",
    "curry powder", "turmeric", "coriander", "cereal", "granola", "coffee", "tea", "almond", "walnut", "pecan",
    "peanut", "cashew", "raisin", "tuna", "canned tuna", "green chile", "olive", "pickle", "capers", "broth",
  ],
  Frozen: [
    "frozen pea", "frozen corn", "frozen broccoli", "frozen vegetable", "frozen mixed vegetable",
    "frozen berry", "frozen strawberry", "frozen blueberry", "frozen spinach", "frozen fry", "tater tot",
    "frozen pizza", "frozen waffle", "waffles", "ice cream", "frozen shrimp", "frozen meatball",
    "frozen chicken nugget", "chicken nugget", "frozen burrito", "frozen dumpling", "frozen fish stick",
    "pie crust", "puff pastry",
  ],
  Snacks: [
    "chips", "tortilla chips", "potato chips", "crackers", "pretzel", "popcorn", "fruit snack", "granola bar",
    "cookie", "goldfish", "applesauce", "trail mix", "rice cake", "dried mango", "dark chocolate",
    "peanut butter cups", "veggie straw",
  ],
  Household: [
    "paper towel", "toilet paper", "napkin", "dish soap", "dishwasher detergent", "laundry detergent",
    "trash bag", "aluminum foil", "plastic wrap", "parchment paper", "zip bag", "sandwich bag", "diapers",
    "wipes", "baby wipes", "hand soap", "sponge", "tissue", "shampoo", "toothpaste",
  ],
};

const CATALOG = new Map<string, string>();
for (const [section, names] of Object.entries(CATALOG_BY_SECTION)) {
  for (const name of names) CATALOG.set(normalizeName(name), section);
}

export const CATALOG_SIZE = CATALOG.size;

/**
 * Finds the catalog section for an item, trying the full name and then shorter endings
 * ("boneless skinless chicken thigh" -> "chicken thigh").
 */
export function catalogSection(normalizedName: string): string | null {
  const words = normalizedName.split(" ").filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const candidate = words.slice(i).join(" ");
    const section = CATALOG.get(candidate);
    if (section) return section;
  }
  return null;
}
