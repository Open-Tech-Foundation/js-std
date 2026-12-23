import clamp from '../maths/clamp';

/** Red, green and blue in `0-255`, alpha in `0-1`. */
export type RGBA = { r: number; g: number; b: number; a: number };
/** Hue in degrees, saturation and lightness as percentages, alpha in `0-1`. */
export type HSLA = { h: number; s: number; l: number; a: number };
/** Perceptual lightness, chroma, hue in degrees, alpha in `0-1`. */
export type OKLCH = { l: number; c: number; h: number; a: number };

export type ColorInput =
  | string
  | number
  | [number, number, number]
  | [number, number, number, number]
  | { r: number; g: number; b: number; a?: number }
  | { h: number; s: number; l: number; a?: number }
  | { l: number; c: number; h: number; a?: number };

export const ColorFormat = {
  HEX: 'hex',
  RGB: 'rgb',
  RGBA: 'rgba',
  HSL: 'hsl',
  HSLA: 'hsla',
  OKLCH: 'oklch',
  CSS: 'css',
  NUMBER: 'number',
  RGBA_OBJ: 'rgba-object',
  RGBA_ARR: 'rgba-array',
  HSLA_OBJ: 'hsla-object',
  HSLA_ARR: 'hsla-array',
  OKLCH_OBJ: 'oklch-object',
  ANSI: 'ansi',
} as const;

export type ColorFormat = (typeof ColorFormat)[keyof typeof ColorFormat];

/**
 * What `color` returns for each format.
 *
 * Most formats produce a CSS string, but `number` produces a packed integer
 * and the `*-object` and `*-array` formats produce the components themselves,
 * so a single return type would be a union the caller has to narrow by hand.
 */
export interface ColorFormatMap {
  hex: string;
  rgb: string;
  rgba: string;
  hsl: string;
  hsla: string;
  oklch: string;
  css: string;
  number: number;
  'rgba-object': RGBA;
  'rgba-array': [number, number, number, number];
  'hsla-object': HSLA;
  'hsla-array': [number, number, number, number];
  'oklch-object': OKLCH;
  ansi: string;
}

/** The type `color` returns for the format `F`. */
export type ColorOutput<F extends ColorFormat = ColorFormat> =
  ColorFormatMap[F];

/**
 * How to read an array value.
 *
 * Only arrays need this. A string, a number and a keyed object each state
 * their own format — `{ h, s, l }` is hue-saturation-lightness by its keys —
 * but `[220, 60, 50, 1]` is three numbers and an alpha, and nothing in it says
 * which space they belong to.
 */
export type ColorSourceFormat = 'rgb' | 'rgba' | 'hsl' | 'hsla' | 'oklch';

const SOURCE_FORMATS = new Set<string>(['rgb', 'rgba', 'hsl', 'hsla', 'oklch']);

/**
 * A conversion stated as one object, naming the format on each side.
 *
 * @example
 * color({ value: [220, 60, 50, 1], from: 'hsla', to: 'hex' }) //=> '#3366cc'
 */
export interface ColorConvert<F extends ColorFormat = 'hex'> {
  /** The color to read. */
  value: ColorInput;
  /** How to read `value`. Arrays only; defaults to `'rgba'`. */
  from?: ColorSourceFormat;
  /** The format to produce. Defaults to `'hex'`. */
  to?: F;
}

function isColorConvert(input: unknown): input is ColorConvert<ColorFormat> {
  return (
    input !== null &&
    typeof input === 'object' &&
    !Array.isArray(input) &&
    'value' in input
  );
}

