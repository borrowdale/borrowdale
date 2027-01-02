# Accessibility and limitations

Hand-drawn styling should support the information rather than hide it. Accessibility depends on the application around the chart as well as the generated drawing.

## Make the meaning available

- Give charts descriptive titles and series names.
- Include a written summary of the important result and the units or baseline.
- Provide an accessible data alternative when exact values matter.
- Do not communicate differences through color alone; use labels, patterns and context.
- Keep text legible and check contrast against the background.

SVG output gives each chart a title, and each bar and point a `<title>` with its value. A line, an area, a stream layer or a bump series is titled with its series name only, so give their values alongside the chart. Canvas is a bitmap: provide an accessible name and an equivalent explanation or data view in the surrounding HTML. A tooltip alone is not a keyboard-accessible data alternative.

## Data contracts

Missing values are supported only where documented for the series type. For example, a line can use `null` to create a gap, while radar values must be nonnegative numbers. A heatmap or calendar cell with a `null` value, or a calendar day without one, is drawn as an outline and the legend adds a "no value" swatch, so it never takes the colour of the lowest value. A `null` in the grid of a contour, a raster or a surface is left empty, with no swatch, so say in the text what a gap means. Do not replace missing observations with zero just to draw them.

In a figure of several charts, say in the text what each chart shows and how they belong together, and give a data table for each of them, a chart in an inset and a map among them. The drawing has one accessible name, the figure's title: a chart's own title is drawn, but is not part of that name. Charts whose scales are not shared can make different values look alike: share the scales, or say that they differ.

Cells coloured by value carry their values in colour alone. Turn on `dataLabels` where a heatmap's exact values matter, or give the data alongside the chart.

A word cloud shows a word's group by its colour alone: its words carry no hatching, and the group is named only in each word's tooltip. Some of its colours come close for readers with colour blindness, so where the groups matter, name them in the text or give the data alongside the chart.

Lines are told apart by colour alone, a bump chart's and parallel coordinates' included, and the palette has seven colours, so an eighth line repeats the first's colour. Give each line past the seventh its own `color`, or a `symbol` that tells it apart where the series takes one, or a dash through its `style.strokeLineDash`, which dashes its legend line too. A bump chart drawn with `display: 'area'` has hatched bands, as areas do, and from the eighth series on their hatching takes a new angle.

The rows of parallel coordinates are opaque, so later rows can hide earlier ones. Parallel sets hatch their ribbons, but a ribbon too thin to show its hatching shows its colour alone, at least a stroke wide however small its count: its tooltip gives the count. The labels of a parallel chart's axes after the first sit on white plates, which hide the lines and ribbons beneath them. Where you give the rows in a table beside the chart, say how they add up: a bar's count is the sum of the rows of its category, and a ribbon's the sum of the rows that share its categories.

Contours and rasters show their values by colour alone, though a filled contour outlines each band. Contour lines coloured by value lie on the white page, where the palest colours of a scheme fall far below a 3:1 contrast: draw the field filled, or give the colour axis `stops` that are all dark enough. A raster's tooltips give its values without their places. Set `dataLabels` on a contour series to write its levels on their lines, or draw labelled contour lines over a raster. A table of a large grid's values is long: summarise the field in the text. The lines of a `density2d` display name their share of the peak density in their tooltips only, and take no `dataLabels`: say in the text which shares are drawn.

A surface can hide a part of itself, whichever side it is looked at from, and its heights are hard to read off: the rules to judge them against are on the walls behind it. Each cell's tooltip gives its values and its place, but a hidden cell cannot be pointed at. So give the values in a table or draw a contour or a raster of the same data beside it, and say in the text what the shape shows. A surface with a `color` tells heights by its lines alone. The contours on the floor of any other are coloured by value on the white page, where the palest disappear, as those of a contour chart do.

Arrows and spikes show a length by their size, with no scale beside them, and a wind barb by strokes that only readers of weather maps know. Their tooltips give each length and direction in figures. Say in the text how long the longest is, and what a barb stands for, and give the figures beside the chart where they matter: the packages make no table of a chart's data. The names of a `polygon` series' shapes are in its tooltips only, and its shapes all look alike: put those that differ in kind in series of their own, which the legend names, or write names over them with `label` annotations.

A map names its regions in their tooltips, and with `labels: 'name'`, which a plan has by default, on the map too, but only where a name fits: on a world map most countries are too small. So say which regions matter in the text around it. Without `series`, its land is one colour, and its outlines carry its meaning. A `choropleth` shows its values by colour and in tooltips: write them with `labels: 'value'` where they fit, and give them in a table beside the map. That matters more for a `bivariate` series: its nine default colours stay apart in the common forms of colour blindness, but each has to be looked up in the legend's square. A `cartogram` shows a value by area, which readers judge less well than length, and draws its smallest regions as specks or not at all: their tooltips and a table hold the figures. A region with no value is hatched in grey, and the legend adds a "no value" swatch; a `cartogram` leaves one without a size blank. Groups of regions are told apart by their colour, and named in their tooltips and in the legend, which a map with one group leaves out unless `legend` is set.

Bubbles and spikes on a map show a size by area and by height, against round sizes in the legend, and dots only where something is. Where many lie close together some are hidden, with their tooltips, and names are written only where they fit. Give the places and their figures in a table beside the map. More than three parts are hard to compare in a small pie, and their shares are in tooltips alone. A flow on a map shows a size by its width, against round sizes in the legend, and its direction by an arrowhead, which a route has only with `links: 'arrow'`. Where many lines cross, some hide others: list where each starts and ends, with its figures, in a table beside the map too. Hexagons and density tell how many places lie where by colour alone, with the figures in tooltips: say in the text where most of them lie.

Stacked areas, areas on a stream baseline, bump charts' bands and parallel sets' counts require nonnegative values. Chart families have specific axis requirements and cannot all be mixed together. Consult the [chart reference](../../../packages/charts/README.md) before composing series.

## Scope and verification

The packages are early-development software. React, SVG wrapper and custom-element packages listed as planned in the repository README are not shipped APIs.

The repository's parity tests compare Node and Chromium. Both use V8; passing those tests does not establish equivalent behavior in every browser engine. Test your own target browsers, assistive technologies and data volumes.

The playground is a synchronous example editor, not a full bundler or application framework. Full dashboards and data stories use saved data snapshots, with attribution and dates shown on each example.
