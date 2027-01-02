import { appendResources, clipAttributes, resourceSvg, svgResources, type SvgResources } from './svg-resources.js';
import { paintedSketch } from './gradients.js';
import { appendSketch, drawSketch, escapeAttribute, svgElement, toSvgSketch } from '@borrowdale/core';
import { ownOptions } from '@borrowdale/core/internal';
import { appendText, drawText, fontFaceCss, toSvgText, type FontFiles } from '@borrowdale/text';
import { imageAttributes, resolveImages, type ChartImage, type ChartRenderOptions } from './images.js';
import { unknownNode } from './nodes.js';
import { show } from './read.js';
import type { ChartLayout, ChartNode } from './types.js';

const RENDER_OPTIONS: Record<keyof ChartRenderOptions, true> = { idPrefix: true, images: true };
const SVG_OPTIONS: Record<keyof SvgChartOptions, true> = { ...RENDER_OPTIONS, fontFiles: true };

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface SvgChartOptions extends ChartRenderOptions {
  /**
   * The files of the font the chart was laid out with. The SVG then embeds the ones its labels
   * need, so it shows them in that font wherever it is opened. Without them the font must reach
   * the viewer some other way, or labels fall back to another font and no longer fit their space.
   */
  fontFiles?: FontFiles | undefined;
}

/** Renders a chart as a complete `<svg>` document string. Needs no DOM. */
export function toSvgChart(layout: ChartLayout, options: SvgChartOptions = {}): string {
  const checked = ownOptions(options, SVG_OPTIONS);
  // The family is read once, and the files embedded under the family that was compared.
  const fontFiles = checked.fontFiles && { family: checked.fontFiles.family, files: checked.fontFiles.files };
  const images = resolveImages(layout.nodes, checked);
  const resources = svgResources(layout.nodes, images, checked);
  if (fontFiles !== undefined && fontFiles.family !== layout.family) {
    throw new Error(`Font files are for ${show(fontFiles.family)}, but the chart was laid out in ${show(layout.family)}`);
  }
  const title = layout.title === undefined ? '' : svgElement('title', {}, escapeAttribute(layout.title));
  // The rules hold no caller text, so they are safe as markup.
  const fonts = fontFiles ? svgElement('defs', {}, svgElement('style', {}, fontFaceCss(fontFiles, layout.labels))) : '';
  return svgElement(
    'svg',
    {
      xmlns: SVG_NS,
      width: layout.width,
      height: layout.height,
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: 'img',
    },
    `${title}${fonts}${resourceSvg(resources, images)}${layout.nodes.map((node) => nodeToSvg(node, resources)).join('')}`,
  );
}

function nodeToSvg(node: ChartNode, resources: SvgResources): string {
  switch (node.kind) {
    case 'gradient':
      return toSvgSketch(paintedSketch(node, resources.gradients.get(node)!));
    case 'image':
      return svgElement('use', imageAttributes(node, resources.images));
    case 'sketch':
      return toSvgSketch(node.sketch);
    case 'text':
      return toSvgText(node.text, { fill: node.fill });
    case 'mark': {
      const title = svgElement('title', {}, escapeAttribute(node.title));
      return svgElement('g', {}, `${title}${node.nodes.map((child) => nodeToSvg(child, resources)).join('')}`);
    }
    case 'clip':
      return svgElement('g', clipAttributes(node, resources),
        node.nodes.map((child) => nodeToSvg(child, resources)).join(''));
    case 'group':
      return svgElement('g', { transform: moved(node) }, node.nodes.map((child) => nodeToSvg(child, resources)).join(''));
    default:
      return unknownNode(node);
  }
}

/** The transform that moves a group's nodes, in either SVG output. */
function moved({ x, y }: Extract<ChartNode, { kind: 'group' }>): string {
  return `translate(${x} ${y})`;
}

/**
 * Builds the chart as an `<svg>` element, appends it to `parent` and returns it. The font must reach
 * the page, for example through `loadFont` or `fontFaceCss`.
 */
