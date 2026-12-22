import type { ChartExample } from './chart-examples';
import type { Story, StoryChart } from './stories/shared';
import { penguinMeasurements } from './stories/penguin-measurements';
import { oilPriceChange } from './stories/oil-price-change';
import { christmasDaylight } from './stories/christmas-daylight';
import { boxingDayTree } from './stories/boxing-day-tree';
import { newYearMidnights } from './stories/new-year-midnights';
import { virginiaElectricity } from './stories/virginia-electricity';
import { apollo11Timeline } from './stories/apollo-11-timeline';
import { argentinaFrance2022 } from './stories/argentina-france-2022';
import { championsLeagueBracket } from './stories/champions-league-bracket';

export type { Story, StoryChart, StoryTable, StoryView } from './stories/shared';

/** The data stories, in the order the examples page lists them. */
export const stories: readonly Story[] = [
  penguinMeasurements,
  oilPriceChange,
  christmasDaylight,
  boxingDayTree,
  newYearMidnights,
  virginiaElectricity,
  apollo11Timeline,
  argentinaFrance2022,
  championsLeagueBracket,
];
export const storyPath = (story: Story) => `/examples/stories/${story.slug}/`;
export const findStory = (path: string) => stories.find((s) => storyPath(s) === path);
/** Every chart the story pages draw, once each: a figure's chart may also be one of its other views. */
export const storyCharts: readonly StoryChart[] = [
  ...new Set(stories.flatMap((s) => [...s.charts, ...(s.view?.options.map((o) => o.chart) ?? [])])),
];
if (new Set(storyCharts.map((c) => c.name)).size !== storyCharts.length)
  throw new Error('Two story charts share a name, so the playground could open the wrong one.');
/** The story charts, for the playground. */
export const storyExamples: ChartExample[] = storyCharts.map(({ name, spec }) => ({ name, spec }));
