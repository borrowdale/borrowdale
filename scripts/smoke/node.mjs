// Runs use.ts, or what TypeScript made of it, in Node.js.
// Usage: node node.mjs HAPPY_DOM PROGRAM   (install-packed.mjs runs it in a project it has made)
//
// Node.js has no document, no canvas and no Path2D. The document is happy-dom's. The canvas is a stand-in
// that counts what is called on it: the page in the browser shows what a real one draws.
const [happyDom, program] = process.argv.slice(2);
const { Window } = await import(happyDom);
const { use } = await import(program);

globalThis.Path2D = class {};
let calls = 0;
const known = { measureText: (text) => ({ width: text.length }) };
const canvas = new Proxy(known, { get: (target, name) => target[name] ?? (() => void (calls += 1)) });
const drawn = use(new Window().document, canvas);
console.log(JSON.stringify({ ...drawn, 'calls of drawChart on the canvas': calls }));
