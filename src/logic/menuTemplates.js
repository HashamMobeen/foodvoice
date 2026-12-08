// SIMULATED menu templates by cuisine. These are generic dish names commonly sold in
// Islamabad, NOT the real menu of any specific restaurant. Prices are rough PKR
// placeholders, scaled per restaurant by a seeded "price tier". The UI must label menus
// as simulated (brief: menus, prices, tags and deals are simulated).
//
// item: [name, basePricePKR, tags[]]   tags: 'spicy' | 'vegetarian'   (all items are halal-tagged)

export const MENU_VERSION = 3

const D = {
  // shared pools
  drinks: [['Soft drink (345 ml)', 120, ['vegetarian']], ['Mineral water (500 ml)', 80, ['vegetarian']], ['Fresh lime', 180, ['vegetarian']], ['Lassi', 220, ['vegetarian']]],
  fastDrinks: [['Soft drink (345 ml)', 120, ['vegetarian']], ['Mineral water (500 ml)', 80, ['vegetarian']], ['Mint margarita', 350, ['vegetarian']], ['Chocolate shake', 450, ['vegetarian']]],
  desiSides: [['Raita', 80, ['vegetarian']], ['Salad', 80, ['vegetarian']], ['Roti', 30, ['vegetarian']], ['Naan', 50, ['vegetarian']]],
  fastSides: [['Regular fries', 250, ['vegetarian']], ['Masala fries', 300, ['vegetarian', 'spicy']], ['Coleslaw', 150, ['vegetarian']], ['Garlic mayo dip', 80, ['vegetarian']]],
}

