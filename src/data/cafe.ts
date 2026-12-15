import type { PhotoName } from './photos';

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
  instagram: 'https://www.instagram.com/cct_chomu/',
  instagramHandle: '@cct_chomu',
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
    id: 'neta', kicker: '01 · Neta', title: 'Colours of Rajasthan, at the gate',
    body: 'Leheriya, bandhani and block prints hang from the arches of our garment house. You are greeted with folded hands before you have even reached the cafe.',
    side: 'left', facts: ['Garments', 'At the entrance'],
  },
  {
    id: 'neta-in', kicker: '02 · Inside Neta', title: 'Sit, and let the cloth open up',
    body: 'Shelves folded to the ceiling, kurtas along the rails and a white gaddi to spread them out on, the way a cloth shop in Rajasthan has always worked.',
    side: 'right',
  },
  null,
  {
    id: 'arrival', kicker: '03 · Arrival', title: 'You can see it from the road',
    body: 'A vintage library on the left, the glass-front counter on the right and a lit garden walk in between. The front of CCT never closes.',
    side: 'left', facts: ['Open 24 hours', 'Family friendly'],
  },
  {
    id: 'kitchen', kicker: '04 · Front counter', title: 'Order, pay, and watch it made',
    body: 'The glass-front counter takes orders and billing day and night, while the cook behind it plates momos, honey-chilli potato, pizza and thick shakes.',
    side: 'left', facts: ['Momos', 'Chinese', 'Pizza', 'Shakes'],
  },
  {
    id: 'library', kicker: '05 · वैभवी', title: 'Vaibhavi by Publixa, our library',
    body: 'A reading room with glass-door bookcases downstairs and a terracotta terrace above, all wooden tables, benches and oil lamps under a clay-tile roof. Bring a book, stay for chai.',
    side: 'right', facts: ['Glass-door library', 'Reading terrace', 'Quiet corner'],
  },
  {
    id: 'lib-in', kicker: '06 · Step inside', title: 'Through the glass doors',
    body: 'The doors stand open all day and all night. Inside it is quieter, warmer, and smells of old paper.',
    side: 'right',
  },
  {
    id: 'lib-shelves', kicker: '07 · The shelves', title: 'Floor-to-ceiling stories',
    body: 'Glass-front bookcases on three walls: Hindi and English novels, poetry, travel and old Rajasthan histories. Borrow one to the table with your chai.',
    side: 'left', facts: ['Free to read', 'Take a book upstairs'],
  },
  null,
  {
    id: 'lib-stairs', kicker: '08 · Up the side stairs', title: 'Timber steps to the terrace',
    body: 'An outside stair climbs past the clay-tile eaves to the reading terrace above.',
    side: 'left',
  },
  null,
  {
    id: 'lib-terrace', kicker: '09 · Reading terrace', title: 'Pull up a bench',
    body: 'Long wooden tables, painted benches and an oil lamp on every table, under a terracotta floor and an old timber roof.',
    side: 'left', facts: ['Seats 16', 'Shaded all day'],
  },
  {
    id: 'lib-stay', kicker: '10 · Stay a while', title: 'Chai, a book and no hurry',
    body: 'Sit as long as you like. From the bench you can watch the whole plaza, the kitchen and the lights coming on in the garden.',
    side: 'left',
  },
  {
    id: 'bridge', kicker: '11 · The bridge', title: 'A white bridge over the walk',
    body: 'From the reading terrace a curved, white-painted bridge crosses above the garden walk, lanterns on its rail, to a second rooftop.',
    side: 'left',
  },
  null,
  {
    id: 'counter-roof', kicker: '12 · Rooftop lounge', title: 'Above the front counter',
    body: 'A second terrace on top of the glass counter: long tables, painted benches, oil lamps and the same old clay-tile roof as the library.',
    side: 'left', facts: ['Quiet seats', 'View of the plaza'],
  },
  {
    id: 'counter-stairs', kicker: '13 · Down to the garden', title: 'Timber steps back down',
    body: 'A railed wooden stair leads from the lounge straight down to the garden walk.',
    side: 'right',
  },
  null,
  {
    id: 'garden', kicker: '14 · Garden walk', title: 'Under the painted umbrellas',
    body: 'A cobbled walk between clipped hedges and marigolds, with Rajasthani umbrellas strung overhead and lamps at your feet. Most guests slow down here.',
    side: 'right',
  },
  {
    id: 'cct-kitchen', kicker: '15 · The kitchen', title: 'Where every plate starts',
    body: 'Right beside the dining hall: chefs at the stoves, plates lined up on the steel pass, and waiters heading out with trays to the hall, the gazebos and the library.',
    side: 'right', facts: ['Made to order', 'Hot to the table'],
  },
  {
    id: 'gazebos', kicker: '16 · Gazebos', title: 'Your own corner of the garden',
    body: 'Covered gazebos with deep navy sofas, set back from the path for dates, friends and long conversations.',
    side: 'left', facts: ['Private seating', 'Garden view'],
  },
  {
    id: 'hall', kicker: '17 · Dining hall', title: 'Dining behind painted arches',
    body: 'Three cusped arches open onto the garden. Inside, tables either side of a clear aisle, a chalk-art wall and an aquarium glowing at the far end. The kitchen is next door, so plates arrive hot.',
    side: 'right', facts: ['Family seating', 'Covered hall'],
  },
  {
    id: 'gate', kicker: '18 · The gateway', title: 'Step through the CCT gate',
    body: 'The signature timber gate with the CCT name lit above it and marigolds down its sides. Behind it, the garden opens into a lawn.',
    side: 'left',
  },
  {
    id: 'lawn', kicker: '19 · The lawn', title: 'An open lawn under the stars',
    body: 'Stepping-stone paths cross a wide lawn with room to play, celebrate or just look up. Kids love it here.',
    side: 'right', facts: ['Birthdays', 'Get-togethers', 'Kids friendly'],
  },
  {
    id: 'heritage', kicker: '20 · Heritage', title: 'A touch of village Rajasthan',
    body: 'Restored bullock carts and spiral umbrella planters: rustic pieces that turn every photo into a CCT photo.',
    side: 'right',
  },
  {
    id: 'pavilion', kicker: '21 · The pavilion', title: 'Two floors, one view',
    body: 'A ground-floor dining room behind a row of painted arches, with a white staircase straight up to the roof.',
    side: 'left',
  },
  {
    id: 'stairs', kicker: '22 · Going up', title: 'Take the white stairs',
    body: 'Fourteen steps and the noise of the road falls away.',
    side: 'right',
  },
  {
    id: 'deck', kicker: '23 · Rooftop', title: 'The tent deck',
    body: 'A striped shamiana overhead, dhurries on the turf and low gaddis with bolsters round a brass tray. After dark, this is the best seat at CCT.',
    side: 'left', facts: ['Open-air lounge', 'Evening favourite'],
  },
  null,
  {
    id: 'finale', kicker: 'Welcome to CCT', title: 'One cafe, ready for your city',
    body: 'A gateway, a garden walk, a lawn and a rooftop deck, built as a format that can open again in a new city.',
    side: 'center',
  },
];