export function appendChart(parent: Element, layout: ChartLayout, options: ChartRenderOptions = {}): SVGSVGElement {
  const checked = ownOptions(options, RENDER_OPTIONS);
  const images = resolveImages(layout.nodes, checked);
  const document = parent.ownerDocument;
  const resources = svgResources(layout.nodes, images, checked, parent);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(layout.width));
  svg.setAttribute('height', String(layout.height));
  svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
  svg.setAttribute('role', 'img');
  if (layout.title !== undefined) {
    svg.appendChild(titleElement(document, layout.title));
  }
  appendResources(svg, resources, images);
  appendNodes(svg, layout.nodes, resources);
  parent.appendChild(svg);
  return svg;
}

function appendNodes(parent: Element, nodes: readonly ChartNode[], resources: SvgResources): void {
  for (const node of nodes) {
    switch (node.kind) {
      case 'gradient':
        appendSketch(parent, paintedSketch(node, resources.gradients.get(node)!));
        break;
      case 'image': {
        const element = parent.ownerDocument.createElementNS(SVG_NS, 'use');
        for (const [key, value] of Object.entries(imageAttributes(node, resources.images))) element.setAttribute(key, String(value));
        parent.appendChild(element);
        break;
      }
      case 'sketch':
        appendSketch(parent, node.sketch);
        break;
      case 'text':
        appendText(parent, node.text, { fill: node.fill });
        break;
      case 'mark': {
        const group = parent.ownerDocument.createElementNS(SVG_NS, 'g');
        group.appendChild(titleElement(parent.ownerDocument, node.title));
        appendNodes(group, node.nodes, resources);
        parent.appendChild(group);
        break;
      }
      case 'clip': {
        const group = parent.ownerDocument.createElementNS(SVG_NS, 'g');
        for (const [key, value] of Object.entries(clipAttributes(node, resources))) group.setAttribute(key, value);
        appendNodes(group, node.nodes, resources);
        parent.appendChild(group);
        break;
      }
      case 'group': {
        const group = parent.ownerDocument.createElementNS(SVG_NS, 'g');
        group.setAttribute('transform', moved(node));
        appendNodes(group, node.nodes, resources);
        parent.appendChild(group);
        break;
      }
      default:
        unknownNode(node);
    }
  }
}

function titleElement(document: Document, text: string): SVGTitleElement {
  const title = document.createElementNS(SVG_NS, 'title');
  title.textContent = text;
  return title;
}

/**
 * Draws the chart into a 2D canvas context. A canvas has no tooltips. Throws, as `drawText` does,
 * when the font has not loaded: load it with `loadFont` first. The context's state is restored even
 * if drawing throws; what was already drawn stays.
 */
export function drawChart(context: CanvasRenderingContext2D, layout: ChartLayout, options: ChartRenderOptions = {}): void {
  const checked = ownOptions(options, RENDER_OPTIONS);
  const images = resolveImages(layout.nodes, checked, true);
  drawNodes(context, layout.nodes, images);
}

function drawNodes(context: CanvasRenderingContext2D, nodes: readonly ChartNode[], images: ReadonlyMap<string, ChartImage>): void {
  for (const node of nodes) {
    switch (node.kind) {
      case 'gradient': {
        const gradient = context.createLinearGradient(...node.from, ...node.to);
        for (const stop of node.stops) gradient.addColorStop(stop.offset, stop.color);
        drawSketch(context, node.sketch, { fill: gradient, stroke: gradient });
        break;
      }
      case 'image':
        context.drawImage(images.get(node.asset)!.source!, node.x, node.y, node.width, node.height);
        break;
      case 'sketch':
        drawSketch(context, node.sketch);
        break;
      case 'text':
        drawText(context, node.text, { fill: node.fill });
        break;
      case 'mark':
        drawNodes(context, node.nodes, images);
        break;
      case 'clip':
        context.save();
        try {
          context.beginPath();
          context.rect(node.box.x, node.box.y, node.box.width, node.box.height);
          context.clip();
          drawNodes(context, node.nodes, images);
        } finally {
          context.restore();
        }
        break;
      case 'group':
        context.save();
        try {
          context.translate(node.x, node.y);
          drawNodes(context, node.nodes, images);
        } finally {
          context.restore();
        }
        break;
      default:
        unknownNode(node);
    }
  }
}
