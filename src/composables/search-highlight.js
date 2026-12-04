// Highlight of the search patterns in a text, compared once folded as the search compares them:
// no case, accents nor ligatures (KALENDAE finds KALENDÆ). The patterns are the API's
// highlight_patterns (dots_es/api/highlight_patterns.py): word, phrase, prefix, wildcard,
// fuzzy and regexp

// Ligatures and letters that Unicode decomposition does not fold, as the index's icu_folding and
// the API's title prefix search (dots_es/api/title_prefix.py) do
const LETTER_FOLDS = {
  æ: 'ae', œ: 'oe', ß: 'ss', ø: 'o', đ: 'd', ð: 'd', ł: 'l', þ: 'th', ı: 'i',
  ꜳ: 'aa', ꜵ: 'ao', ꜷ: 'au', ꜹ: 'av', ꜻ: 'av', ꜽ: 'ay', ꝏ: 'oo', ᵫ: 'ue', ꝡ: 'vy', ꝛ: 'r'
}

const COMBINING_MARK = /\p{M}/u

// Folded form of one character, possibly empty (a combining mark) or longer (a ligature):
// the compatibility decomposition (NFKD) undoes ﬁ, ĳ, ſ…
const foldChar = (char) => {
  const lower = char.toLowerCase()
  return Array.from(lower)
    .map(letter => LETTER_FOLDS[letter] ?? letter.normalize('NFKD').replace(/\p{M}/gu, ''))
    .join('')
}

export const fold = (text) => Array.from(text || '').map(foldChar).join('')

// A text folded, with for each code unit of the folded form the span of the original it comes from
const foldWithOffsets = (text) => {
  let folded = ''
  const starts = []
  const ends = []
  let offset = 0
  for (const char of text) {
    const part = foldChar(char)
    for (let i = 0; i < part.length; i++) {
      starts.push(offset)
      ends.push(offset + char.length)
    }
    folded += part
    offset += char.length
  }
  return { folded, starts, ends }
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const WORD_CHAR = '[\\p{L}\\p{N}]'
const NOT_AFTER_WORD = `(?<!${WORD_CHAR})`
const NOT_BEFORE_WORD = `(?!${WORD_CHAR})`
const WORDS = /[\p{L}\p{N}]+/gu

// French elision, as the index's french_elision filter: "l'abbatia" searches "abbatia"
const ELISION = /^(?:[lmtdnsjc]|qu|jusqu|lorsqu|puisqu|quoiqu)['’]/u

// Words of a value as the index splits them: "Saint-Denis" -> saint, denis
const wordsOf = (value) => fold(value)
  .split(/\s+/)
  .map(word => word.replace(ELISION, ''))
  .join(' ')
  .match(WORDS) || []

// Consecutive words, whatever separates them in the text
const wordsRegex = (words) =>
  new RegExp(`${NOT_AFTER_WORD}${words.map(escapeRegex).join(`${WORD_CHAR.replace('[', '[^')}+`)}${NOT_BEFORE_WORD}`, 'gu')

// Wildcard term: * any letters, ? one letter, "\*" a literal star
const wildcardRegex = (value) => {
  let source = ''
  for (let i = 0; i < value.length; i++) {
    const char = value[i]
    if (char === '\\' && i + 1 < value.length) source += escapeRegex(fold(value[++i]))
    else if (char === '*') source += `${WORD_CHAR}*`
    else if (char === '?') source += WORD_CHAR
    else source += escapeRegex(fold(char))
  }
  return new RegExp(`${NOT_AFTER_WORD}${source}${NOT_BEFORE_WORD}`, 'gu')
}

// Edit distance with transpositions (optimal string alignment), as Elasticsearch's fuzzy query
const editDistance = (a, b, max) => {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before = null
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
      if (before && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, before[j - 2] + 1)
      }
      current.push(value)
      rowMin = Math.min(rowMin, value)
    }
    if (rowMin > max) return max + 1
    before = previous
    previous = current
  }
  return previous[b.length]
}

// Spans of the folded text matched by a regex
const regexMatcher = (regex) => (folded) =>
  Array.from(folded.matchAll(regex), match => ({ start: match.index, end: match.index + match[0].length }))
    .filter(({ start, end }) => end > start)

// Spans of the folded text's words accepted by a test
const wordMatcher = (accepts) => (folded) =>
  Array.from(folded.matchAll(WORDS), match => ({ start: match.index, end: match.index + match[0].length, word: match[0] }))
    .filter(({ word }) => accepts(word))

/**
 * Matcher of a pattern on folded text: folded text -> [{ start, end }] in its offsets;
 * null for an unknown type or nothing to find
 */
export const patternMatcher = (pattern) => {
  const value = pattern?.value || ''
  switch (pattern?.type) {
    case 'word':
    case 'phrase': {
      const words = wordsOf(value)
      return words.length ? regexMatcher(wordsRegex(words)) : null
    }
    case 'prefix': {
      // A title prefix ignores the leading numbering ("1. fodra" finds FODRA)
      const words = wordsOf(value.replace(/^[^\p{L}]+/u, ''))
      if (!words.length) return null
      const regex = new RegExp(`${wordsRegex(words).source.slice(0, -NOT_BEFORE_WORD.length)}${WORD_CHAR}*`, 'gu')
      return regexMatcher(regex)
    }
    case 'wildcard':
      return /[^*?\\]/.test(value) ? regexMatcher(wildcardRegex(value)) : null
    case 'fuzzy': {
      const [word] = wordsOf(value)
      const distance = Number.isInteger(pattern.distance) ? pattern.distance : 2
      return word ? wordMatcher(candidate => editDistance(candidate, word, distance) <= distance) : null
    }
    case 'regexp':
      try {
        const regex = new RegExp(`^(?:${value})$`, 'iu')
        return wordMatcher(candidate => regex.test(candidate))
      } catch {
        return null
      }
    default:
      return null
  }
}

/**
 * Spans of the text to highlight, [{ start, end }] in its offsets, sorted and merged.
 * A span covers the original characters, combining marks following them included.
 */
export const highlightRanges = (text, matchers) => {
  if (!text || !matchers.length) return []
  const { folded, starts, ends } = foldWithOffsets(text)
  const ranges = matchers.flatMap(matcher => matcher(folded)).map(({ start, end }) => {
    let originalEnd = ends[end - 1]
    while (originalEnd < text.length && COMBINING_MARK.test(text[originalEnd])) originalEnd++
    return { start: starts[start], end: originalEnd }
  })
  ranges.sort((a, b) => a.start - b.start)
  return ranges.reduce((merged, range) => {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
    return merged
  }, [])
}
