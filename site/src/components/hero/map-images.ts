// Ready-made stills of the 3D map. Each screen shape has its own camera angle.
export type Theme = "light" | "dark";
export type Day = "flood" | "dry";

export const views = [
  { name: "tall", media: "(max-aspect-ratio: 3/5)", widths: [640, 828], sizes: "max(100vw, 47vh)" },
  { name: "mid", media: "(max-aspect-ratio: 1/1)", widths: [828, 1536], sizes: "max(100vw, 75vh)" },
  { name: "wide", media: "(min-aspect-ratio: 1/1)", widths: [1280, 1920, 2560], sizes: "max(100vw, 178vh)" },
] as const;

export const srcSet = (view: (typeof views)[number], theme: Theme, day: Day, type: "avif" | "webp") =>
  view.widths.map((w) => `/map/${view.name}-${theme}-${day}-${w}.${type} ${w}w`).join(", ");

// Runs before the first paint: picks the saved or system theme, then starts
// loading the one map picture this screen needs.
// With motion allowed it also marks the page for the opening: the full one on desktop
// (starting on dry land, so the dry picture loads too), words only on phones and tablets.
const preload = (["light", "dark"] as const).map((theme) =>
  views.map((v) => [v.media, srcSet(v, theme, "flood", "avif"), v.sizes, srcSet(v, theme, "dry", "avif")]),
);
export const themeScript = `(function(d){var t;try{t=localStorage.getItem("theme")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.documentElement.dataset.theme=t;var m=!matchMedia("(prefers-reduced-motion: reduce)").matches,f=m&&matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1024px) and (min-aspect-ratio: 1/1)").matches;if(m)d.documentElement.dataset.intro=f?"full":"text";var p=${JSON.stringify(preload)}[t==="dark"?1:0];function k(s,z){var l=d.createElement("link");l.rel="preload";l.as="image";l.type="image/avif";l.setAttribute("imagesrcset",s);l.setAttribute("imagesizes",z);l.setAttribute("fetchpriority","high");d.head.appendChild(l)}for(var i=0;i<p.length;i++)if(matchMedia(p[i][0]).matches){if(f)k(p[i][3],p[i][2]);k(p[i][1],p[i][2]);break}})(document)`;