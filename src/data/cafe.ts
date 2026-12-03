// Single source of truth for business details (from the Google Maps listing + client footage).
export const cafe = {
  name: 'CCT Family Restro & Cafe',
  short: 'CCT',
  mapsName: 'CCT CHOMU',
  tagline: 'A garden cafe that stays lit all night',
  address: 'Near KNB Place, Harota, Chomu, Rajasthan 303702',
  plusCode: '5PR8+Q5 Chomu, Rajasthan',
  phoneDisplay: '+91 70737 07291',
  phoneHref: 'tel:+917073707291',
  whatsapp: 'https://wa.me/917073707291',
  mapsUrl: 'https://maps.app.goo.gl/8F1ShJ7GF7Q1EcmV6',
  mapsEmbed: 'https://www.google.com/maps?q=27.1919498,75.7154425&z=16&output=embed',
  lat: 27.1919498,
  lng: 75.7154425,
  hours: 'Open 24 hours, every day',
  rating: 4.3,
  reviews: 246,
  accessibility: ['Wheelchair-accessible seating', 'Wheelchair-accessible toilet'],
  services: ['Dine-in', 'Order online', 'Pickup', 'Delivery'],
};

export interface Chapter {
  id: string;
  kicker: string;
  title: string;
  body: string;
  /** which side of the screen the card sits on (keeps the view clear) */
  side: 'left' | 'right' | 'center';
  facts?: string[];
}

