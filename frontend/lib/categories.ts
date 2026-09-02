// Consistent per-category color coding. Each category maps to a curated,
// muted palette entry with light + dark variants so pills read clearly in
// both themes. Colors here are data-encoding, not brand chrome.

type CategoryStyle = {
  pill: string
  dot: string
}

const PALETTE: CategoryStyle[] = [
  {
    pill: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  {
    pill: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
    dot: 'bg-indigo-500',
  },
  {
    pill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  {
    pill: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    dot: 'bg-sky-500',
  },
  {
    pill: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
    dot: 'bg-violet-500',
  },
  {
    pill: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  {
    pill: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
    dot: 'bg-teal-500',
  },
  {
    pill: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/60 dark:text-fuchsia-300',
    dot: 'bg-fuchsia-500',
  },
  {
    pill: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
    dot: 'bg-cyan-500',
  },
  {
    pill: 'bg-lime-100 text-lime-800 dark:bg-lime-950/60 dark:text-lime-300',
    dot: 'bg-lime-500',
  },
  {
    pill: 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-300',
    dot: 'bg-pink-500',
  },
  {
    pill: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
    dot: 'bg-blue-500',
  },
]

const CATEGORY_INDEX: Record<string, number> = {
  'Environmental Engineering': 2,
  'Biomedical Engineering': 1,
  'Earth and Environmental Sciences': 6,
  'Translational Medical Science': 0,
  'Biomedical and Health Sciences': 10,
  'Robotics and Intelligent Machines': 3,
  'Computational Biology and Bioinformatics': 8,
  'Physics and Astronomy': 4,
  'Engineering Technology: Statics & Dynamics': 11,
  Chemistry: 5,
  'Behavioral and Social Sciences': 7,
  'Materials Science': 9,
  'Animal Sciences': 6,
  'Plant Sciences': 2,
  Microbiology: 0,
  'Energy: Sustainable Materials and Design': 5,
  'Cellular and Molecular Biology': 10,
  'Embedded Systems': 3,
  'Systems Software': 1,
  Mathematics: 4,
  Biochemistry: 7,
  'Technology Enhances the Arts': 8,
  'Software Design': 11,
}

export function categoryStyle(category: string): CategoryStyle {
  const idx = CATEGORY_INDEX[category] ?? 3
  return PALETTE[idx]
}
