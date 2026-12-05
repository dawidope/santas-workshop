import { describe, expect, it } from 'vitest'
import { polishSpaces, withPolishSpaces } from './typography.ts'

const NB = ' '

describe('polishSpaces', () => {
  it('ties a one-letter word to the word after it', () => {
    expect(polishSpaces('W domu')).toBe(`W${NB}domu`)
    expect(polishSpaces('Spakuj i dotknij')).toBe(`Spakuj i${NB}dotknij`)
    expect(polishSpaces('{n} z {m} w saniach')).toBe(`{n} z${NB}{m} w${NB}saniach`)
    expect(polishSpaces('Ciasteczka a marchewki o północy u nas')).toBe(`Ciasteczka a${NB}marchewki o${NB}północy u${NB}nas`)
    expect(polishSpaces('I tak. A potem. Z nami. O tak. U Was.')).toBe(`I${NB}tak. A${NB}potem. Z${NB}nami. O${NB}tak. U${NB}Was.`)
  })

  it('ties one-letter words in a row', () => {
    expect(polishSpaces('a i w domu')).toBe(`a${NB}i${NB}w${NB}domu`)
  })

  it('keeps a dash on the line of the word before it', () => {
    expect(polishSpaces('Mikołaj chce 2 ciasteczka — policz ze mną!')).toBe(`Mikołaj chce 2 ciasteczka${NB}— policz ze mną!`)
  })

  it('leaves other words, longer words and a one-letter word at the end alone', () => {
    expect(polishSpaces('Ciasteczko za każdą zabawkę')).toBe('Ciasteczko za każdą zabawkę')
    expect(polishSpaces('Pokaż tablicę e k y')).toBe('Pokaż tablicę e k y')
    expect(polishSpaces('Idę z')).toBe('Idę z')
    expect(polishSpaces('+ Dodaj mnie')).toBe('+ Dodaj mnie')
    expect(polishSpaces(`Sanie są pełne! Zawołajcie: Ho${NB}ho${NB}ho!`)).toBe(`Sanie są pełne! Zawołajcie: Ho${NB}ho${NB}ho!`)
  })

  it('applies to every text of a dictionary and keeps its keys', () => {
    expect(withPolishSpaces({ a: 'W domu', b: 'Dom' })).toEqual({ a: `W${NB}domu`, b: 'Dom' })
  })
})
