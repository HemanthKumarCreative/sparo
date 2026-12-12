import { z } from "zod"
import { defaultPolicy } from "./config"
import { memberPoolSchema } from "./live"
import { pointSchema, riderIdSchema } from "./schemas"

const chatText = z
  .string()
  .trim()
  .min(1)
  .max(defaultPolicy.chatMaxChars)
  .refine(
    (s) =>
      !Array.from(s).some(
        (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
      ),
    "Use plain text without control characters",
  )

export const roomSubscribeSchema = z
  .object({ poolId: z.uuid() })
  .strict()
export type RoomSubscribe = z.infer<typeof roomSubscribeSchema>

export const chatSendSchema = z
  .object({
    poolId: z.uuid(),
    clientMessageId: z.uuid(),
    text: chatText,
  })
  .strict()
export type ChatSend = z.infer<typeof chatSendSchema>

export const chatMessageSchema = z
  .object({
    poolId: z.uuid(),
    messageId: z.uuid(),
    clientMessageId: z.uuid(),
    senderId: riderIdSchema,
    senderName: z.string().min(1).max(200),
    text: chatText,
    sentAt: z.iso.datetime(),
  })
  .strict()
export type ChatMessage = z.infer<typeof chatMessageSchema>

export const chatHistorySchema = z
  .object({
    poolId: z.uuid(),
    messages: z.array(chatMessageSchema).max(defaultPolicy.chatBuffer),
  })
  .strict()
export type ChatHistory = z.infer<typeof chatHistorySchema>

export const locationUpdateSchema = z
  .object({
    poolId: z.uuid(),
    point: pointSchema,
    accuracyM: z.number().nonnegative().max(20_000_000).nullable(),
    observedAt: z.iso.datetime(),
    sequence: z.number().int().nonnegative(),
  })
  .strict()
export type LocationUpdate = z.infer<typeof locationUpdateSchema>

export const locationPeerSchema = z
  .object({
    poolId: z.uuid(),
    riderId: riderIdSchema,
    point: pointSchema,
    accuracyM: z.number().nonnegative().nullable(),
    observedAt: z.iso.datetime(),
    sequence: z.number().int().nonnegative(),
  })
  .strict()
export type LocationPeer = z.infer<typeof locationPeerSchema>

export const peerLocationsSchema = z
  .object({
    poolId: z.uuid(),
    peers: z.array(locationPeerSchema).max(8),
  })
  .strict()
export type PeerLocations = z.infer<typeof peerLocationsSchema>

export const poolsSnapshotEventSchema = z
  .object({
    poolId: z.uuid(),
    snapshot: memberPoolSchema,
  })
  .strict()
export type PoolsSnapshotEvent = z.infer<typeof poolsSnapshotEventSchema>

export const roomErrorSchema = z
  .object({
    code: z.string().min(1).max(64),
    message: z.string().min(1).max(500),
    poolId: z.uuid().optional(),
  })
  .strict()
export type RoomError = z.infer<typeof roomErrorSchema>

/** Push hint: client should refetch the named activity scopes (no payload dump). */
export const activityInvalidateSchema = z
  .object({
    scopes: z
      .array(z.enum(["rides", "inbox", "schedules"]))
      .min(1)
      .max(3),
    poolId: z.uuid().optional(),
    at: z.iso.datetime(),
  })
  .strict()
export type ActivityInvalidate = z.infer<typeof activityInvalidateSchema>