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

  function bracket(spec, top) {
    const stride = 285;
    const boxWidth = 238;
    const rowHeight = 93;
    const champion = spec.rounds.at(-1).ties[0][0][0];
    const columnX = round => margin + round * stride;
    const centerY = (round, tie) => top + 39 + rowHeight * (tie + 0.5) * 2 ** round;

    for (const [round, stage] of spec.rounds.entries()) {
      text(stage.name, columnX(round), top, 24);
      for (const [tie, teams] of stage.ties.entries()) {
        const x = columnX(round);
        const y = centerY(round, tie);
        const highlighted = teams[0][0] === champion;
        if (round < spec.rounds.length - 1) {
          const next = columnX(round + 1);
          const middle = (x + boxWidth + next) / 2;
          const target = centerY(round + 1, Math.floor(tie / 2));
          shape({ kind: 'linearPath', points: [[x + boxWidth, y], [middle, y], [middle, target], [next, target]] },
            { stroke: highlighted ? '#277c60' : '#a7b2a7', strokeWidth: highlighted ? 3 : 1.5 });
        }
        shape({ kind: 'rectangle', x, y: y - 34, width: boxWidth, height: 68 },
          { fill: highlighted ? '#e1eddd' : '#fffdf5', stroke: highlighted ? '#438567' : '#bac6b9' });
        teams.forEach(([team, score, penalties], teamIndex) => {
          const rowY = y - 26 + teamIndex * 29;
          const scoreLabel = penalties === undefined ? String(score) : `${score} (${penalties})`;
          const nameWidth = measureText(team, { fontSize: 21 }).width;
          const scoreWidth = measureText(scoreLabel, { fontSize: 20 }).width;
          if (nameWidth + scoreWidth + 28 > boxWidth) throw new Error(`Bracket row too wide: ${team}`);
          text(team, x + 10, rowY, 21, teamIndex === 0 ? ink : muted);
          text(scoreLabel, x + boxWidth - 9, rowY, 20, ink, 'end');
        });
      }
    }
    return 39 + rowHeight * spec.rounds[0].ties.length;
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

  y += bracket(primary, y);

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
