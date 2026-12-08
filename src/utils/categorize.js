// Guess a potluck category from the dish name, e.g. "pumpkin pie" -> "dessert".
// The longest matching phrase wins, so "hot chocolate" is a drink, "ice cream" a
// dessert and "sweet potato casserole" a side. Returns null when nothing matches.
// Used by the page (live guess while typing) and the API (when no category is sent).

const KEYWORDS = {
  supplies: [
    'plate', 'paper plate', 'cup', 'solo cup', 'napkin', 'utensil', 'fork', 'spoon', 'knife', 'knives',
    'cutlery', 'silverware', 'ice', 'bag of ice', 'cooler', 'trash bag', 'garbage bag', 'foil',
    'tablecloth', 'table cloth', 'paper towel', 'tupperware', 'to-go container', 'serving spoon',
    'chafing', 'sterno', 'candle', 'decoration', 'chair', 'table',
  ],
  drinks: [
    'drink', 'beverage', 'wine', 'red wine', 'white wine', 'rose', 'champagne', 'prosecco', 'cava',
    'beer', 'ipa', 'lager', 'cider', 'seltzer', 'hard seltzer', 'sparkling water', 'la croix', 'water',
    'soda', 'pop', 'coke', 'sprite', 'ginger ale', 'juice', 'lemonade', 'iced tea', 'tea', 'coffee',
    'hot chocolate', 'hot cocoa', 'cocoa', 'eggnog', 'egg nog', 'punch', 'sangria', 'mimosa', 'cocktail',
    'mocktail', 'margarita', 'mulled wine', 'spritz', 'vodka', 'whiskey', 'whisky', 'bourbon', 'tequila',
    'rum', 'gin', 'liquor', 'booze', 'kombucha', 'milk',
  ],
  dessert: [
    'dessert', 'pie', 'apple pie', 'pumpkin pie', 'pecan pie', 'cake', 'cupcake', 'cheesecake',
    'cookie', 'christmas cookie', 'sugar cookie', 'gingerbread', 'brownie', 'blondie', 'bar', 'lemon bar',
    'fudge', 'candy', 'candies', 'chocolate', 'truffle', 'tart', 'cobbler', 'crisp', 'crumble', 'pudding',
    'bread pudding', 'banana pudding', 'ice cream', 'gelato', 'sorbet', 'trifle', 'tiramisu', 'cannoli',
    'macaron', 'macaroon', 'donut', 'doughnut', 'pastry', 'pastries', 'baklava', 'flan', 'mousse',
    'yule log', 'buche de noel', 'panettone', 'stollen', 'biscotti', 'peppermint bark', 'bark', 'sweets',
    'treat', 'rice krispie', 'snickerdoodle', 'babka', 'churro', 'eclair', 'meringue', 'pavlova',
    'fruitcake', 'fruit cake', 'pound cake', 'coffee cake', 'whoopie pie', 'creme brulee', 'brulee', 'panna cotta', 'custard', 'cinnamon roll', 'sticky bun',
  ],
  appetizer: [
    'appetizer', 'app', 'apps', 'snack', 'chip', 'tortilla chip', 'potato chip', 'dip', 'salsa',
    'guacamole', 'guac', 'queso', 'hummus', 'spinach dip', 'artichoke dip', 'french onion dip',
    'seven layer dip', '7 layer dip', 'cheese board', 'cheese plate', 'charcuterie', 'crudite',
    'crudites', 'veggie tray', 'veggie platter', 'vegetable tray', 'fruit tray', 'fruit platter',
    'cracker', 'pretzel', 'popcorn', 'nuts', 'mixed nuts', 'trail mix', 'chex mix', 'party mix',
    'deviled egg', 'egg roll', 'spring roll', 'pigs in a blanket', 'pig in a blanket', 'meatball',
    'wing', 'chicken wing', 'buffalo wing', 'slider', 'bruschetta', 'crostini', 'stuffed mushroom',
    'shrimp cocktail', 'olive', 'pickle', 'dumpling', 'potsticker', 'samosa', 'empanada', 'spanakopita',
    'cheese ball', 'baked brie', 'brie', 'pinwheel', 'skewer', 'caprese skewer', 'nachos', 'nacho',
    'taquito', 'quesadilla', 'mozzarella stick', 'jalapeno popper', 'popper', 'finger food',
    'hors d\'oeuvre', 'tapenade', 'pate', 'smoked salmon', 'lox', 'edamame',
  ],
  side: [
    'side', 'mashed potato', 'potato', 'potatoes', 'sweet potato', 'roasted potato', 'scalloped potato',
    'au gratin', 'gratin', 'fries', 'tater tot', 'hash brown', 'latke', 'stuffing', 'dressing',
    'mac and cheese', 'mac & cheese', 'mac n cheese', 'macaroni and cheese', 'macaroni', 'green bean',
    'green bean casserole', 'bean', 'baked beans', 'corn', 'creamed corn', 'corn casserole',
    'cornbread', 'corn bread', 'brussels sprout', 'brussel sprout', 'carrot', 'glazed carrot',
    'broccoli', 'cauliflower', 'asparagus', 'squash', 'butternut squash', 'zucchini', 'veggies',
    'vegetable', 'roasted vegetable', 'roasted veggies', 'greens', 'collard greens', 'spinach',
    'cranberry sauce', 'cranberry', 'gravy', 'applesauce', 'salad', 'green salad', 'caesar salad',
    'caesar', 'potato salad', 'pasta salad', 'coleslaw', 'slaw', 'fruit salad', 'grain salad',
    'quinoa', 'couscous', 'rice', 'fried rice', 'pilaf', 'risotto', 'polenta', 'grits', 'beets',
    'bread', 'roll', 'dinner roll', 'rolls', 'biscuit', 'garlic bread', 'focaccia', 'baguette',
    'croissant', 'naan', 'yorkshire pudding', 'kugel', 'casserole', 'succotash', 'ratatouille',
  ],
  entree: [
    'entree', 'main', 'main dish', 'turkey', 'ham', 'honey ham', 'glazed ham', 'roast', 'pot roast',
    'prime rib', 'rib roast', 'beef', 'brisket', 'tenderloin', 'beef tenderloin', 'beef wellington',
    'steak', 'pork', 'pulled pork', 'pork loin', 'pork tenderloin', 'ribs', 'chicken', 'roast chicken',
    'fried chicken', 'chicken parm', 'chicken parmesan', 'duck', 'goose', 'lamb', 'leg of lamb',
    'rack of lamb', 'salmon', 'fish', 'cod', 'shrimp', 'seafood', 'lobster', 'crab', 'crab cake',
    'feast of the seven fishes', 'lasagna', 'lasagne', 'baked ziti', 'ziti', 'pasta', 'spaghetti',
    'penne', 'manicotti', 'stuffed shells', 'ravioli', 'gnocchi', 'enchilada', 'tamale', 'taco',
    'burrito', 'chili', 'curry', 'stew', 'soup', 'gumbo', 'jambalaya', 'paella', 'pot pie',
    'chicken pot pie', 'shepherd\'s pie', 'shepherds pie', 'meatloaf', 'quiche', 'frittata',
    'stir fry', 'biryani', 'tofu', 'tikka masala', 'pizza', 'sandwich', 'sub', 'hoagie', 'burger',
    'sausage', 'kielbasa', 'pierogi', 'casserole dish', 'sloppy joe', 'bbq', 'barbecue', 'kebab',
    'kabob', 'gyro', 'falafel', 'mole', 'carnitas', 'birria', 'pho', 'ramen', 'noodles', 'lo mein',
  ],
}

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Each phrase matches as whole words, allowing a plural "s"/"es".
const RULES = Object.entries(KEYWORDS)
  .flatMap(([category, phrases]) =>
    phrases.map((phrase) => ({
      category,
      length: phrase.length,
      regex: new RegExp(`(^|[^a-z])${escape(phrase).replace(/ /g, '[\\s-]+')}(e?s)?(?![a-z])`),
    })),
  )
  .sort((a, b) => b.length - a.length)

export function categorize(dish) {
  const text = String(dish ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
  if (!text.trim()) return null
  const rule = RULES.find((r) => r.regex.test(text))
  return rule ? rule.category : null
}
