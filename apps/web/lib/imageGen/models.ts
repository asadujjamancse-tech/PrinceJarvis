/** Image generation model list — no Node.js deps, safe to import in client components. */

export const IMAGE_MODELS = [
  { id: "stable_diffusion",               name: "Stable Diffusion 1.5"    },
  { id: "Deliberate",                      name: "Deliberate"               },
  { id: "Dreamshaper",                     name: "Dreamshaper"              },
  { id: "AbsoluteReality",                 name: "Absolute Reality"         },
  { id: "AlbedoBase XL (SDXL)",            name: "AlbedoBase XL"            },
  { id: "ICBINP - I Can't Believe It's Not Photography", name: "Photorealistic" },
] as const;

// Keep alias for any existing imports
export const POLLINATIONS_MODELS = IMAGE_MODELS;

export type ImageModel = (typeof IMAGE_MODELS)[number]["id"];
export type PollinationsModel = ImageModel; // alias
