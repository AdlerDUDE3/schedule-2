export interface Appearance {
  name: string;
  build: number;
  skin: number;
  face: number;
  eyes: number;
  brows: number;
  mouth: number;
  facialHair: number;
  hair: number;
  hairColor: number;
  topStyle: number;
  topColor: number;
  pantsStyle: number;
  pantsColor: number;
  shoesColor: number;
  hat: number;
  hatColor: number;
  glasses: number;
}

export function defaultAppearance(): Appearance {
  return { name: 'Player', build: 1, skin: 3, face: 0, eyes: 0, brows: 0, mouth: 0, facialHair: 0, hair: 1, hairColor: 1, topStyle: 0, topColor: 4, pantsStyle: 0, pantsColor: 2, shoesColor: 0, hat: 0, hatColor: 0, glasses: 0 };
}
