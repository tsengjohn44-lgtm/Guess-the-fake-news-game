// Vite replaces import.meta.env.MODE at build time ("production", or "mock" with `vite build --mode mock`).
// Interfaces are needed here: they merge with the global ImportMeta.
interface ImportMetaEnv {
  readonly MODE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