const COLOR_NAMES: Record<string, string> = {
  aliceblue: '#f0f8ff',
  antiquewhite: '#faebd7',
  aqua: '#00ffff',
  aquamarine: '#7fffd4',
  azure: '#f0ffff',
  beige: '#f5f5dc',
  bisque: '#ffe4c4',
  black: '#000000',
  blanchedalmond: '#ffebcd',
  blue: '#0000ff',
  blueviolet: '#8a2be2',
  brown: '#a52a2a',
  burlywood: '#deb887',
  cadetblue: '#5f9ea0',
  chartreuse: '#7fff00',
  chocolate: '#d2691e',
  coral: '#ff7f50',
  cornflowerblue: '#6495ed',
  cornsilk: '#fff8dc',
  crimson: '#dc143c',
  cyan: '#00ffff',
  darkblue: '#00008b',
  darkcyan: '#008b8b',
  darkgoldenrod: '#b8860b',
  darkgray: '#a9a9a9',
  darkgreen: '#006400',
  darkgrey: '#a9a9a9',
  darkkhaki: '#bdb76b',
  darkmagenta: '#8b008b',
  darkolivegreen: '#556b2f',
  darkorange: '#ff8c00',
  darkorchid: '#9932cc',
  darkred: '#8b0000',
  darksalmon: '#e9967a',
  darkseagreen: '#8fbc8f',
  darkslateblue: '#483d8b',
  darkslategray: '#2f4f4f',
  darkslategrey: '#2f4f4f',
  darkturquoise: '#00ced1',
  darkviolet: '#9400d3',
  deeppink: '#ff1493',
  deepskyblue: '#00bfff',
  dimgray: '#696969',
  dimgrey: '#696969',
  dodgerblue: '#1e90ff',
  firebrick: '#b22222',
  floralwhite: '#fffaf0',
  forestgreen: '#228b22',
  fuchsia: '#ff00ff',
  gainsboro: '#dcdcdc',
  ghostwhite: '#f8f8ff',
  goldenrod: '#daa520',
  gold: '#ffd700',
  gray: '#808080',
  green: '#008000',
  greenyellow: '#adff2f',
  grey: '#808080',
  honeydew: '#f0fff0',
  hotpink: '#ff69b4',
  indianred: '#cd5c5c',
  indigo: '#4b0082',
  ivory: '#fffff0',
  khaki: '#f0e68c',
  lavenderblush: '#fff0f5',
  lavender: '#e6e6fa',
  lawngreen: '#7cfc00',
  lemonchiffon: '#fffacd',
  lightblue: '#add8e6',
  lightcoral: '#f08080',
  lightcyan: '#e0ffff',
  lightgoldenrodyellow: '#fafad2',
  lightgray: '#d3d3d3',
  lightgreen: '#90ee90',
  lightgrey: '#d3d3d3',
  lightpink: '#ffb6c1',
  lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa',
  lightskyblue: '#87cefa',
  lightslategray: '#778899',
  lightslategrey: '#778899',
  lightsteelblue: '#b0c4de',
  lightyellow: '#ffffe0',
  lime: '#00ff00',
  limegreen: '#32cd32',
  linen: '#faf0e6',
  magenta: '#ff00ff',
  maroon: '#800000',
  mediumaquamarine: '#66cdaa',
  mediumblue: '#0000cd',
  mediumorchid: '#ba55d3',
  mediumpurple: '#9370db',
  mediumseagreen: '#3cb371',
  mediumslateblue: '#7b68ee',
  mediumspringgreen: '#00fa9a',
  mediumturquoise: '#48d1cc',
  mediumvioletred: '#c71585',
  midnightblue: '#191970',
  mintcream: '#f5fffa',
  mistyrose: '#ffe4e1',
  moccasin: '#ffe4b5',
  navajowhite: '#ffdead',
  navy: '#000080',
  oldlace: '#fdf5e6',
  olive: '#808000',
  olivedrab: '#6b8e23',
  orange: '#ffa500',
  orangered: '#ff4500',
  orchid: '#da70d6',
  palegoldenrod: '#eee8aa',
  palegreen: '#98fb98',
  paleturquoise: '#afeeee',
  palevioletred: '#db7093',
  papayawhip: '#ffefd5',
  peachpuff: '#ffdab9',
  peru: '#cd853f',
  pink: '#ffc0cb',
  plum: '#dda0dd',
  powderblue: '#b0e0e6',
  purple: '#800080',
  rebeccapurple: '#663399',
  red: '#ff0000',
  rosybrown: '#bc8f8f',
  royalblue: '#4169e1',
  saddlebrown: '#8b4513',
  salmon: '#fa8072',
  sandybrown: '#f4a460',
  seagreen: '#2e8b57',
  seashell: '#fff5ee',
  sienna: '#a0522d',
  silver: '#c0c0c0',
  skyblue: '#87ceeb',
  slateblue: '#6a5acd',
  slategray: '#708090',
  slategrey: '#708090',
  snow: '#fffafa',
  springgreen: '#00ff7f',
  steelblue: '#4682b4',
  tan: '#d2b48c',
  teal: '#008080',
  thistle: '#d8bfd8',
  tomato: '#ff6347',
  turquoise: '#40e0d0',
  violet: '#ee82ee',
  wheat: '#f5deb3',
  white: '#ffffff',
  whitesmoke: '#f5f5f5',
  yellow: '#ffff00',
  yellowgreen: '#9acd32',
};

