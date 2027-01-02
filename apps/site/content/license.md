# License & credits

BorrowdaleJS code is licensed under the [MIT License](../../../LICENSE). The bundled Excalifont files have a separate [SIL Open Font License 1.1](../../../packages/text/OFL.txt). The original license texts and third-party notices are the authoritative terms.

## Incorporated code

The drawing engine includes work derived from rough.js, hachure-fill, points-on-curve, points-on-path, path-data-parser and fdlibm. The chart tick logic incorporates work from d3-array, the hierarchy layouts are ported from d3-hierarchy, the Voronoi charts from delaunator, robust-predicates, d3-delaunay, d3-polygon and d3-voronoi-map, the sankey and chord layouts from d3-sankey and d3-chord, the sankey's port laying out parallel sets too, the network layout from d3-force and d3-quadtree, and the edge bundling's curve, the stream graphs' offsets and the bump curve from d3-shape. Where contours cross a grid's cells follows d3-contour, and a field is filled in between its samples, or drawn as a surface, across delaunator's triangles.

- [Drawing engine notices](../../../packages/core/THIRD_PARTY_NOTICES.md)
- [Chart notices](../../../packages/charts/THIRD_PARTY_NOTICES.md)
- [Map notices](../../../packages/geo/THIRD_PARTY_NOTICES.md)

The maps' projections, clipping and graticule are ported from d3-geo, with a running sum from d3-array.

## Excalifont

Excalifont is by Excalidraw, copyright 2024. Excalifont is a trademark of Excalidraw. The font is distributed under SIL OFL 1.1; it is not covered by the project's MIT license.

## Example datasets

The three dashboards use saved snapshots retrieved on 29 October 2026. They retain source URLs and provide data downloads.

