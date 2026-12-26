/** Inline SVG icons for the sidebar entry and page controls (zero external icon packages). */

import { createElement as h, type ReactNode } from 'react'

interface SvgProps {
  size?: number
  strokeWidth?: number
  className?: string
}

function svg(size: number, strokeWidth: number, className: string | undefined, ...children: ReactNode[]): ReactNode {
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: false,
    className,
  }, ...children)
}

/** Sidebar entry icon: one incoming trunk fanning out cleanly to three selectable ports (crisp at 16px). */
export function PanelIcon({ size }: { size?: number; active?: boolean }): ReactNode {
  const s = size ?? 18
  return svg(s, 1.8, undefined,
    h('path', { key: 'trunk', d: 'M3 12h4.5' }),
    h('path', { key: 'top', d: 'M7.5 12C10.5 12 11.5 5.5 16 5.5h2' }),
    h('path', { key: 'mid', d: 'M7.5 12H18' }),
    h('path', { key: 'bot', d: 'M7.5 12c3 0 4 6.5 8.5 6.5h2' }),
    h('circle', { key: 'c1', cx: '19.5', cy: '5.5', r: '2.1', fill: 'currentColor', stroke: 'none' }),
    h('circle', { key: 'c2', cx: '19.5', cy: '18.5', r: '2.1', fill: 'currentColor', stroke: 'none' }),
    h('circle', { key: 'c3', cx: '19.5', cy: '12', r: '2.6', fill: 'currentColor' }),
  )
}

export function IconCopy({ size = 14 }: SvgProps): ReactNode {
  return svg(size, 1.8, undefined,
    h('rect', { key: 'r', x: '9', y: '9', width: '11', height: '11', rx: '2' }),
    h('path', { key: 'p', d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }),
  )
}

export function IconRefresh({ size = 14 }: SvgProps): ReactNode {
  return svg(size, 1.8, undefined,
    h('path', { key: 'a', d: 'M21 12a9 9 0 1 1-2.64-6.36' }),
    h('path', { key: 'b', d: 'M21 3v6h-6' }),
  )
}

export function IconExternal({ size = 14 }: SvgProps): ReactNode {
  return svg(size, 1.8, undefined,
    h('path', { key: 'a', d: 'M14 4h6v6' }),
    h('path', { key: 'b', d: 'M20 4 11 13' }),
    h('path', { key: 'c', d: 'M19 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6' }),
  )
}

export function IconChevron({ size = 14, open = false }: SvgProps & { open?: boolean }): ReactNode {
  return svg(size, 1.8, undefined, h('path', { key: 'p', d: open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6' }))
}

export function IconX({ size = 12 }: SvgProps): ReactNode {
  return svg(size, 2, undefined,
    h('path', { key: 'a', d: 'M18 6 6 18' }),
    h('path', { key: 'b', d: 'm6 6 12 12' }),
  )
}

export function IconEdit({ size = 13 }: SvgProps): ReactNode {
  return svg(size, 1.8, undefined,
    h('path', { key: 'p', d: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z' }),
  )
}