export const TEMPLATES = {
  pakistani: {
    mains: [['Chicken karahi (half)', 1300, ['spicy']], ['Mutton karahi (half)', 2200, ['spicy']], ['Daal mash', 450, ['vegetarian']], ['Chicken handi', 1200, ['spicy']], ['Mix sabzi', 400, ['vegetarian']], ['Beef nihari', 650, ['spicy']], ['Chicken qorma', 600, []], ['Aloo palak', 380, ['vegetarian']]],
    sides: D.desiSides,
    drinks: D.drinks,
  },
  biryani: {
    mains: [['Chicken biryani', 450, ['spicy']], ['Beef biryani', 520, ['spicy']], ['Sindhi biryani', 500, ['spicy']], ['Chicken biryani (family)', 1500, ['spicy']], ['Aloo biryani', 350, ['vegetarian', 'spicy']], ['Chicken pulao', 420, []]],
    sides: [['Raita', 80, ['vegetarian']], ['Salad', 80, ['vegetarian']], ['Shami kabab', 120, []], ['Kheer', 200, ['vegetarian']]],
    drinks: D.drinks,
  },
  pulao: {
    mains: [['Chicken pulao', 420, []], ['Beef pulao', 500, []], ['Kabuli pulao', 650, []], ['Pulao kabab plate', 600, []], ['Chana pulao', 320, ['vegetarian']]],
    sides: [['Shami kabab', 120, []], ['Raita', 80, ['vegetarian']], ['Salad', 80, ['vegetarian']], ['Kheer', 200, ['vegetarian']]],
    drinks: D.drinks,
  },
  bbq: {
    mains: [['Chicken tikka (leg)', 450, ['spicy']], ['Chicken malai boti', 750, []], ['Seekh kabab (4 pcs)', 700, ['spicy']], ['Beef bihari boti', 900, ['spicy']], ['Mutton chops', 1500, []], ['Chicken reshmi kabab', 750, []], ['Chapli kabab', 400, ['spicy']]],
    sides: D.desiSides,
    drinks: D.drinks,
  },
  afghan: {
    mains: [['Kabuli pulao', 650, []], ['Mutton namkeen karahi (half)', 2400, []], ['Chicken namkeen tikka', 500, []], ['Lamb rosh', 1800, []], ['Mantu dumplings', 700, []], ['Afghani burger', 350, []]],
    sides: [['Afghani naan', 80, ['vegetarian']], ['Salad', 80, ['vegetarian']], ['Raita', 80, ['vegetarian']]],
    drinks: [['Green tea (kahwa)', 120, ['vegetarian']], ...D.drinks],
  },
  burger: {
    mains: [['Zinger burger', 550, []], ['Beef smash burger', 850, []], ['Chicken patty burger', 450, []], ['Spicy zinger burger', 600, ['spicy']], ['Double beef burger', 1150, []], ['Veggie burger', 450, ['vegetarian']], ['Grilled chicken burger', 650, []]],
    sides: D.fastSides,
    drinks: [['Soft drink (345 ml)', 120, ['vegetarian']], ['Chocolate shake', 450, ['vegetarian']], ['Mint margarita', 350, ['vegetarian']]],
  },
  chicken: {
    mains: [['Broast quarter (leg)', 550, []], ['Broast half', 1000, []], ['Hot wings (6 pcs)', 550, ['spicy']], ['Chicken strips (5 pcs)', 600, []], ['Zinger burger', 550, []], ['Chicken nuggets (8 pcs)', 450, []]],
    sides: D.fastSides,
    drinks: D.fastDrinks,
  },
  pizza: {
    mains: [['Chicken tikka pizza (medium)', 1300, ['spicy']], ['Chicken fajita pizza (medium)', 1300, []], ['Margherita pizza (medium)', 1000, ['vegetarian']], ['Pepperoni pizza (medium)', 1500, []], ['Veggie supreme pizza (medium)', 1100, ['vegetarian']], ['Crown crust pizza (large)', 2300, []], ['Chicken tikka pizza (small)', 650, ['spicy']]],
    sides: [['Garlic bread', 350, ['vegetarian']], ['Oven-baked wings (6 pcs)', 600, []], ['Regular fries', 250, ['vegetarian']]],
    drinks: [['Soft drink (1.5 L)', 280, ['vegetarian']], ['Soft drink (345 ml)', 120, ['vegetarian']]],
  },
  chinese: {
    mains: [['Chicken chowmein', 700, []], ['Egg fried rice', 550, []], ['Chicken manchurian with rice', 850, []], ['Kung pao chicken', 900, ['spicy']], ['Chicken shashlik with rice', 850, []], ['Vegetable chowmein', 550, ['vegetarian']], ['Szechuan chicken', 900, ['spicy']]],
    sides: [['Hot and sour soup', 350, ['spicy']], ['Chicken corn soup', 300, []], ['Spring rolls (4 pcs)', 350, []]],
    drinks: D.drinks,
  },
  shawarma: {
    mains: [['Chicken shawarma', 300, []], ['Zinger shawarma', 400, []], ['Platter shawarma', 750, []], ['Beef shawarma', 400, []], ['Spicy chicken shawarma', 330, ['spicy']], ['Falafel wrap', 300, ['vegetarian']]],
    sides: D.fastSides,
    drinks: D.fastDrinks,
  },
  arab: {
    mains: [['Chicken mandi', 1400, []], ['Mutton mandi', 2400, []], ['Chicken shawarma platter', 900, []], ['Falafel plate', 600, ['vegetarian']], ['Mixed grill', 1800, []]],
    sides: [['Hummus with pita', 450, ['vegetarian']], ['Fattoush salad', 450, ['vegetarian']], ['Baklava (2 pcs)', 350, ['vegetarian']]],
    drinks: D.drinks,
  },
  seafood: {
    mains: [['Fried fish (250 g)', 900, ['spicy']], ['Fish and chips', 1100, []], ['Grilled fish', 1300, []], ['Prawn tempura', 1400, []], ['Finger fish (8 pcs)', 900, []]],
    sides: D.fastSides,
    drinks: D.fastDrinks,
  },
  fast_food: {
    mains: [['Zinger burger', 500, []], ['Chicken shawarma', 300, []], ['Club sandwich', 550, []], ['Loaded fries', 650, ['spicy']], ['Chicken roll paratha', 350, ['spicy']], ['Hot dog', 350, []], ['Chicken nuggets (8 pcs)', 450, []]],
    sides: D.fastSides,
    drinks: D.fastDrinks,
  },
  fries: {
    mains: [['Large fries', 400, ['vegetarian']], ['Loaded fries', 650, ['spicy']], ['Cheese fries', 550, ['vegetarian']], ['Masala fries', 350, ['vegetarian', 'spicy']], ['Fries and nuggets combo', 750, []]],
    sides: [['Garlic mayo dip', 80, ['vegetarian']], ['Cheese dip', 120, ['vegetarian']], ['Coleslaw', 150, ['vegetarian']]],
    drinks: D.fastDrinks,
  },
  street_food: {
    mains: [['Chana chaat', 250, ['vegetarian', 'spicy']], ['Samosa (2 pcs)', 120, ['vegetarian', 'spicy']], ['Dahi bhalla', 250, ['vegetarian']], ['Pani puri (8 pcs)', 200, ['vegetarian', 'spicy']], ['Fruit chaat', 250, ['vegetarian']], ['Papri chaat', 250, ['vegetarian', 'spicy']]],
    sides: [['Imli chutney', 50, ['vegetarian']], ['Pakora (250 g)', 250, ['vegetarian', 'spicy']]],
    drinks: D.drinks,
  },
  dessert: {
    mains: [['Gulab jamun (4 pcs)', 250, ['vegetarian']], ['Kheer', 200, ['vegetarian']], ['Chocolate brownie', 350, ['vegetarian']], ['Ice cream (2 scoops)', 400, ['vegetarian']], ['Rasmalai (2 pcs)', 300, ['vegetarian']], ['Waffle with Nutella', 650, ['vegetarian']], ['Cheesecake slice', 600, ['vegetarian']]],
    sides: [['Extra topping', 100, ['vegetarian']]],
    drinks: [['Cold coffee', 450, ['vegetarian']], ['Milkshake', 450, ['vegetarian']]],
  },
  coffee_shop: {
    mains: [['Club sandwich', 750, []], ['Chicken panini', 850, []], ['Croissant', 450, ['vegetarian']], ['Chocolate muffin', 400, ['vegetarian']], ['Pasta alfredo', 1100, []], ['Cheesecake slice', 700, ['vegetarian']]],
    sides: [['Cookie', 250, ['vegetarian']]],
    drinks: [['Cappuccino', 550, ['vegetarian']], ['Latte', 600, ['vegetarian']], ['Americano', 450, ['vegetarian']], ['Iced latte', 650, ['vegetarian']]],
  },
  cafe: {
    mains: [['Club sandwich', 500, []], ['Chicken burger', 450, []], ['Egg paratha roll', 250, []], ['Chicken roll', 300, ['spicy']], ['Vegetable samosa (2 pcs)', 120, ['vegetarian']], ['Fries', 250, ['vegetarian']]],
    sides: [['Chips packet', 80, ['vegetarian']], ['Biscuits', 80, ['vegetarian']]],
    drinks: [['Doodh patti chai', 120, ['vegetarian']], ['Cold coffee', 350, ['vegetarian']], ['Soft drink (345 ml)', 120, ['vegetarian']]],
  },
  tea: {
    mains: [['Aloo paratha', 200, ['vegetarian']], ['Egg paratha', 220, []], ['Omelette with paratha', 300, []], ['Bun kabab', 180, ['spicy']], ['Cake rusk (plate)', 120, ['vegetarian']]],
    sides: [['Biscuits', 80, ['vegetarian']], ['Samosa', 60, ['vegetarian', 'spicy']]],
    drinks: [['Doodh patti chai', 100, ['vegetarian']], ['Kashmiri chai', 180, ['vegetarian']], ['Green tea (kahwa)', 100, ['vegetarian']]],
  },
  juice: {
    mains: [['Mango shake', 300, ['vegetarian']], ['Banana shake', 250, ['vegetarian']], ['Fresh orange juice', 300, ['vegetarian']], ['Sugarcane juice', 150, ['vegetarian']], ['Fruit chaat', 250, ['vegetarian']]],
    sides: [],
    drinks: [['Mineral water (500 ml)', 80, ['vegetarian']]],
  },
  sandwich: {
    mains: [['Chicken tikka sub (6")', 800, ['spicy']], ['Club sandwich', 600, []], ['Grilled chicken sandwich', 650, []], ['Veggie delight sub (6")', 650, ['vegetarian']], ['Chicken fajita wrap', 700, ['spicy']]],
    sides: [['Cookie', 200, ['vegetarian']], ['Regular fries', 250, ['vegetarian']]],
    drinks: D.fastDrinks,
  },
  italian: {
    mains: [['Fettuccine alfredo', 1300, []], ['Penne arrabbiata', 1100, ['vegetarian', 'spicy']], ['Chicken lasagna', 1400, []], ['Spaghetti bolognese', 1300, []], ['Mac and cheese', 950, ['vegetarian']]],
    sides: [['Garlic bread', 350, ['vegetarian']], ['Caesar salad', 650, []]],
    drinks: D.fastDrinks,
  },
  breakfast: {
    mains: [['Halwa puri (2 puri)', 300, ['vegetarian']], ['Aloo paratha', 200, ['vegetarian']], ['Chana with naan', 250, ['vegetarian', 'spicy']], ['Omelette with paratha', 300, []], ['Lahori cholay', 280, ['vegetarian', 'spicy']]],
    sides: [['Lassi', 200, ['vegetarian']], ['Achaar', 30, ['vegetarian', 'spicy']]],
    drinks: [['Doodh patti chai', 100, ['vegetarian']], ['Lassi', 220, ['vegetarian']]],
  },
  paratha: {
    mains: [['Chicken roll paratha', 350, ['spicy']], ['Zinger roll paratha', 450, []], ['Aloo paratha', 200, ['vegetarian']], ['Nutella paratha', 400, ['vegetarian']], ['Egg paratha', 220, []]],
    sides: [['Garlic mayo dip', 80, ['vegetarian']], ['Regular fries', 250, ['vegetarian']]],
    drinks: D.drinks,
  },
  tandoor: {
    mains: [['Roghni naan', 80, ['vegetarian']], ['Kalwanji naan', 70, ['vegetarian']], ['Aloo naan', 150, ['vegetarian']], ['Qeema naan', 300, []], ['Plain roti (5 pcs)', 125, ['vegetarian']], ['Garlic naan', 120, ['vegetarian']]],
    sides: [['Daal (plate)', 250, ['vegetarian']], ['Chana (plate)', 250, ['vegetarian', 'spicy']]],
    drinks: D.drinks,
  },
  soup: {
    mains: [['Chicken corn soup', 300, []], ['Hot and sour soup', 350, ['spicy']], ['Yakhni', 200, []], ['Thai soup', 450, ['spicy']]],
    sides: [['Chicken samosa (2 pcs)', 160, []]],
    drinks: D.fastDrinks,
  },
  // used when OSM has no cuisine and the name gives no clue: mixed desi + fast food
  generic: {
    mains: [['Chicken karahi (half)', 1300, ['spicy']], ['Chicken biryani', 450, ['spicy']], ['Daal chawal', 350, ['vegetarian']], ['Chicken tikka (leg)', 450, ['spicy']], ['Zinger burger', 500, []], ['Chicken chowmein', 650, []], ['Mix sabzi', 400, ['vegetarian']]],
    sides: D.desiSides,
    drinks: D.drinks,
  },
}

