import type { AvatarId, ToyId } from './types.ts'

// `name` is an English helper key only; the UI takes names from t('toy.<id>').
export const TOYS: { id: ToyId; name: string }[] = [
  { id: 'car', name: 'Red car' },
  { id: 'teddy', name: 'Teddy bear' },
  { id: 'ball', name: 'Ball' },
  { id: 'doll', name: 'Doll' },
  { id: 'blocks', name: 'Blocks' },
  { id: 'train', name: 'Train' },
  { id: 'dino', name: 'Dinosaur' },
  { id: 'plane', name: 'Plane' },
  { id: 'robot', name: 'Robot' },
  { id: 'book', name: 'Book' },
  { id: 'puzzle', name: 'Puzzle' },
  { id: 'drum', name: 'Drum' },
]

export const AVATARS: AvatarId[] = ['reindeer', 'penguin', 'polarbear', 'fox', 'owl', 'hare', 'seal', 'robin']
