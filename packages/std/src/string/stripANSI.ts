/**
 * A comprehensive pattern for ANSI escape codes, tried in this order:
 *
 * - Strings (OSC, DCS, SOS, PM, APC) up to their terminator — BEL, `ESC \\` or
 *   ST — or up to the next escape when it is missing.
 * - CSI, by the ECMA-48 grammar: parameters, intermediates, one final byte.
 * - Other escapes and malformed leftovers: charset selection, `ESC 7`, etc.
 *
 * Neighbouring quantifiers never share a character, which is what keeps a
 * match linear in the length of the input.
 *
 * Exported for `wordWrap`, which has to keep a sequence intact when it splits
 * a word rather than only measure around it. Internal — not a public export.
 *
 * The `g` flag makes `lastIndex` stateful, so every use must reset it first.
 */
export const ANSI_REGEX: RegExp =
  /(?:[\u001b\u009b]\]|\u001b[PX^_])[^\u0007\u001b\u009b\u009c]*(?:\u0007|\u001b\\|\u009c|(?=[\u001b\u009b]))|(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-Z\\-~]|[\u001b\u009b][\[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]|[\u001b\u009b][ABCDEFGHJKSTfmhnqrsu]|[\u001b\u009b][\]\^\\_]/g;

/** Characters that open a sequence and must not outlive the stripping. */
const INTRODUCERS = /[\u001b\u0090\u0098\u009b\u009d-\u009f]/g;

/**
 * Removes ANSI escape codes from a string.
 *
 * @example
 *
 * stripANSI('\u001b[31mHello\u001b[0m')
 * //=> 'Hello'
 */
export default function stripANSI(str: string): string {
  if (typeof str !== 'string') {
    return str;
  }

  ANSI_REGEX.lastIndex = 0;

  // Removing one sequence can join its neighbours into another, so whatever
  // introducer is left goes too: without it the rest is only text.
  return str.replace(ANSI_REGEX, '').replace(INTRODUCERS, '');
}
