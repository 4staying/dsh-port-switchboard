/** Browser entry of dsh-port-switchboard: contributes a left-sidebar entry and its main page. */

import { PANEL_ID, PACKAGE_NAME, LOCALE_NS } from '../shared/protocol'
import { createApi } from './api'
import { en, zh } from './locales'
import { PanelIcon } from './icons'
import { SwitchboardPage } from './page'
import { STYLES } from './styles'
import type { ClientContextLike, ClientConnectionLike, TranslateFn } from './types'

export const inject = ['slots', 'locale', 'connection']

interface LayoutLike {
  panelInfo?: {
    getSnapshot(): { activePanelId: string | null }
    subscribe(listener: () => void): () => void
  }
  selectPanel?(panelId: string | null): void
}

export function apply(ctx: ClientContextLike): void {
  const NS = LOCALE_NS
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'port-switchboard: dictionaries')
  const t = ctx.locale.bind(NS) as unknown as TranslateFn

  ctx.effect(() => {
    const styleEl = document.createElement('style')
    styleEl.setAttribute('data-plugin', PACKAGE_NAME)
    styleEl.textContent = STYLES
    document.head.appendChild(styleEl)
    return () => { styleEl.remove() }
  }, 'port-switchboard: styles')

  const connection = ctx.get('connection') as ClientConnectionLike
  const api = createApi(connection)
  const layout = ctx.get('layout') as LayoutLike | undefined

  const isActive = (): boolean => {
    const info = layout?.panelInfo?.getSnapshot()
    if (!info) return true
    return info.activePanelId === PANEL_ID
  }

  const subscribeActive = (listener: () => void): (() => void) => {
    const sub = layout?.panelInfo?.subscribe
    if (!sub || !layout?.panelInfo) return () => {}
    let wasActive = isActive()
    return sub(() => {
      const nowActive = isActive()
      if (nowActive && !wasActive) listener()
      wasActive = nowActive
    })
  }

  // Leave our panel on plugin unload only if we currently own the main area.
  ctx.effect(() => () => {
    if (isActive()) {
      try { layout?.selectPanel?.(null) } catch { /* ignore */ }
    }
  }, 'port-switchboard: leave panel on dispose')

  // Left-sidebar entry: shell renders button, label, selected state and dispatches main key = id.
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 20,
    label: () => t('panel'),
    locale: NS,
  }, PanelIcon))

  // Matching main panel page.
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
    inject: () => ({
      api,
      isActive,
      subscribeActive,
    }),
  }, SwitchboardPage))
}