- **World Bank:** World Development Indicators, CC BY 4.0. The example uses selected countries and indicators, not a complete global dataset. [Dataset source](https://datacatalog.worldbank.org/infrastructure-data/search/dataset/0037712/world-development-indicators).
- **NASA GISS:** GISTEMP v4 global land–ocean temperature anomalies. The source states no data licence; it asks for credit to NASA's Goddard Institute for Space Studies (or NASA GISS/GISTEMP) and for citations of the GISTEMP page, with its access date, and of [Lenssen et al. (2024)](https://doi.org/10.1029/2023JD040179). The gallery's close-up of global temperature draws the annual values of the same snapshot. [Dataset source](https://data.giss.nasa.gov/gistemp/).
- **USGS:** M4.5+ 30-day earthquake feed, USGS-produced public-domain data. [Feed documentation](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php).

The gallery's contour map, surface and spikes draw the fells around Borrowdale.

- **NOAA ETOPO 2022:** the heights of the land and sea floor by NOAA's National Centers for Environmental Information, on a 15 arc-second grid, CC0 1.0. The contour map and the surface use every second row and every fourth column of it between 54.35° and 54.70° north and 3.45° and 2.86° west, rounded to whole metres, and the spikes every fourth of those rows and columns. [Dataset source](https://doi.org/10.25921/fd45-gt74).

The gallery's wind barbs draw a low passing Boston in December 2026.

- **NOAA National Data Buoy Center:** the wind and sea-level pressure measured by buoy 44013, off Boston, every third hour from 06:00 UTC on 16 December to 06:00 UTC on 18 December 2026, in the public domain. The values were retrieved on 22 December 2026, when they had passed the center's automated checks only. [Station page](https://www.ndbc.noaa.gov/station_page.php?station=44013).

The gallery's parallel sets example counts the Titanic's passengers and crew.

- **British Wreck Commissioner's inquiry, 1912:** the people saved, and on board, by class, sex and age, from the report's "Numbers saved". The report was published in 1912, and Project Gutenberg distributes its reprint as public domain in the United States. The example uses its counts and leaves out the combinations with nobody in them. [Report, as reprinted in US Senate Document No. 933](https://www.gutenberg.org/ebooks/39415).

The country map of `@borrowdale/geo`, which the gallery's world maps draw, is made with Natural Earth.

- **Natural Earth:** 1:110m countries, version 5.1.2, in the public domain. The map follows Natural Earth in drawing countries by who controls them, with one change: Crimea belongs to Ukraine. [Terms of use](https://www.naturalearthdata.com/about/terms-of-use/).

The gallery's maps of life expectancy, of life expectancy and GDP per person, of people, of ages, of cities, of earthquakes, of the shortest ways between cities and of flights between them show the countries of the bundled map, and so do its map beside bars and its chart with a globe.

- **World Bank:** life expectancy at birth in 2024 (SP.DYN.LE00.IN), World Development Indicators, retrieved on 23 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map of life expectancy uses the 170 countries and territories it has a shape and a value for, rounded to one decimal, and the map beside bars seven of them. The chart with a globe draws the values of Brazil from 2010 to 2024, retrieved on 29 October 2026. [Dataset source](https://datacatalog.worldbank.org/infrastructure-data/search/dataset/0037712/world-development-indicators).
- **World Bank:** GDP per capita in 2024, in current US dollars (NY.GDP.PCAP.CD), World Development Indicators, retrieved on 24 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map uses the 163 countries and territories it has a shape and both values for, rounded to whole dollars. [Dataset source](https://datacatalog.worldbank.org/infrastructure-data/search/dataset/0037712/world-development-indicators).
- **World Bank:** total population in 2025 (SP.POP.TOTL), World Development Indicators, retrieved on 15 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map of Europe by people uses the 56 countries and territories in view that have a shape and a value, and that of people by country all 170. [Dataset source](https://datacatalog.worldbank.org/infrastructure-data/search/dataset/0037712/world-development-indicators).
- **World Bank:** people under 15 and of 65 or over in 2025, in percent (SP.POP.0014.TO.ZS, SP.POP.65UP.TO.ZS), World Development Indicators, retrieved on 26 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map of ages uses 36 countries, rounded to one decimal; the people between those ages are the rest. [Dataset source](https://datacatalog.worldbank.org/infrastructure-data/search/dataset/0037712/world-development-indicators).
- **GeoNames:** the places of a million people or more on the map of cities in and around Europe, with their people and their coordinates, and the coordinates of the eight cities on the two maps of the shortest ways between them and on that of flights, whose delays are invented, rounded to two decimals, retrieved on 15 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Places that GeoNames lists as sections of a city are left out. [Data](https://download.geonames.org/export/dump/).
- **USGS:** the 737 earthquakes of magnitude 4.5 or more from 29 September to 29 October 2026 on the maps of hexagons and of density, and the 210 of them of magnitude 5 or more on the map of earthquakes, from the M4.5+ 30-day feed, retrieved on 29 October 2026, USGS-produced public-domain data. [Feed documentation](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php).

## Data stories

Each data story's page names its source and method, and its source archive includes them.

- **Palmer Station LTER:** penguin measurements by Kristen Gorman and Palmer Station LTER, distributed as palmerpenguins by Horst, Hill and Gorman, CC0. The gallery's parallel coordinates, density contours, scatter and means, histograms along the edges and scatterplot matrix examples draw them too. The histograms and the scatter between them show every second bird of each species, and the matrix every eighth. [Dataset source](https://allisonhorst.github.io/palmerpenguins/).
- **U.S. Energy Information Administration:** domestic crude oil first purchase prices and retail sales of electricity. EIA permits reuse with attribution. [Reuse policy](https://www.eia.gov/about/copyrights_reuse.php).
- **SunCalc:** daylight estimates calculated with SunCalc 1.9.0, whose code has a BSD licence. The site contains calculated values, not SunCalc's code. [Source and licence](https://github.com/mourner/suncalc/tree/v1.9.0).
- **IANA Time Zone Database:** civil time rules, in the public domain. [Time zone data](https://www.iana.org/time-zones).
- **World Bank:** total population of every economy in 2025 (SP.POP.TOTL) and the economies' regions, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Terms of use](https://datacatalog.worldbank.org/public-licenses).
- **GeoNames:** the population and time zone of each place of 500 or more people, used to split a country between its time zones, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Data](https://download.geonames.org/export/dump/).
- **NASA:** Apollo by the Numbers, Apollo 11 Timeline. [Event table](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm).
- **OpenFootball:** match records for the 2022 World Cup, the 2023/24 Champions League and the Premier League from 1992/93 to 2025/26, CC0 1.0. [Project](https://github.com/openfootball).

BorrowdaleJS's code license does not replace the licenses or attribution requirements of those sources. References to third-party projects and data do not imply endorsement.