/** One spread of the menu book: the photo on the left page, the dishes on the right. `price` is optional: add it and it prints. */
export interface MenuPage { cat: string; note: string; photo: PhotoName; alt: string; caption: string; items: { name: string; price?: string }[] }
const dishes = (...names: string[]) => names.map((name) => ({ name }));
export const menu: MenuPage[] = [
  { cat: 'Momos & Chinese', note: 'Wok-tossed and fiery, the way Chomu likes it.', photo: 'noodles', alt: 'Plates of hakka noodles and chilli potato carried out to the garden', caption: 'Noodles, on their way out', items: dishes('Veg steamed momos', 'Fried momos', 'Kurkure momos', 'Hakka noodles', 'Honey chilli potato', 'Veg Manchurian') },
  { cat: 'Pizza & pasta', note: 'For the table that can’t decide.', photo: 'pasta', alt: 'A bowl of creamy pasta with vegetables', caption: 'Pasta, in the garden', items: dishes('Cheese pizza', 'Farmhouse pizza', 'Pasta', 'Maggi') },
  { cat: 'Sandwiches & burgers', note: 'Quick bites, carried out hot.', photo: 'sandwiches', alt: 'A tray of grilled sandwiches held up on the garden path', caption: 'Grilled, and stacked', items: dishes('Grilled sandwiches', 'Burgers', 'French fries') },
  { cat: 'Family meals', note: 'Bigger plates for bigger tables.', photo: 'paneer-tikka', alt: 'Paneer tikka served with green chutney and salad', caption: 'Paneer tikka', items: dishes('Paneer tikka', 'Paneer specials', 'Dal & rotis', 'Combos for groups') },
  { cat: 'Shakes & coolers', note: 'Thick, cold and made to order.', photo: 'shakes', alt: 'Two CCT cups of cold coffee on a tray', caption: 'Cold coffee, in our own cup', items: dishes('Cold coffee', 'Chocolate shake', 'Mojitos', 'Fresh juices') },
  { cat: 'Hot cups', note: 'Chai at 3 a.m. is a CCT tradition.', photo: 'chai-pakoda', alt: 'Two cups of chai with crisp pakoda and green chutney', caption: 'Chai and pakoda', items: dishes('Masala chai', 'Hot coffee', 'Hot chocolate', 'Pakoda & chutney') },
];