const HEX_TO_NAME: Record<string, string> = Object.fromEntries(
  Object.entries(COLOR_NAMES).map(([name, hex]) => [hex, name]),
);

function hexToRgba(hex: string): RGBA | null {
  const s = hex.startsWith('#') ? hex.slice(1) : hex;
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 1;

  if (s.length === 3) {
    r = Number.parseInt(s[0] + s[0], 16);
    g = Number.parseInt(s[1] + s[1], 16);
    b = Number.parseInt(s[2] + s[2], 16);
  } else if (s.length === 4) {
    r = Number.parseInt(s[0] + s[0], 16);
    g = Number.parseInt(s[1] + s[1], 16);
    b = Number.parseInt(s[2] + s[2], 16);
    a = Number.parseInt(s[3] + s[3], 16) / 255;
  } else if (s.length === 6) {
    r = Number.parseInt(s.substring(0, 2), 16);
    g = Number.parseInt(s.substring(2, 4), 16);
    b = Number.parseInt(s.substring(4, 6), 16);
  } else if (s.length === 8) {
    r = Number.parseInt(s.substring(0, 2), 16);
    g = Number.parseInt(s.substring(2, 4), 16);
    b = Number.parseInt(s.substring(4, 6), 16);
    a = Number.parseInt(s.substring(6, 8), 16) / 255;
  } else {
    return null;
  }

  if (
    Number.isNaN(r) ||
    Number.isNaN(g) ||
    Number.isNaN(b) ||
    Number.isNaN(a)
  ) {
    return null;
  }

  return { r, g, b, a: Number(a.toFixed(2)) };
}

function hslToRgba(h: number, s: number, l: number, a = 1): RGBA {
  const hue = h / 360;
  const sat = s / 100;
  const light = l / 100;

  let r: number;
  let g: number;
  let b: number;

  if (sat === 0) {
    r = g = b = light;
  } else {
    const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
    const p = 2 * light - q;
    const hue2rgb = (t: number) => {
      let tr = t;
      if (tr < 0) tr += 1;
      if (tr > 1) tr -= 1;
      if (tr < 1 / 6) return p + (q - p) * 6 * tr;
      if (tr < 1 / 2) return q;
      if (tr < 2 / 3) return p + (q - p) * (2 / 3 - tr) * 6;
      return p;
    };
    r = hue2rgb(hue + 1 / 3);
    g = hue2rgb(hue);
    b = hue2rgb(hue - 1 / 3);
  }

  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(b * 255),
    a,
  };
}

function rgbaToHsla(r: number, g: number, b: number, a = 1): HSLA {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;

  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case red:
        h = (green - blue) / d + (green < blue ? 6 : 0);
        break;
      case green:
        h = (blue - red) / d + 2;
        break;
      case blue:
        h = (red - green) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
    a,
  };
}

// OKLCH / OKLab Math
function rgbaToOklch(r: number, g: number, b: number, a = 1): OKLCH {
  // sRGB to Linear RGB
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);

  // Linear RGB to OKLab
  // The three rows are Ottosson's sRGB-to-LMS matrix, the inverse of the one
  // `oklchToRgba` uses to come back. Two of them were wrong, which put every
  // OKLCH value except pure red slightly off and made a round trip lossy:
  // `#00ff00` came back as `#28fd00`. Only the first column of each row is
  // exercised by red, so the one colour the tests used was the one that hid it.
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  // OKLab to OKLCH
  const C = Math.sqrt(A * A + B * B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;

  return {
    l: Number(L.toFixed(4)),
    c: Number(C.toFixed(4)),
    h: Number(H.toFixed(2)),
    a,
  };
}

