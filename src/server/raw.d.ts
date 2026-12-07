// Vite's `?raw` suffix imports a file's text at build time (bank.ts uses it for
// content/puzzles.json). The server tsconfig doesn't load vite/client types, so
// declare the suffix here.
declare module '*?raw' {
  const text: string;
  export default text;
}
