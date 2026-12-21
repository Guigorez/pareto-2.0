import { describe, expect, it } from "vitest"

import type { AuroraChannel, AuroraMessage } from "../types"
import { buildAuroraInbox } from "../AuroraInbox"

const viewerId = "me"

function message(overrides: Partial<AuroraMessage> & Pick<AuroraMessage, "id" | "channelId">): AuroraMessage {
  return {
    authorId: "colleague",
    authorName: "Colega",
    body: "Mensagem",
    createdAt: "2026-12-14T10:00:00.000Z",
    reactions: [],
    replies: [],
    pinned: false,
    mentions: [],
    readBy: [],
    ...overrides,
  }
}

function channel(overrides: Partial<AuroraChannel> & Pick<AuroraChannel, "id" | "slug">): AuroraChannel {
  return {
    name: "geral",
    sector: "Geral",
    description: "",
    kind: "channel",
    memberIds: [viewerId, "colleague"],
    unreadCount: 0,
    lastActivityAt: "2026-12-14T10:00:00.000Z",
    ...overrides,
  }
}

describe("caixa de entrada da Aurora", () => {
  it("separa menções não lidas, canais pendentes e fixadas", () => {
    const inbox = buildAuroraInbox({
      viewerId,
      channels: [
        channel({ id: "1", slug: "geral", unreadCount: 2 }),
        channel({ id: "2", slug: "compras", unreadCount: 0 }),
      ],
      messages: [
        message({ id: "10", channelId: "1", mentions: [viewerId] }),
        message({ id: "11", channelId: "1", mentions: [viewerId], readBy: [viewerId] }),
        message({ id: "12", channelId: "2", pinned: true }),
      ],
    })

    expect(inbox.mentions.map((item) => item.id)).toEqual(["10"])
    expect(inbox.unreadChannels.map((item) => item.slug)).toEqual(["geral"])
    expect(inbox.pinned.map((item) => item.id)).toEqual(["12"])
    expect(inbox.total).toBe(2)
  })

  it("esvazia a entrada quando não há item pendente", () => {
    const inbox = buildAuroraInbox({
      viewerId,
      channels: [channel({ id: "1", slug: "geral", unreadCount: 0 })],
      messages: [message({ id: "10", channelId: "1", mentions: [viewerId], readBy: [viewerId] })],
    })

    expect(inbox).toEqual({ mentions: [], unreadChannels: [], pinned: [], total: 0 })
  })

  it("ordena cada seção do item mais recente para o mais antigo", () => {
    const inbox = buildAuroraInbox({
      viewerId,
      channels: [channel({ id: "1", slug: "geral" })],
      messages: [
        message({ id: "hidden", channelId: "9", pinned: true, mentions: [viewerId] }),
        message({ id: "old", channelId: "1", mentions: [viewerId], createdAt: "2026-12-10T10:00:00.000Z" }),
        message({ id: "new", channelId: "1", mentions: [viewerId], createdAt: "2026-12-14T10:00:00.000Z" }),
        message({ id: "pinned-old", channelId: "1", pinned: true, createdAt: "2026-12-01T10:00:00.000Z" }),
        message({ id: "pinned-new", channelId: "1", pinned: true, createdAt: "2026-12-12T10:00:00.000Z" }),
      ],
    })

    expect(inbox.mentions.map((item) => item.id)).toEqual(["new", "old"])
    expect(inbox.pinned.map((item) => item.id)).toEqual(["pinned-new", "pinned-old"])
  })
})