function oklchToRgba(l: number, c: number, h: number, a = 1): RGBA {
  const L = l;
  const hr = (h * Math.PI) / 180;
  const A = c * Math.cos(hr);
  const B = c * Math.sin(hr);

  const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
  const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
  const s_ = L - 0.0894841775 * A - 1.291485548 * B;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const r = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const b = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  const toSRGB = (c: number) => {
    return Math.round(
      (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255,
    );
  };

  return {
    r: clamp(toSRGB(r), { min: 0, max: 255 }),
    g: clamp(toSRGB(g), { min: 0, max: 255 }),
    b: clamp(toSRGB(b), { min: 0, max: 255 }),
    a,
  };
}

function normalize(input: ColorInput, from?: ColorSourceFormat): RGBA | null {
  if (typeof input === 'string') {
    const s = input.trim().toLowerCase();
    if (Object.hasOwn(COLOR_NAMES, s)) return hexToRgba(COLOR_NAMES[s]);
    if (s.startsWith('#')) return hexToRgba(s);

    // Every number must contain a digit. If one could be empty, the `\s`
    // quantifiers around it would be adjacent and a long run of white space
    // would backtrack polynomially (CWE-1333).
    const rgbMatch = s.match(
      /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?\)$/,
    );
    if (rgbMatch) {
      return {
        r: clamp(Number.parseInt(rgbMatch[1], 10), { min: 0, max: 255 }),
        g: clamp(Number.parseInt(rgbMatch[2], 10), { min: 0, max: 255 }),
        b: clamp(Number.parseInt(rgbMatch[3], 10), { min: 0, max: 255 }),
        a: clamp(
          rgbMatch[4] === undefined ? 1 : Number.parseFloat(rgbMatch[4]),
          { min: 0, max: 1 },
        ),
      };
    }

    const hslMatch = s.match(
      /^hsla?\(\s*(\d+)\s*,\s*(\d+)%\s*,\s*(\d+)%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?\)$/,
    );
    if (hslMatch) {
      return hslToRgba(
        clamp(Number.parseInt(hslMatch[1], 10), { min: 0, max: 360 }),
        clamp(Number.parseInt(hslMatch[2], 10), { min: 0, max: 100 }),
        clamp(Number.parseInt(hslMatch[3], 10), { min: 0, max: 100 }),
        clamp(hslMatch[4] === undefined ? 1 : Number.parseFloat(hslMatch[4]), {
          min: 0,
          max: 1,
        }),
      );
    }

    const oklchMatch = s.match(
      /^oklch\(\s*(\d+(?:\.\d+)?|\.\d+)\s+(\d+(?:\.\d+)?|\.\d+)\s+(\d+(?:\.\d+)?|\.\d+)\s*(?:\/\s*(\d+(?:\.\d+)?|\.\d+)\s*)?\)$/,
    );
    if (oklchMatch) {
      return oklchToRgba(
        Number.parseFloat(oklchMatch[1]),
        Number.parseFloat(oklchMatch[2]),
        Number.parseFloat(oklchMatch[3]),
        clamp(
          oklchMatch[4] === undefined ? 1 : Number.parseFloat(oklchMatch[4]),
          { min: 0, max: 1 },
        ),
      );
    }
  }

  if (typeof input === 'number') {
    return {
      r: (input >> 16) & 255,
      g: (input >> 8) & 255,
      b: input & 255,
      a: 1,
    };
  }

  if (Array.isArray(input)) {
    const [x, y, z, w] = input;
    const a = clamp(w === undefined ? 1 : w, { min: 0, max: 1 });

    if (from === 'hsl' || from === 'hsla') {
      return hslToRgba(
        clamp(x, { min: 0, max: 360 }),
        clamp(y, { min: 0, max: 100 }),
        clamp(z, { min: 0, max: 100 }),
        a,
      );
    }

    if (from === 'oklch') {
      return oklchToRgba(x, y, z, a);
    }

    return {
      r: clamp(x, { min: 0, max: 255 }),
      g: clamp(y, { min: 0, max: 255 }),
      b: clamp(z, { min: 0, max: 255 }),
      a,
    };
  }

  if (input !== null && typeof input === 'object') {
    if ('r' in input) {
      return {
        r: clamp(input.r, { min: 0, max: 255 }),
        g: clamp(input.g, { min: 0, max: 255 }),
        b: clamp(input.b, { min: 0, max: 255 }),
        a: clamp(input.a === undefined ? 1 : input.a, { min: 0, max: 1 }),
      };
    }
    if ('h' in input && 's' in input) {
      return hslToRgba(
        clamp(input.h, { min: 0, max: 360 }),
        clamp(input.s, { min: 0, max: 100 }),
        clamp(input.l, { min: 0, max: 100 }),
        clamp(input.a === undefined ? 1 : input.a, { min: 0, max: 1 }),
      );
    }
    if ('l' in input && 'c' in input) {
      return oklchToRgba(
        input.l,
        input.c,
        input.h,
        clamp(input.a === undefined ? 1 : input.a, { min: 0, max: 1 }),
      );
    }
  }

  return null;
}

