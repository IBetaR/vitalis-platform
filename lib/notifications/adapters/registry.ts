/**
 * @file registry.ts
 * @description Pluggable external channel adapter registry for Vitalis Platform.
 * Phase 1 runs 100% internal-first (all external adapters disabled by default unless
 * explicitly enabled via environment variables / provider modules in Phases 2–4).
 */

import type {
  ExternalDeliveryChannel,
  NotificationChannelAdapter,
} from "@/lib/notifications/types"

const registeredAdapters = new Map<
  ExternalDeliveryChannel,
  NotificationChannelAdapter
>()

export function registerNotificationAdapter(
  adapter: NotificationChannelAdapter
): void {
  registeredAdapters.set(adapter.channel, adapter)
}

export function getNotificationAdapter(
  channel: ExternalDeliveryChannel
): NotificationChannelAdapter | undefined {
  return registeredAdapters.get(channel)
}

export function getEnabledExternalChannels(): ExternalDeliveryChannel[] {
  const active: ExternalDeliveryChannel[] = []
  for (const [channel, adapter] of registeredAdapters.entries()) {
    if (adapter.isEnabled()) {
      active.push(channel)
    }
  }
  return active
}
