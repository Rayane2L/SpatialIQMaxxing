export type GameMode = 'parking' | 'moving';

export type Screen =
  | { readonly name: 'menu' }
  | { readonly name: 'parking-select' }
  | { readonly name: 'parking-play'; readonly levelId: string }
  | { readonly name: 'moving-select' }
  | { readonly name: 'moving-play'; readonly levelId: string };

export interface LevelResult {
  readonly levelId: string;
  readonly stars: 0 | 1 | 2 | 3;
  readonly timeSec: number;
  readonly maneuvers: number;
  readonly precision: number;
}
