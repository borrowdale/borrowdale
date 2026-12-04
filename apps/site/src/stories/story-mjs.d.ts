// Each story folder's story.mjs holds the figure's text, which the folder's renderer places. The site
// reads the figure's file name, section and headline from it, so the page and the figure agree.
declare module '*/story.mjs' {
  export const story: { readonly file: string; readonly section: string; readonly headline: string };
}