/** the same gate, dressed for different days */
export const occasions: { photo: PhotoName; alt: string; title: string; line: string }[] = [
  { photo: 'gate-day', alt: 'The CCT gate and tented deck on an ordinary day', title: 'An ordinary afternoon', line: 'Bikes outside, chai inside.' },
  { photo: 'gate-balloons', alt: 'The gate framed by an arch of blue and pink balloons', title: 'A birthday', line: 'Balloons from the gate to the lawn.' },
  { photo: 'gate-drapes', alt: 'The gate dressed in red velvet drapes and flowers', title: 'A family function', line: 'Velvet, flowers and a proper entrance.' },
  { photo: 'gate-tiranga', alt: 'The gate decorated in the colours of the Indian flag', title: 'A national holiday', line: 'The tricolour, all the way down the path.' },
];

export const spaces: { n: string; name: string; line: string; photo: PhotoName; alt: string }[] = [
  { n: '01', name: 'The gateway', line: 'The lit CCT name over the gate. You can see it from the road, and everyone stops here for a photo.', photo: 'gate-bikes-night', alt: 'The CCT gate at night, its name lit in warm letters, with motorbikes parked outside' },
  { n: '02', name: 'Garden walk', line: 'A cobbled path between clipped hedges, young trees and low lamps.', photo: 'garden-path', alt: 'The cobbled garden path by day between hedges and trees' },
  { n: '03', name: 'Garden tables', line: 'White chairs, warm lights along the wall and enough green around you to forget the road.', photo: 'garden-table-night', alt: 'A garden table with white chairs under warm string lights' },
  { n: '04', name: 'The mural corner', line: 'A wall painted from edge to edge, with bright yellow chairs in front of it.', photo: 'mural-face', alt: 'Yellow chairs and a table in front of a large painted mural' },
  { n: '05', name: 'The lawn', line: 'Stepping stones across the grass, and room for a birthday or a whole family.', photo: 'lawn-night', alt: 'Stepping stones across the lit lawn at night' },
  { n: '06', name: 'Rooftop deck', line: 'A scalloped tent on top of the stairs. The best seat after dark.', photo: 'deck-day', alt: 'The tented rooftop deck and its staircase by day' },
];

export const reviews = [
  { text: 'Good behaviour from management and staff, good food, nice place.', tag: 'Service' },
  { text: 'Good staff communication, good environment, a proper family restaurant.', tag: 'Family friendly' },
  { text: 'Delicious food full of flavour, clearly made with fresh ingredients.', tag: 'Flavourful food' },
];

export const gallery: { photo: PhotoName; shape?: 'wide' | 'tall'; alt: string; label: string }[] = [
  { photo: 'gate-drapes', shape: 'tall', alt: 'The CCT gate dressed in red velvet drapes and flowers for a celebration', label: 'Dressed for a celebration' },
  { photo: 'garden-table-night', shape: 'wide', alt: 'A garden table with white chairs under warm string lights', label: 'A table in the garden' },
  { photo: 'mural-face', alt: 'Yellow chairs in front of a large painted mural', label: 'The mural corner' },
  { photo: 'counter-rain', shape: 'tall', alt: 'The front counter and its lit name board after rain', label: 'The counter, after rain' },
  { photo: 'deck-day', shape: 'wide', alt: 'The tented rooftop deck by day', label: 'The rooftop deck' },
  { photo: 'shiva-wall', alt: 'A blue Shiva painted on the garden wall above green shrubs', label: 'The Shiva wall' },
  { photo: 'garden-corner-night', shape: 'tall', alt: 'A lit corner of the garden at night', label: 'Garden, after dark' },
  { photo: 'gate-balloons', alt: 'The gate seen through an arch of blue and pink balloons', label: 'Birthday at the gate' },
  { photo: 'counter-night', shape: 'wide', alt: 'The front counter at night with its name lit', label: 'Open at night' },
  { photo: 'gate-tiranga', shape: 'tall', alt: 'The gate decorated in the colours of the Indian flag', label: 'In the tricolour' },
  { photo: 'counter-above', shape: 'wide', alt: 'The plaza and counter seen from above', label: 'The plaza from above' },
  { photo: 'noodles-night', alt: 'A plate of noodles held up against the garden lights', label: 'Noodles, after dark' },
];
