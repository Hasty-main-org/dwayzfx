export type LifestyleZoneId =
  | 'personal'
  | 'fashion'
  | 'automobiles'
  | 'travel'
  | 'lifestyle'
  | 'achievements';

export interface LifestyleMediaItem {
  id: string;
  zoneId: LifestyleZoneId;
  title: string;
  caption: string;
  src?: string;
  alt: string;
  isPlaceholder: boolean;
  aspect?: 'portrait' | 'square' | 'landscape';
}

export interface LifestyleZoneConfig {
  id: LifestyleZoneId;
  code: string;
  name: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  worldAnchor: [number, number, number];
  placeholderHint: string;
}

export const PORTAL_CAMERA = {
  position: [0, 2.4, 11.5] as [number, number, number],
  target: [0, 1.35, 0] as [number, number, number],
};

export const LIFESTYLE_ZONES: LifestyleZoneConfig[] = [
  {
    id: 'personal',
    code: '01',
    name: 'Personal World',
    subtitle: 'Portraits and unscripted personal frames.',
    accentHex: '#F4BE2C',
    secondaryHex: '#22D3EE',
    cameraPos: [-6.8, 2.5, 4.2],
    cameraTarget: [-8.5, 1.5, -2.5],
    worldAnchor: [-8.5, 0.2, -3.5],
    placeholderHint: 'Add portraits in public/assets/lifestyle/personal/',
  },
  {
    id: 'fashion',
    code: '02',
    name: 'Fashion',
    subtitle: 'Timepieces, tailoring, and clean detail.',
    accentHex: '#E2E8F0',
    secondaryHex: '#F4BE2C',
    cameraPos: [6.8, 2.5, 4.2],
    cameraTarget: [8.5, 1.5, -2.5],
    worldAnchor: [8.5, 0.2, -3.5],
    placeholderHint: 'Add outfit and watch photos in public/assets/lifestyle/fashion/',
  },
  {
    id: 'automobiles',
    code: '03',
    name: 'Automobiles',
    subtitle: 'Machines, keys, and road presence.',
    accentHex: '#D97706',
    secondaryHex: '#CBD5E1',
    cameraPos: [-9.2, 2.7, -8.5],
    cameraTarget: [-10.5, 1.6, -15.5],
    worldAnchor: [-10.5, 0.3, -16.5],
    placeholderHint: 'Add vehicle photos in public/assets/lifestyle/automobiles/',
  },
  {
    id: 'travel',
    code: '04',
    name: 'Travel',
    subtitle: 'Destinations and horizon galleries.',
    accentHex: '#22D3EE',
    secondaryHex: '#F4BE2C',
    cameraPos: [9.2, 2.7, -8.5],
    cameraTarget: [10.5, 1.6, -15.5],
    worldAnchor: [10.5, 0.3, -16.5],
    placeholderHint: 'Upload travel destination photos to replace placeholder frames.',
  },
  {
    id: 'lifestyle',
    code: '05',
    name: 'Lifestyle',
    subtitle: 'Everyday moments and daily rhythm.',
    accentHex: '#F4BE2C',
    secondaryHex: '#E2E8F0',
    cameraPos: [-4.5, 2.9, -20.5],
    cameraTarget: [-5.5, 1.8, -27.5],
    worldAnchor: [-5.5, 0.4, -28.5],
    placeholderHint: 'Add everyday environment shots in public/assets/lifestyle/moments/',
  },
  {
    id: 'achievements',
    code: '06',
    name: 'Achievements',
    subtitle: 'Documented milestones and session logs.',
    accentHex: '#38BDF8',
    secondaryHex: '#F4BE2C',
    cameraPos: [4.5, 2.9, -20.5],
    cameraTarget: [5.5, 1.8, -27.5],
    worldAnchor: [5.5, 0.4, -28.5],
    placeholderHint: 'Upload verified milestone records in public/assets/lifestyle/achievements/',
  },
];