// Map from restaurant cuisine tag -> template key. More specific first.
export const CUISINE_TO_TEMPLATE = {
  biryani: 'biryani', pulao: 'pulao', bbq: 'bbq', kebab: 'bbq', grill: 'bbq', steak: 'bbq',
  afghan: 'afghan', burger: 'burger', sliders: 'burger', american: 'burger', hotdog: 'fast_food',
  chicken: 'chicken', wings: 'chicken', pizza: 'pizza', chinese: 'chinese', shawarma: 'shawarma',
  arab: 'arab', seafood: 'seafood', fish: 'seafood', fish_and_chips: 'seafood', fries: 'fries',
  fast_food: 'fast_food', street_food: 'street_food', dessert: 'dessert', ice_cream: 'dessert',
  coffee_shop: 'coffee_shop', cafe: 'cafe', tea: 'tea', juice: 'juice', smoothies: 'juice', shakes: 'juice',
  sandwich: 'sandwich', italian: 'italian', pasta: 'italian', breakfast: 'breakfast', paratha: 'paratha',
  tandoor: 'tandoor', soup: 'soup', pakistani: 'pakistani', regional: 'pakistani',
}

// What usually goes with what (for proactive "add fries?" suggestions, Module 6)
export const PAIRINGS = {
  burger: ['fries', 'drink'], chicken: ['fries', 'drink'], pizza: ['garlic bread', 'drink'],
  biryani: ['raita', 'drink'], bbq: ['naan', 'raita'], pakistani: ['naan', 'raita'],
  shawarma: ['fries', 'drink'], chinese: ['soup', 'drink'],
}
