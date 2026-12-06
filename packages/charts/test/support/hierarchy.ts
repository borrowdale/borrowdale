// Trees and helpers the hierarchy tests share.
import { layoutChart, type ChartSpec } from '@borrowdale/charts';

/** Two branches of leaves and a leaf: 8 nodes below the root. */
export const TREE = {
  name: 'root',
  children: [
    { name: 'A', children: [{ name: 'A1', value: 30 }, { name: 'A2', value: 22 }, { name: 'A3', value: 31 }] },
    { name: 'B', children: [{ name: 'B1', value: 7 }, { name: 'B2', value: 4 }] },
    { name: 'C', value: 4 },
  ],
};
/** A root and `count` branches of `leaves` leaves each: 1 + `count` × (`leaves` + 1) nodes. */
export const branches = (count: number, leaves: number) => ({
  name: 'root',
  children: Array.from({ length: count }, (_, branch) => ({ name: `b${branch}`, children: Array.from({ length: leaves }, (_, leaf) => ({ name: `leaf ${branch}-${leaf}`, value: 1 })) })),
});
/** A root, one branch, and `count` leaves below it: `count` + 2 nodes, all in the branch's paint. */
export const many = (count: number) => ({ name: 'root', children: [{ name: 'branch', children: Array.from({ length: count }, (_, i) => ({ name: `n${i}`, value: 1 })) }] });
/** Every text drawn, in the order first drawn: with no legend, the names written in the marks. */
export const written = (spec: ChartSpec) => layoutChart(spec).labels;