export const LIFESTYLE_MEDIA: LifestyleMediaItem[] = [
  // 01 · Personal World (3 real photos)
  {
    id: 'personal-formal-suit',
    zoneId: 'personal',
    title: 'Formal Suit Portrait',
    caption: 'Brown tailored suit and patterned tie at an event.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__2__0078b2db.jpeg',
    alt: 'Side-profile portrait of DWAYZ wearing a tailored brown suit, white shirt, and patterned tie',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'personal-vehicle-candid',
    zoneId: 'personal',
    title: 'In Transit',
    caption: 'Candid vehicle frame in black textured tee.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM_17a7c16b.jpeg',
    alt: 'Portrait inside a vehicle holding Uganda Shillings banknotes in a black embossed t-shirt',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'personal-mirror-frame',
    zoneId: 'personal',
    title: 'Mirror Check',
    caption: 'Mirror frame holding fanned 50,000 UGX notes.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__8__7a8b9f8f.jpeg',
    alt: 'Mirror selfie holding a fanned stack of 50,000 Uganda Shillings notes',
    isPlaceholder: false,
    aspect: 'portrait',
  },

  // 02 · Fashion (2 real photos + 1 placeholder)
  {
    id: 'fashion-royal-oak-caseback',
    zoneId: 'fashion',
    title: 'Automatic Open Caseback',
    caption: 'Matte black Royal Oak mechanism beside MacBook.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__5__734d27dc.jpeg',
    alt: 'Close-up of a black Audemars Piguet Royal Oak open caseback watch next to an Apple laptop lid',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'fashion-bracelet-knit',
    zoneId: 'fashion',
    title: 'Matte Bracelet & Knit',
    caption: 'Black AP bracelet clasp paired with textured knit.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__4__d472562c.jpeg',
    alt: 'Wrist shot showing a black AP bracelet timepiece, patterned knit layer, and cash stack outdoors',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'fashion-placeholder-lookbook',
    zoneId: 'fashion',
    title: 'Wardrobe Slot 03',
    caption: 'Placeholder frame awaiting future outfit photography.',
    alt: 'Placeholder frame for upcoming fashion photograph',
    isPlaceholder: true,
    aspect: 'portrait',
  },

  // 03 · Automobiles (1 real photo + 2 placeholders)
  {
    id: 'auto-cruiser-keys',
    zoneId: 'automobiles',
    title: '4x4 Keys & Hood',
    caption: 'Keys in hand before a tan off-road bullbar front.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__9__d76615a6.jpeg',
    alt: 'Hand wearing a black metal watch holding vehicle keys in front of a tan 4x4 SUV hood and bullbar',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'auto-placeholder-exterior',
    zoneId: 'automobiles',
    title: 'Drive Frame 02',
    caption: 'Placeholder frame awaiting full vehicle exterior shot.',
    alt: 'Placeholder frame for upcoming automobile exterior photograph',
    isPlaceholder: true,
    aspect: 'landscape',
  },
  {
    id: 'auto-placeholder-cockpit',
    zoneId: 'automobiles',
    title: 'Cockpit Frame 03',
    caption: 'Placeholder frame awaiting interior cabin shot.',
    alt: 'Placeholder frame for upcoming vehicle interior photograph',
    isPlaceholder: true,
    aspect: 'landscape',
  },

  // 04 · Travel (3 clearly marked placeholders until destination photos are supplied)
  {
    id: 'travel-placeholder-01',
    zoneId: 'travel',
    title: 'Destination Slot 01',
    caption: 'Placeholder frame awaiting authentic travel photograph.',
    alt: 'Placeholder frame for upcoming travel destination photograph',
    isPlaceholder: true,
    aspect: 'landscape',
  },
  {
    id: 'travel-placeholder-02',
    zoneId: 'travel',
    title: 'Destination Slot 02',
    caption: 'Placeholder frame awaiting horizon or flight frame.',
    alt: 'Placeholder frame for upcoming travel horizon photograph',
    isPlaceholder: true,
    aspect: 'landscape',
  },
  {
    id: 'travel-placeholder-03',
    zoneId: 'travel',
    title: 'Destination Slot 03',
    caption: 'Placeholder frame awaiting city or resort photograph.',
    alt: 'Placeholder frame for upcoming city or travel photograph',
    isPlaceholder: true,
    aspect: 'landscape',
  },

  // 05 · Lifestyle (3 real photos)
  {
    id: 'lifestyle-dining-table',
    zoneId: 'lifestyle',
    title: 'Restaurant Lunch',
    caption: 'Spiced rice, mango juice, plaid cap, quiet break.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__7__e4fba78d.jpeg',
    alt: 'Dining at a restaurant with plates of spiced rice, mango juice, and casual plaid cap',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'lifestyle-cash-bundle',
    zoneId: 'lifestyle',
    title: 'Cash Bundle',
    caption: 'Folded UGX 50,000 and 20,000 notes indoors.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__6__da444bc8.jpeg',
    alt: 'Hand holding a folded bundle of Uganda Shillings banknotes indoors',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'lifestyle-leather-wallet',
    zoneId: 'lifestyle',
    title: 'Leather Bifold',
    caption: 'Brown leather wallet packed with notes.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__1__5dba5bdb.jpeg',
    alt: 'Hand holding a brown leather bifold wallet filled with banknotes',
    isPlaceholder: false,
    aspect: 'portrait',
  },

  // 06 · Achievements (1 real trading record + 2 placeholders)
  {
    id: 'achievements-xagusd-session',
    zoneId: 'achievements',
    title: 'XAGUSD Session History',
    caption: 'Closed buy positions: +16,640.00 profit on 100,000 deposit.',
    src: '/assets/aistudio/WhatsApp_Image_2026-12-08_at_11.21.04_AM__3__5efc8162.jpeg',
    alt: 'Mobile trading history showing XAGUSD.x buy positions totaling 16,640.00 profit',
    isPlaceholder: false,
    aspect: 'portrait',
  },
  {
    id: 'achievements-placeholder-02',
    zoneId: 'achievements',
    title: 'Milestone Slot 02',
    caption: 'Placeholder frame awaiting future verified milestone.',
    alt: 'Placeholder frame for upcoming verified achievement record',
    isPlaceholder: true,
    aspect: 'landscape',
  },
  {
    id: 'achievements-placeholder-03',
    zoneId: 'achievements',
    title: 'Milestone Slot 03',
    caption: 'Placeholder frame awaiting certificate or event photo.',
    alt: 'Placeholder frame for upcoming milestone photograph',
    isPlaceholder: true,
    aspect: 'landscape',
  },
];
