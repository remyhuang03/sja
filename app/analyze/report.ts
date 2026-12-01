export type ImageSettings = {
  mode: "top12" | "top24" | "classic" | "summary";
  order: "desc" | "asc" | "none";
  theme: "dark" | "light";
  details?: "basic" | "extended";
};

export const defaultImageSettings: ImageSettings = {
  mode: "top12",
  order: "desc",
  theme: "light",
  details: "basic",
};

export type ProjectReport = {
  core_version: string;
  file_size: number;
  sprite_count: number;
  costume_count: number;
  sound_count: number;
  valid_paragraph_count: number;
  total_paragraph_count: number;
  valid_block_count: number;
  total_block_count: number;
  category_count: Record<string, number>;
  format?: string;
  extensions?: string[];
  extension_count?: number;
  extra_asset_count?: number;
};

export type ReportCategory = { label: string; color: string };

export type Analysis = {
  fileName: string;
  file?: File;
  saveToken?: string;
  cloudID?: string;
  report: ProjectReport;
  imageURL: string;
  categories: Record<string, ReportCategory>;
};

export const formatNames: Readonly<Record<string, string>> = {
  scratch3: "Scratch 3",
  gandi: "CCW Gandi IDE",
  ccw: "CCW",
  turbowarp: "TurboWarp",
  penguinmod: "PenguinMod",
  kitten: "Kitten",
  kitten4: "Kitten 4",
  "kitten-n": "Kitten N",
};