// One chapter per camera keyframe (null = camera-only transition)
export const chapters: (Chapter | null)[] = [
  {
    id: 'hero', kicker: 'Chomu · Rajasthan', title: 'CCT Family Restro & Cafe',
    body: 'A garden cafe that stays lit all night. Scroll to walk in through the gate, the lawn and up to the rooftop.',
    side: 'left',
  },
  {
    id: 'arrival', kicker: '01 · Arrival', title: 'You can see it from the road',
    body: 'A vintage library on the left, the glass-front counter on the right and a lit garden walk in between. The front of CCT never closes.',
    side: 'left', facts: ['Open 24 hours', 'Family friendly'],
  },
  {
    id: 'kitchen', kicker: '02 · Front counter', title: 'Order, pay, and watch it made',
    body: 'The glass-front counter takes orders and billing day and night, while the cook behind it plates momos, honey-chilli potato, pizza and thick shakes.',
    side: 'left', facts: ['Momos', 'Chinese', 'Pizza', 'Shakes'],
  },
  {
    id: 'library', kicker: '03 · The library', title: 'A reading room, upstairs and down',
    body: 'Glass-door bookcases on the ground floor. Upstairs, a terracotta-tiled terrace with wooden tables, benches and oil lamps under an old clay-tile roof. Bring a book, stay for chai.',
    side: 'right', facts: ['Glass-door library', 'Reading terrace', 'Quiet corner'],
  },
  {
    id: 'lib-in', kicker: '04 · Step inside', title: 'Through the glass doors',
    body: 'The doors stand open all day and all night. Inside it is quieter, warmer, and smells of old paper.',
    side: 'right',
  },
  {
    id: 'lib-shelves', kicker: '05 · The shelves', title: 'Floor-to-ceiling stories',
    body: 'Glass-front bookcases on three walls: Hindi and English novels, poetry, travel and old Rajasthan histories. Borrow one to the table with your chai.',
    side: 'left', facts: ['Free to read', 'Take a book upstairs'],
  },
  null,
  {
    id: 'lib-stairs', kicker: '06 · Up the side stairs', title: 'Timber steps to the terrace',
    body: 'An outside stair climbs past the clay-tile eaves to the reading terrace above.',
    side: 'left',
  },
  null,
  {
    id: 'lib-terrace', kicker: '07 · Reading terrace', title: 'Pull up a bench',
    body: 'Long wooden tables, painted benches and an oil lamp on every table, under a terracotta floor and an old timber roof.',
    side: 'left', facts: ['Seats 16', 'Shaded all day'],
  },
  {
    id: 'lib-stay', kicker: '08 · Stay a while', title: 'Chai, a book and no hurry',
    body: 'Sit as long as you like. From the bench you can watch the whole plaza, the kitchen and the lights coming on in the garden.',
    side: 'left',
  },
  {
    id: 'bridge', kicker: '09 · The bridge', title: 'A white bridge over the walk',
    body: 'From the reading terrace a curved, white-painted bridge crosses above the garden walk, lanterns on its rail, to a second rooftop.',
    side: 'left',
  },
  null,
  {
    id: 'counter-roof', kicker: '10 · Rooftop lounge', title: 'Above the front counter',
    body: 'A second terrace on top of the glass counter: long tables, painted benches, oil lamps and the same old clay-tile roof as the library.',
    side: 'left', facts: ['Quiet seats', 'View of the plaza'],
  },
  {
    id: 'counter-stairs', kicker: '11 · Down to the garden', title: 'Timber steps back down',
    body: 'A railed wooden stair leads from the lounge straight down to the garden walk.',
    side: 'right',
  },
  null,
  {
    id: 'garden', kicker: '12 · Garden walk', title: 'A path of fairy-lit pines',
    body: 'A cobbled walkway with clipped hedges, low bollard lights and pine trees wrapped in green lights. Most guests slow down here.',
    side: 'right',
  },
  {
    id: 'cct-kitchen', kicker: '13 · The kitchen', title: 'Where every plate starts',
    body: 'Right beside the dining hall: chefs at the stoves, plates lined up on the steel pass, and waiters heading out with trays to the hall, the gazebos and the library.',
    side: 'right', facts: ['Made to order', 'Hot to the table'],
  },
  {
    id: 'gazebos', kicker: '14 · Gazebos', title: 'Your own corner of the garden',
    body: 'Covered gazebos with deep navy sofas, set back from the path for dates, friends and long conversations.',
    side: 'left', facts: ['Private seating', 'Garden view'],
  },
  {
    id: 'hall', kicker: '15 · Dining hall', title: 'An English-style dining hall',
    body: 'Round tables either side of a clear aisle, an aquarium glowing at the far wall and a pastry counter. The kitchen is right next door, so plates arrive hot.',
    side: 'right', facts: ['Family seating', 'Covered hall'],
  },
  {
    id: 'gate', kicker: '16 · The gateway', title: 'Step through the CCT gate',
    body: 'The signature slatted gate with the CCT letters lit above it. Behind it, the garden opens into a lawn.',
    side: 'left',
  },
  {
    id: 'lawn', kicker: '17 · The lawn', title: 'An open lawn under the stars',
    body: 'Stepping-stone paths cross a wide lawn with room to play, celebrate or just look up. Kids love it here.',
    side: 'right', facts: ['Birthdays', 'Get-togethers', 'Kids friendly'],
  },
  {
    id: 'heritage', kicker: '18 · Heritage', title: 'A touch of village Rajasthan',
    body: 'Restored bullock carts and spiral umbrella planters: rustic pieces that turn every photo into a CCT photo.',
    side: 'right',
  },
  {
    id: 'pavilion', kicker: '19 · The pavilion', title: 'Two floors, one view',
    body: 'A ground-floor dining room behind a rainbow picket fence, with a white staircase straight up to the roof.',
    side: 'left',
  },
  {
    id: 'stairs', kicker: '20 · Going up', title: 'Take the white stairs',
    body: 'Fourteen steps and the noise of the road falls away.',
    side: 'right',
  },
  {
    id: 'deck', kicker: '21 · Rooftop', title: 'The tent deck',
    body: 'Turf underfoot, a scalloped tent overhead and wooden lounge sofas. After dark, this is the best seat at CCT.',
    side: 'left', facts: ['Open-air lounge', 'Evening favourite'],
  },
  null,
  {
    id: 'finale', kicker: 'Welcome to CCT', title: 'One cafe, ready for your city',
    body: 'A gateway, a garden walk, a lawn and a rooftop deck, built as a format that can open again in a new city.',
    side: 'center',
  },
];

