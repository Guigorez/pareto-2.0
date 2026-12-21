import type { AuroraChannel, AuroraMessage } from "./types"

export interface AuroraInboxModel {
  mentions: AuroraMessage[]
  unreadChannels: AuroraChannel[]
  pinned: AuroraMessage[]
  total: number
}

/**
 * A caixa de entrada só pode mostrar o que o workspace já tem: menções não
 * lidas, canais com contagem pendente e mensagens fixadas. Nada é persistido
 * além do armazenamento local do próprio workspace.
 */
export function buildAuroraInbox({
  channels,
  messages,
  viewerId,
}: {
  channels: AuroraChannel[]
  messages: AuroraMessage[]
  viewerId: string
}): AuroraInboxModel {
  const byCreatedAt = (a: AuroraMessage, b: AuroraMessage) => b.createdAt.localeCompare(a.createdAt)
  const accessible = new Set(channels.map(channel => channel.id))
  const visible = messages.filter(message => accessible.has(message.channelId))
  const mentions = visible
    .filter((message) => message.authorId !== viewerId && message.mentions.includes(viewerId) && !message.readBy.includes(viewerId))
    .toSorted(byCreatedAt)
  const pinned = visible.filter((message) => message.pinned).toSorted(byCreatedAt)
  const unreadChannels = channels
    .filter((channel) => channel.unreadCount > 0)
    .toSorted((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))

  return {
    mentions,
    unreadChannels,
    pinned,
    total: channels.reduce((sum, channel) => sum + channel.unreadCount, 0),
  }
}
