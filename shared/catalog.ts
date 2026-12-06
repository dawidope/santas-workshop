import type { AvatarId, ToyGroup, ToyId } from './types.ts'

export const TOY_GROUPS: ToyGroup[] = ['move', 'cuddly', 'build', 'play']

// `name` is an English helper key only; the UI takes names from t('toy.<id>').
export const TOYS: { id: ToyId; name: string; group: ToyGroup }[] = [
  { id: 'car', name: 'Red car', group: 'move' },
  { id: 'train', name: 'Train', group: 'move' },
  { id: 'plane', name: 'Plane', group: 'move' },
  { id: 'rocket', name: 'Rocket', group: 'move' },
  { id: 'boat', name: 'Boat', group: 'move' },
  { id: 'tractor', name: 'Tractor', group: 'move' },
  { id: 'teddy', name: 'Teddy bear', group: 'cuddly' },
  { id: 'doll', name: 'Doll', group: 'cuddly' },
  { id: 'dino', name: 'Dinosaur', group: 'cuddly' },
  { id: 'puppy', name: 'Puppy', group: 'cuddly' },
  { id: 'kitten', name: 'Kitten', group: 'cuddly' },
  { id: 'unicorn', name: 'Unicorn', group: 'cuddly' },
  { id: 'blocks', name: 'Blocks', group: 'build' },
  { id: 'puzzle', name: 'Puzzle', group: 'build' },
  { id: 'robot', name: 'Robot', group: 'build' },
  { id: 'boardgame', name: 'Board game', group: 'build' },
  { id: 'marbles', name: 'Marbles', group: 'build' },
  { id: 'top', name: 'Spinning top', group: 'build' },
  { id: 'drum', name: 'Drum', group: 'play' },
  { id: 'book', name: 'Book', group: 'play' },
  { id: 'ball', name: 'Ball', group: 'play' },
  { id: 'crayons', name: 'Crayons', group: 'play' },
  { id: 'guitar', name: 'Guitar', group: 'play' },
  { id: 'sled', name: 'Sled', group: 'play' },
]

export function toysIn(group: ToyGroup): ToyId[] {
  return TOYS.filter((t) => t.group === group).map((t) => t.id)
}

export const AVATARS: AvatarId[] = ['reindeer', 'penguin', 'polarbear', 'fox', 'owl', 'hare', 'seal', 'robin']
