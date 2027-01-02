// The spec of a figure of several charts: its panels, their insets, and the finished drawings that the caller lays out.
import type { SketchStyle } from '@borrowdale/core';
import type { ChartLayout, ChartSpec, LayoutChartOptions } from './types.js';

/** A panel's place in the grid, and what stands on it. */
interface PanelPlace {
  /** The column it starts in, counted from 0. Defaults to 0. */
  column?: number | undefined;
  /** The row it starts in, counted from 0. Defaults to 0. */
  row?: number | undefined;
  /** How many columns it takes. Defaults to 1. */
  columnSpan?: number | undefined;
  /** How many rows it takes. Defaults to 1. */
  rowSpan?: number | undefined;
  /** Charts and finished drawings on its plot, or on its whole box where it has none, as a pie or a surface, each over those before it. */
  insets?: readonly InsetSpec[] | undefined;
}

/** A chart that is part of a figure: a chart's own fields. The figure sets the size, seed and font size of all of them. */
interface ChartInFigure extends Pick<ChartSpec, 'axes' | 'view' | 'annotations' | 'colorAxis' | 'series'> {
  /** Written above its plot, in the size of its labels, and cut short to its width. */
  title?: string | undefined;
  /** `none` keeps its names out of the figure's legend, unless another panel lists them; its colour scale stays in it. Its names are listed by default. */
  legend?: 'none' | undefined;
  /** As a chart's `style`, over the figure's. */
  style?: SketchStyle | undefined;
  /** Only a finished drawing has a name. */
  drawing?: undefined;
}

/** A finished drawing that is part of a figure, such as a map. It brings its own legend, colours and style, so that no field of a chart but the title goes beside it. */
interface DrawingInFigure extends Partial<Record<Exclude<keyof ChartInFigure, 'title' | 'drawing'>, undefined>> {
  /** Its name in the `drawings` of `layoutPanels`, whose function draws it. Each drawing stands in one place of a figure. */
  drawing: string;
  /** Written above it, in the size of the figure's labels, and cut short to its width. */
  title?: string | undefined;
}

/**
 * Where an inset stands: the room kept free on each side of it, as a share of the width or the height of what it stands
 * on, as CSS means its `inset`. Each is 0 to 1 and defaults to 0.03, and opposite sides must add up to less than 1. Two
 * of them put it in a corner: `{ right: 0.6, bottom: 0.5 }` is at the top left.
 */
interface InsetPlace {
  left?: number | undefined;
  right?: number | undefined;
  top?: number | undefined;
  bottom?: number | undefined;
  /**
   * Whether it may hide marks, labels and annotations: `refuse` makes that an error, and `hide` allows it. Gridlines, the
   * lines of axes, and annotations across the whole plot do not count: they run on beside it, unless it is as wide or as
   * high as the plot. Defaults to `refuse` over a chart, and to `hide` over a finished drawing, whose data the figure cannot
   * tell from the rest of it: there `refuse` finds marks and texts only.
   */
  covered?: 'refuse' | 'hide' | undefined;
}

/**
 * A chart or a finished drawing on the plot of a panel, on a white plate. Its x and y scales are its own, whatever its
 * figure shares. Its names have the colours that they have in the panels, and it has no insets itself.
 */
export type InsetSpec = InsetPlace & (ChartInFigure | DrawingInFigure);

/** One chart of a figure: a chart's own fields, and its place in the grid. */
export interface PanelSpec extends ChartInFigure, PanelPlace {}

/** A finished drawing in the grid of a figure, in the room that a chart there has for its plot. */
export interface DrawingPanelSpec extends DrawingInFigure, PanelPlace {}

/**
 * A figure of 1 to 100 charts and finished drawings in a grid, those in insets counted, as plain data that can come from
 * JSON. The plots of a column start and end at the same x, and those of a row at the same y, whatever room their labels
 * need.
 */
export interface PanelsSpec extends Pick<ChartSpec, 'width' | 'height' | 'title' | 'seed' | 'fontSize' | 'legend' | 'style'> {
  /** How the width left for the plots is divided between the columns: 1 to 100 numbers, each 0.000001 to 1,000,000. Defaults to equal shares, for as many columns as the panels use. */
  columns?: readonly number[] | undefined;
  /** How the height left for the plots is divided between the rows, as `columns` divides the width. Defaults to equal shares, for as many rows as the panels use. */
  rows?: readonly number[] | undefined;
  /** The room between two panels, in user units, 0 to 1,000. Defaults to 12. */
  gap?: number | undefined;
  /**
   * Which panels show one scale, over the data of all of them: those that take the same columns for `x`
   * (`column`) or the same rows for `y` (`row`), or `all`. Of the panels that show an axis in the same columns only the
   * lowest has the labels of `x`, and of those in the same rows only the leftmost has those of `y`. `color` gives all
   * panels with series coloured by value one scale, shown once in the legend. Without `share` every panel has scales
   * of its own.
   */
  share?: { x?: 'column' | 'all' | undefined; y?: 'row' | 'all' | undefined; color?: 'all' | undefined } | undefined;
  panels: readonly (PanelSpec | DrawingPanelSpec)[];
}

/** What `layoutPanels` asks of a finished drawing. All four are fields of a chart's and of a map's spec, and stay the only ones. */
export interface DrawingBox {
  /** In user units, with the padding that every chart and map keeps at its edges. */
  width: number;
  height: number;
  /** The figure's. */
  fontSize: number;
  /** From the figure's `seed` and the place of the drawing, so that no two parts of a figure wobble alike. */
  seed: number;
}

/** Lays out a finished drawing of the size it is asked for, in the font of the figure, as `(box) => layoutMap({ ...map, ...box })` does. */
export type PanelDrawing = (box: DrawingBox) => ChartLayout;

/** As for a chart, and the finished drawings of a figure. */
export interface LayoutPanelsOptions extends LayoutChartOptions {
  /** The finished drawings that the spec names. Each function is called once, when the size of its place is known. */
  drawings?: ReadonlyMap<string, PanelDrawing> | undefined;
}
