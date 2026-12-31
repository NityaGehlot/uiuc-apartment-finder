/**
 * Counts text the way people do. JavaScript's own length counts a house emoji as 2 and a family as 11,
 * so limits used to run out early for anyone using emoji.
 */
const segmenter = "Segmenter" in Intl ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;

/** The longest single emoji (England's flag) takes 14 of the units text is stored in; firestore.rules uses the same number. */
const LONGEST_EMOJI = 14;

export function countCharacters(text: string): number {
  return segmenter ? [...segmenter.segment(text)].length : [...text].length;
}

/** Whether text is over a limit of this many characters, or is hiding far more in them than emoji need. */
export function isTooLong(text: string, limit: number): boolean {
  return text.length > limit * LONGEST_EMOJI || countCharacters(text) > limit;
}
