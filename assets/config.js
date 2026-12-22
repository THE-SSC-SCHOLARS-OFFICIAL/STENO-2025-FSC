/* ===== SSC Steno 2025 HUB settings ===== */
window.HUB_CONFIG = {
  brand: "THE SSC SCHOLARS OFFICIAL",
  year: "2026",

  /* data/index.js + data/mocks/<code>.js + data/chap/<code>.js are made by tools/build_data.py.
     Change dataVersion (1 -> 2 -> 3) whenever you rebuild the data, so browsers drop the old cached copy. */
  dataDir: "data",
  dataVersion: "1",

  /* Timing, marking and section order come from the JSON itself. These are only fall-backs. */
  defaults: { correct: 1, negative: 0.25, sectionSeconds: 900 },

  /* subject keys used everywhere (sectionals + chapterwise subjects) */
  sections: {
    REASONING: { name: "Reasoning",             short: "Reasoning", letter: "R", sub: "Verbal and analytical reasoning, coding-decoding, series" },
    GK:        { name: "General Awareness",     short: "GK",        letter: "G", sub: "GK, current affairs, static awareness and science" },
    MATH:      { name: "Quantitative Aptitude", short: "Maths",     letter: "M", sub: "Arithmetic, algebra, geometry and data interpretation" },
    ENGLISH:   { name: "English",               short: "English",   letter: "E", sub: "Comprehension, grammar, vocabulary and error spotting" }
  },
  subjectOrder: ["REASONING", "GK", "ENGLISH"],

  /* "mode" of a test (storage / test.html ?m=):  full = full mock | sec = sectional cut from a mock | chap = chapter part */
  chapMarks: 2,            /* marks per question in chapter tests (from the JSON: +2 / -0.5) */
  years: ["2026"]
};
