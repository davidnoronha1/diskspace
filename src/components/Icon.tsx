// 16x16 filled glyphs.
const FILLED = {
  sidebar:
    "M1.5 2.5A1 1 0 0 1 2.5 1.5h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11zm5 0v11h7a.5.5 0 0 0 .5-.5v-10a.5.5 0 0 0-.5-.5h-7zm-1 0h-3a.5.5 0 0 0-.5.5v10a.5.5 0 0 0 .5.5h3v-11z",
  tree: "M1 3.5A1.5 1.5 0 0 1 2.5 2h3.879a1.5 1.5 0 0 1 1.06.44l1.122 1.12A.5.5 0 0 0 8.914 4H13.5A1.5 1.5 0 0 1 15 5.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 12.5v-9z",
  folderFilled:
    "M1.75 2.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25v-8.5a.25.25 0 0 0-.25-.25H7.81a1.75 1.75 0 0 1-1.237-.513L5.44 2.81A.25.25 0 0 0 5.263 2.5H1.75z",
  close:
    "M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06z",
  check:
    "M12.78 4.22a.75.75 0 0 1 0 1.06l-6.5 6.5a.75.75 0 0 1-1.06 0l-3-3a.75.75 0 0 1 1.06-1.06L5.75 9.94l5.97-5.97a.75.75 0 0 1 1.06 0z",
  chevronDown:
    "M4.427 6.427l3.396 3.396a.25.25 0 0 0 .354 0l3.396-3.396A.25.25 0 0 0 11.396 6H4.604a.25.25 0 0 0-.177.427z",
  chevronRight:
    "M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06z",
};

// 24x24 outlines.
const OUTLINED = {
  search: "M3 11a8 8 0 1 0 16 0a8 8 0 1 0-16 0M21 21l-4.35-4.35",
  folder: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z",
  file: "M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13 2v7h7",
};

export interface IconProps {
  name: keyof typeof FILLED | keyof typeof OUTLINED;
  class?: string;
  size?: number;
}

export function Icon({ name, class: className, size }: IconProps) {
  if (name in FILLED) {
    return (
      <svg class={className} width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
        <path d={FILLED[name as keyof typeof FILLED]} />
      </svg>
    );
  }
  return (
    <svg
      class={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={OUTLINED[name as keyof typeof OUTLINED]} />
    </svg>
  );
}
