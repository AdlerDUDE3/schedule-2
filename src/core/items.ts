export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  maxStack: number;
  description: string;
}

const defs: ItemDef[] = [
  { id: 'seed_swamp_skunk', name: 'Swamp Skunk Seed', icon: '🌱', maxStack: 20, description: 'A weed seed from Uncle Dez. Smells like a wet basement already.' },
  { id: 'soil_bag', name: 'Bag of Soil', icon: '🟫', maxStack: 10, description: 'Cheap potting soil. Enough for one planter.' },
  { id: 'planter_basic', name: 'Basic Planter', icon: '🪴', maxStack: 1, description: 'A cracked plastic planter. It holds dirt. Mostly.' },
  { id: 'watering_can', name: 'Watering Can', icon: '🚿', maxStack: 1, description: 'Holds water. Leaks a little.' },
  { id: 'baggie', name: 'Baggie', icon: '🛍️', maxStack: 50, description: 'Small zip baggies for packaging product.' },
  { id: 'dez_note', name: "Uncle Dez's Note", icon: '📝', maxStack: 1, description: '"Start small. Stay smart. Don\'t trust anyone with a nicer car than you." — Dez' },
  { id: 'snack_bar', name: 'Crunch Bar', icon: '🍫', maxStack: 10, description: 'Peanut-ish. Restores a little health.' },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(defs.map((d) => [d.id, d]));

export function itemDef(id: string): ItemDef {
  return ITEMS[id] ?? { id, name: id, icon: '❔', maxStack: 1, description: '' };
}
