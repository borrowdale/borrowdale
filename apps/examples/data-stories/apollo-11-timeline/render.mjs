// Run from the directory where the pinned BorrowdaleJS packages are installed. All visible SVG content
// comes from public Borrowdale APIs.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const installed = createRequire(join(process.cwd(), 'package.json'));
export function load(name) {
  try {
    return installed(name);
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    throw new Error(`Cannot load ${name} from ${process.cwd()}. Run this from the directory where the pinned packages are installed (see README.md).`, { cause: error });
  }
}
const { sketch, toSvgSketch, svgElement, toSvgDocument, escapeAttribute } = load('@borrowdale/core');
const { layoutText, measureText, toSvgText, fontFaceCss } = load('@borrowdale/text');
const { excalifontFiles } = load('@borrowdale/text/excalifont-files');
const { layoutChart, toSvgChart } = load('@borrowdale/charts');

const paper = '#faf8f0';
const ink = '#233e34';
const muted = '#52665b';
const rule = '#8ca495';
const width = 1200;
const margin = 48;
const contentWidth = width - 2 * margin;

// The composition only places library output. Text metrics also come from Borrowdale.
export function renderStory(story, primary, companion) {
  const body = [];
  const labels = [];
  let shapeIndex = 0;

  function shape(geometry, style = {}) {
    body.push(toSvgSketch(sketch(geometry, {
      seed: `${story.file}:${shapeIndex++}`,
      roughness: 0.7,
      stroke: ink,
      strokeWidth: 1,
      fillStyle: 'solid',
      ...style,
    })));
  }

  function text(value, x, y, fontSize = 23, color = ink, anchor = 'start') {
    const layout = layoutText(value, { x, y, fontSize, anchor, baseline: 'top' });
    if (layout.missing.length) {
      throw new Error(`${story.file}: missing font characters ${layout.missing.join(', ')} in ${value}`);
    }
    labels.push(layout.text);
    body.push(toSvgText(layout, { fill: color }));
    return layout.box.height;
  }

  function paragraph(value, x, y, maxWidth, fontSize = 23, color = ink) {
    const lines = [];
    let line = '';
    for (const word of value.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && measureText(candidate, { fontSize }).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    for (const [index, value] of lines.entries()) {
      if (measureText(value, { fontSize }).width > maxWidth) {
        throw new Error(`${story.file}: text exceeds its column: ${value}`);
      }
      text(value, x, y + index * fontSize * 1.3, fontSize, color);
    }
    return lines.length * fontSize * 1.3;
  }

  function divider(y) {
    shape({ kind: 'line', x1: margin, x2: width - margin, y1: y, y2: y },
      { stroke: rule, strokeWidth: 1.2 });
  }

  function marker(kind, x, y, color) {
    const paint = { fill: color, stroke: color, strokeWidth: 1, roughness: 0.5 };
    switch (kind) {
      case 'circle':
        shape({ kind: 'circle', cx: x, cy: y, diameter: 9 }, paint);
        break;
      case 'square':
      case 'band':
        shape({ kind: 'rectangle', x: x - 5, y: y - 5, width: 10, height: 10 }, paint);
        break;
      case 'triangle':
        shape({ kind: 'polygon', points: [[x, y - 7], [x + 6, y + 5], [x - 6, y + 5]] }, paint);
        break;
      case 'diamond':
        shape({ kind: 'polygon', points: [[x, y - 7], [x + 6, y], [x, y + 7], [x - 6, y]] }, paint);
        break;
      case 'line':
      case 'dashed':
      case 'dotted':
        shape({ kind: 'line', x1: x - 8, x2: x + 8, y1: y, y2: y },
          { stroke: color, strokeWidth: 2, strokeLineDash: { dashed: [6, 3], dotted: [2, 3] }[kind] });
        break;
      default:
        throw new Error(`Unknown legend marker: ${kind}`);
    }
  }

  function chart(spec, x, y, availableWidth, maxHeight = Infinity) {
    const layout = layoutChart({ ...spec, seed: 7 });
    for (const label of layout.labels) {
      if (measureText(label, { fontSize: spec.fontSize ?? 12 }).missing.length) {
        throw new Error(`${story.file}: chart label needs a fallback font: ${label}`);
      }
    }
    labels.push(...layout.labels);
    const scale = Math.min(availableWidth / layout.width, maxHeight / layout.height);
    const left = x + (availableWidth - layout.width * scale) / 2;
    body.push(svgElement('g', { transform: `translate(${left} ${y}) scale(${scale})` },
      toSvgChart(layout, { idPrefix: `campaign-${story.file}-${body.length}` })));
    return layout.height * scale;
  }

  // Brand, headers and page rules use the same core/text renderers as the diagrams.
  shape({ kind: 'polygon', points: [[margin, 61], [margin + 13, 37], [margin + 26, 61]] },
    { fill: '#e8c565', stroke: '#82723b' });
  text('BorrowdaleJS', margin + 37, 35, 26);
  text(story.section, width - margin, 39, 23, muted, 'end');
  divider(82);
  let y = 105;
  y += paragraph(story.headline, margin, y, contentWidth, 49) + 12;
  y += paragraph(story.detail, margin, y, contentWidth, 25, muted) + 29;
  divider(y);
  y += 20;

  // The sunburst is round, so it takes a square beside the key rather than the full width.
  const chartWidth = 600;
  const asideX = margin + chartWidth + 35;
  const asideWidth = width - margin - asideX;
  let chartY = y;
  chartY += paragraph(story.top, margin, chartY, chartWidth, 29) + 4;
  chartY += paragraph(story.unit, margin, chartY, chartWidth, 20, muted) + 10;
  chartY += chart(primary, margin, chartY, chartWidth, 600);

  let asideY = y + 18;
  asideY += paragraph(story.key, asideX, asideY, asideWidth, 22) + 12;
  for (const [kind, name, value, color] of story.entries) {
    marker(kind, asideX + 8, asideY + 13, color);
    const valueWidth = measureText(value, { fontSize: 21 }).width;
    const labelHeight = paragraph(name, asideX + 25, asideY, asideWidth - valueWidth - 39, 21);
    text(value, width - margin, asideY, 21, ink, 'end');
    asideY += Math.max(31, labelHeight + 5);
  }
  asideY += 18;
  asideY += paragraph(story.note, asideX, asideY, asideWidth, 22, muted);
  y = Math.max(chartY, asideY) + 25;
  divider(y);
  y += 20;
  y += paragraph(story.bottom, margin, y, contentWidth, 29) + 4;
  y += paragraph(story.bottomUnit, margin, y, contentWidth, 20, muted) + 9;
  y += chart(companion, margin, y, contentWidth, 310);

  y += 16;
  y += paragraph(story.foot, margin, y, contentWidth, 20, muted) + 22;
  divider(y);
  y += 17;
  const creditHeight = paragraph(story.credit, margin, y, 820, 18, muted);
  const dateHeight = paragraph(story.label, 920, y, 232, 18, muted);
  const height = Math.ceil(y + Math.max(creditHeight, dateHeight) + 26);
  const background = toSvgSketch(sketch({ kind: 'rectangle', x: 0, y: 0, width, height },
    { fill: paper, fillStyle: 'solid', stroke: 'none', roughness: 0 }));
  const svg = toSvgDocument({
    width,
    height,
    defs: [svgElement('style', {}, fontFaceCss(excalifontFiles, labels))],
    body: [svgElement('title', {}, escapeAttribute(story.headline)), background, ...body],
  });
  return { svg, width, height };
}
