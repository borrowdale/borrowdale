// The page of the Vite project: use.ts with a real document and a real canvas.
import { loadFont } from '@borrowdale/text';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';
import { use } from './use.ts';

await loadFont(document.fonts, excalifontFiles);
const context = Object.assign(document.createElement('canvas'), { width: 320, height: 200 }).getContext('2d')!;
const drawn = use(document, context);
const inked = context.getImageData(0, 0, 320, 200).data.filter((value, i) => i % 4 === 3 && value > 0).length;
Object.assign(window, { drawn: { ...drawn, 'pixels inked by drawChart': inked } });
