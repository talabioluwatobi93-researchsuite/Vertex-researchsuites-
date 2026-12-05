export type ManualVideo = { title: string; url: string };

const BASE = "https://lypwjpqtyeppf1sc.public.blob.vercel-storage.com/";

export const MANUAL_VIDEOS: Record<string, ManualVideo[]> = {
  proposals: [
    { title: "Part 1", url: BASE + "VN20261203_013109.mp4" },
    { title: "Part 2", url: BASE + "VN20261203_012455.mp4" },
  ],
  "data-cleaning": [
    { title: "Part 1", url: BASE + "VN20261203_014116.mp4" },
  ],
  "pilot-study": [
    { title: "Part 1", url: BASE + "VN20261203_014719.mp4" },
  ],
  "report-restyle": [
    { title: "Part 1", url: BASE + "VN20261203_015352.mp4" },
  ],
  "quantitative-analysis": [
    { title: "Part 1", url: BASE + "Screen_Recording_20261204_003915.mp4" },
    { title: "Part 2", url: BASE + "Screen_Recording_20261204_004801.mp4" },
    { title: "Part 3", url: BASE + "Screen_Recording_20261204_005139.mp4" },
    { title: "Part 4", url: BASE + "VN20261204_012932.mp4" },
  ],
};