/**
 * Parses and converts colors between formats.
 *
 * Takes a single object naming the format on each side. `from` is needed only
 * for arrays: an array is three numbers and an alpha, and nothing in
 * `[220, 60, 50, 1]` says which space they belong to, so it is read as RGBA
 * unless told otherwise. Every other input — a string, a number, a keyed
 * object — states its own format, and `from` is refused for those rather than
 * quietly ignored.
 *
 * @param {{ value: ColorInput, from?: ColorSourceFormat, to?: ColorFormat }} options The conversion: the value, the format to read it as, the format to produce.
 * @returns {string|number|Array|Object} The converted color.
 *
 * @example
 * color({ value: '#ff0000', to: 'rgb' }) //=> 'rgb(255, 0, 0)'
 * color({ value: 'red', to: 'rgba-object' }) //=> { r: 255, g: 0, b: 0, a: 1 }
 * color({ value: { h: 0, s: 100, l: 50 } }) //=> '#ff0000'
 *
 * @example
 * // An array needs `from` to say which space its numbers are in.
 * const hsla = color({ value: '#3366cc', to: 'hsla-array' }); //=> [220, 60, 50, 1]
 * color({ value: hsla, from: 'hsla' }); //=> '#3366cc'
 */
export default function color<F extends ColorFormat = 'hex'>(
  request: ColorConvert<F>,
): ColorOutput<F>;
export default function color(request: ColorConvert<ColorFormat>): ColorOutput {
  if (!isColorConvert(request)) {
    throw new Error(
      "color: pass a single object, e.g. color({ value: '#ff0000', to: 'rgb' }).",
    );
  }

  const { value, from } = request;
  const target: ColorFormat = request.to ?? 'hex';

  if (from !== undefined) {
    if (!SOURCE_FORMATS.has(from)) {
      throw new Error(`color: invalid 'from' format: ${from}`);
    }

    if (!Array.isArray(value)) {
      throw new Error(
        `color: 'from' applies to array values only; a ${typeof value} states its own format.`,
      );
    }
  }

  const rgba = normalize(value, from);
  // A channel that is not a number — a missing one, or text — is not a color.
  if (!rgba || !Object.values(rgba).every(Number.isFinite)) {
    throw new Error('Invalid Color');
  }

  switch (target) {
    case 'hex': {
      const r = rgba.r.toString(16).padStart(2, '0');
      const g = rgba.g.toString(16).padStart(2, '0');
      const b = rgba.b.toString(16).padStart(2, '0');
      let a = '';
      if (rgba.a < 1) {
        a = Math.round(rgba.a * 255)
          .toString(16)
          .padStart(2, '0');
      }
      return `#${r}${g}${b}${a}`;
    }
    case 'rgb':
      return `rgb(${rgba.r}, ${rgba.g}, ${rgba.b})`;
    case 'rgba':
      return `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a})`;
    case 'hsl': {
      const { h, s, l } = rgbaToHsla(rgba.r, rgba.g, rgba.b, rgba.a);
      return `hsl(${h}, ${s}%, ${l}%)`;
    }
    case 'hsla': {
      const { h, s, l, a } = rgbaToHsla(rgba.r, rgba.g, rgba.b, rgba.a);
      return `hsla(${h}, ${s}%, ${l}%, ${a})`;
    }
    case 'oklch': {
      const { l, c, h, a } = rgbaToOklch(rgba.r, rgba.g, rgba.b, rgba.a);
      if (a === 1) return `oklch(${l} ${c} ${h})`;
      return `oklch(${l} ${c} ${h} / ${a})`;
    }
    case 'css': {
      if (rgba.a === 1) {
        const r = rgba.r.toString(16).padStart(2, '0');
        const g = rgba.g.toString(16).padStart(2, '0');
        const b = rgba.b.toString(16).padStart(2, '0');
        const hex = `#${r}${g}${b}`;
        if (HEX_TO_NAME[hex]) {
          return HEX_TO_NAME[hex];
        }
        return hex;
      }
      return `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a})`;
    }
    case 'number':
      return (rgba.r << 16) | (rgba.g << 8) | rgba.b;
    case 'rgba-object':
      return rgba;
    case 'rgba-array':
      return [rgba.r, rgba.g, rgba.b, rgba.a];
    case 'hsla-object':
      return rgbaToHsla(rgba.r, rgba.g, rgba.b, rgba.a);
    case 'hsla-array': {
      const { h, s, l, a } = rgbaToHsla(rgba.r, rgba.g, rgba.b, rgba.a);
      return [h, s, l, a];
    }
    case 'oklch-object':
      return rgbaToOklch(rgba.r, rgba.g, rgba.b, rgba.a);
    case 'ansi':
      return `\x1b[38;2;${rgba.r};${rgba.g};${rgba.b}m`;
    default:
      throw new Error(`Invalid format: ${target}`);
  }
}