export const menu = [
  { cat: 'Momos', note: 'Steamed, fried or kurkure. Our most-ordered plate.', items: ['Veg steamed momos', 'Fried momos', 'Kurkure momos', 'Paneer momos'] },
  { cat: 'Chinese', note: 'Wok-tossed and fiery, the way Chomu likes it.', items: ['Chilli potato', 'Honey chilli potato', 'Veg Manchurian', 'Hakka noodles'] },
  { cat: 'Pizza & fast food', note: 'For the table that can’t decide.', items: ['Cheese pizza', 'Farmhouse pizza', 'Burgers', 'French fries'] },
  { cat: 'Shakes & coolers', note: 'Thick, cold and made to order.', items: ['Cold coffee', 'Chocolate shake', 'Mojitos', 'Fresh juices'] },
  { cat: 'Hot cups', note: 'Chai at 3 a.m. is a CCT tradition.', items: ['Masala chai', 'Hot coffee', 'Hot chocolate'] },
  { cat: 'Family meals', note: 'Bigger plates for bigger tables.', items: ['Paneer specials', 'Dal & rotis', 'Combos for groups'] },
];

export const spaces = [
  { n: '01', name: 'The gateway', line: 'A slatted timber gate under the lit CCT letters. Everyone stops here for a photo.', img: '/media/entrance.webp', alt: 'The CCT gate lit at night with flowering bushes on both sides' },
  { n: '02', name: 'Garden walk', line: 'A cobbled path between clipped hedges and pines strung with green lights.', img: '/media/garden-walk.webp', alt: 'Cobbled garden walk lined with fairy-lit pine trees' },
  { n: '03', name: 'Sofa gazebos', line: 'Covered corners with deep navy sofas, set back from the path.', img: '/media/v-gazebo-sofa.webp', alt: 'Garden gazebo with navy sofas and a white table' },
  { n: '04', name: 'Chalk-art hall', line: 'Hand-lettered walls, hanging lamps and long wooden tables for families.', img: '/media/v-chalk-dining.webp', alt: 'Dining hall with chalk-art walls and wooden tables' },
  { n: '05', name: 'The lawn', line: 'Stepping stones, bullock carts and room for the kids to run.', img: '/media/lawn-pavilion.webp', alt: 'Lawn with stepping stones leading to the white staircase of the pavilion' },
  { n: '06', name: 'Rooftop deck', line: 'Turf underfoot and a scalloped tent overhead. The best seat after dark.', img: '/media/v-tent-deck.webp', alt: 'Rooftop deck with turf, tables and a scalloped tent' },
];

export const reviews = [
  { text: 'Good behaviour from management and staff, good food, nice place.', tag: 'Service' },
  { text: 'Good staff communication, good environment, a proper family restaurant.', tag: 'Family friendly' },
  { text: 'Delicious food full of flavour, clearly made with fresh ingredients.', tag: 'Flavourful food' },
];

export const gallery = [
  { src: '/media/entrance.webp', alt: 'The CCT gate lit up at night with red-flowering bushes on both sides', label: 'The gateway' },
  { src: '/media/garden-walk.webp', alt: 'Cobbled garden walk lined with pine trees in green fairy lights', label: 'Garden walk' },
  { src: '/media/v-chalk-dining.webp', alt: 'Dining hall with chalk-art walls and wooden tables', label: 'Chalk-art hall' },
  { src: '/media/v-gazebo-sofa.webp', alt: 'Garden gazebo with navy sofas', label: 'Sofa gazebos' },
  { src: '/media/lawn-pavilion.webp', alt: 'Lawn with stepping stones leading to the two-storey pavilion with a white staircase', label: 'Lawn & pavilion' },
  { src: '/media/bullock-cart.webp', alt: 'Restored bullock cart on the lawn beside the pavilion', label: 'Heritage carts' },
  { src: '/media/umbrella-planter.webp', alt: 'Spiral umbrella-shaped iron planter with pots', label: 'Umbrella planters' },
  { src: '/media/v-tent-deck.webp', alt: 'Rooftop deck with turf, tables and a scalloped tent', label: 'Rooftop deck' },
  { src: '/media/v-rooftop-lounge.webp', alt: 'Lounge sofas on the violet-lit kiosk deck', label: 'Kiosk lounge' },
  { src: '/media/wash-garden.webp', alt: 'Garden corner with planters and the brick wall lit by a warm LED strip', label: 'Garden corners' },
];
