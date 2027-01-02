import { escapeAttribute, svgElement } from '@borrowdale/core';
import type { SvgAttributes } from '@borrowdale/core';
import { facesOf } from './embed.js';
import { unitsOf } from './measure.js';
import type { TextLayout, TextStyle } from './types.js';
import { checkStyle, cssFamily } from './validate.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Set as the element's own style, which a stylesheet rule overrides only with `!important`. A
// right-to-left page or rule would anchor the text at its right end. Browsers also kern and form
// ligatures by default, which would make the drawn text narrower than its measurement. Measured in
// Chromium: `font-kerning` and `font-variant-ligatures` are the only switch SVG text honours, and
// the `font-kerning` attribute is ignored. The CSS `text-rendering` property asks for fractional
// advances even when full font hinting would round each glyph to a whole pixel.
const OWN_STYLE = [
  ['direction', 'ltr'],
  ['font-kerning', 'none'],
  ['font-variant-ligatures', 'none'],
  ['text-rendering', 'geometricPrecision'],
] as const;

/**
 * Renders laid-out text as a `<text>` element string. Needs no DOM. The text and every attribute
 * are escaped. The font must reach the viewer, for example through `fontFaceCss`.
 */
export function toSvgText(layout: TextLayout, style?: TextStyle): string {
  return svgElement(
    'text',
    { ...textAttributes(layout, style), style: OWN_STYLE.map(([name, value]) => `${name}:${value}`).join(';') },
    // Escapes &, < and > (and quotes, which is harmless here), so text cannot become markup.
    escapeAttribute(layout.text),
  );
}

/** Appends laid-out text to an SVG element and returns the created `<text>` element. */
export function appendText(parent: Element, layout: TextLayout, style?: TextStyle): SVGTextElement {
  const element = parent.ownerDocument.createElementNS(SVG_NS, 'text');
  for (const [name, value] of Object.entries(textAttributes(layout, style))) {
    element.setAttribute(name, String(value));
  }
  // Through the CSSOM rather than a style attribute, which a strict Content-Security-Policy blocks.
  for (const [name, value] of OWN_STYLE) {
    element.style.setProperty(name, value);
  }
  element.textContent = layout.text;
  parent.appendChild(element);
  return element;
}

/**
 * Draws laid-out text into a 2D canvas context. A canvas never redraws, so text drawn before its
 * font has loaded would keep a fallback font: this throws instead. Load the font with `loadFont`.
 * The context's state is restored even if drawing throws; what was already drawn stays.
 */
export function drawText(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layout: TextLayout,
  style?: TextStyle,
): void {
  const { fill } = checkStyle(style);
  const size = canvasFontSize(layout.fontSize);
  const font = `${size}px ${cssFamily(layout.family)}`;
  assertFontLoaded(context, layout.family, font, layout.text);
  context.save();
  try {
    context.font = font;
    context.fillStyle = fill;
    context.direction = 'ltr';
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    // Keep the measured advances fractional when the browser uses full font hinting. WebKit's canvas
    // has no such property, and setting it there would leave one on the caller's context that
    // restore() does not remove.
    if ('textRendering' in context) {
      context.textRendering = 'geometricPrecision';
    }
    // A caller's spacing survives a change of `font`, and would widen the text past its measurement.
    context.letterSpacing = '0px';
    context.wordSpacing = '0px';
    if (layout.rotate !== 0) {
      const [pivotX, pivotY] = layout.pivot;
      context.translate(pivotX, pivotY);
      context.rotate((layout.rotate * Math.PI) / 180);
      context.translate(-pivotX, -pivotY);
    }
    // Makes up for a font size other than the layout's. Scaled about the text's start, which stays
    // where it was laid out.
    const scale = layout.fontSize / size;
    if (scale !== 1) {
      context.translate(layout.x, layout.y);
      context.scale(scale, scale);
      context.translate(-layout.x, -layout.y);
    }
    // Each unit a cut keeps whole (a character and its marks, an emoji sequence or a flag) where the
    // one before it ends, by the canvas's own measure of it. Drawn whole, the text would be kerned by
    // WebKit's canvas, which cannot turn kerning off, and form ligatures in Firefox's, and come out
    // narrower than its layout; drawn by smaller pieces, a flag or an emoji sequence would come apart.
    // Measured in Chromium, Firefox and WebKit: the advances of the units add up to the measured width
    // in all three.
    let x = layout.x;
    for (const unit of unitsOf(layout.text)) {
      context.fillText(unit, x, layout.y);
      x += context.measureText(unit).width;
    }
  } finally {
    context.restore();
  }
}

// The font size to set on a canvas, which is then scaled to the size laid out: the nearest one that every
// browser draws as it is given. Firefox rounds a canvas font size to 7 significant bits (35.27px to 35.5px
// and 129px to 128px) and draws none larger than 2,000px, and Chromium cuts one to hundredths, which shows
// at small sizes (measured in Firefox 151 and Chromium 149). Below 16 the quarters pass both. From 16 on,
// 7 bits leave no more than quarters: multiplying by 2^46 + 1 and taking the difference away again rounds
// a number to 7 of its 53 bits. A logarithm could do it too, but its last digits differ between engines.
function canvasFontSize(fontSize: number): number {
  if (fontSize < 16) {
    return Math.max(Math.round(fontSize * 4) / 4, 0.25);
  }
  const shifted = fontSize * 0x400000000001;
  return Math.min(shifted - (shifted - fontSize), 2000);
}

function textAttributes(layout: TextLayout, style: TextStyle | undefined): SvgAttributes {
  const { fill } = checkStyle(style);
  const [pivotX, pivotY] = layout.pivot;
  return {
    x: layout.x,
    y: layout.y,
    'font-family': cssFamily(layout.family),
    'font-size': layout.fontSize,
    fill,
    ...(layout.rotate === 0 ? {} : { transform: `rotate(${layout.rotate} ${pivotX} ${pivotY})` }),
    // Also set as an attribute, which a Content-Security-Policy that blocks style attributes cannot
    // remove. Against a stylesheet rule only the style holds.
    direction: 'ltr',
  };
}

function assertFontLoaded(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  family: string,
  font: string,
  text: string,
): void {
  // The fonts of the canvas's document, else of the page (an OffscreenCanvas on the main thread),
  // else of the worker. A canvas library in Node has none of these: fonts are registered there
  // another way.
  const { canvas } = context;
  const fonts =
    ('ownerDocument' in canvas ? canvas.ownerDocument?.fonts : undefined) ??
    globalThis.document?.fonts ??
    (globalThis as { fonts?: FontFaceSet }).fonts;
  if (!fonts) {
    return;
  }
  // check() alone passes for a family that was never added: it only reports on faces in the set. When
  // every face of the family is loaded it passes for every layout of layoutText, and in Chromium it
  // takes most of the time a label needs, so it is asked only when a face is not.
  const faces = facesOf(fonts, family);
  const loaded = faces.filter((face) => face.status === 'loaded');
  if (loaded.length === 0 || (loaded.length < faces.length && !fonts.check(font, text))) {
    throw new Error(`Font not loaded: ${family}. Load it with loadFont() before drawing on a canvas.`);
  }
}
