import * as React from "react";

interface SvgProps {
  size?: number;
}

function wrap(size: number, strokeWidth: number, children: React.ReactNode): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Sidebar entry icon: one trunk fanning out to three selectable ports (crisp at 16px). */
export function PanelIcon({ size }: { size?: number; active?: boolean }): React.ReactElement {
  return wrap(
    size ?? 18,
    1.8,
    <>
      <path d="M3 12h4.5" />
      <path d="M7.5 12C10.5 12 11.5 5.5 16 5.5h2" />
      <path d="M7.5 12H18" />
      <path d="M7.5 12c3 0 4 6.5 8.5 6.5h2" />
      <circle cx="19.5" cy="5.5" r="2.1" fill="currentColor" stroke="none" />
      <circle cx="19.5" cy="18.5" r="2.1" fill="currentColor" stroke="none" />
      <circle cx="19.5" cy="12" r="2.6" fill="currentColor" />
    </>,
  );
}

export function IconCopy({ size = 14 }: SvgProps): React.ReactElement {
  return wrap(
    size,
    1.8,
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>,
  );
}

export function IconRefresh({ size = 14 }: SvgProps): React.ReactElement {
  return wrap(
    size,
    1.8,
    <>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </>,
  );
}

export function IconExternal({ size = 14 }: SvgProps): React.ReactElement {
  return wrap(
    size,
    1.8,
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M19 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6" />
    </>,
  );
}

export function IconChevron({
  size = 14,
  open = false,
}: SvgProps & { open?: boolean }): React.ReactElement {
  return wrap(size, 1.8, <path d={open ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />);
}

export function IconX({ size = 12 }: SvgProps): React.ReactElement {
  return wrap(
    size,
    2,
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>,
  );
}

export function IconEdit({ size = 13 }: SvgProps): React.ReactElement {
  return wrap(size, 1.8, <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />);
}
