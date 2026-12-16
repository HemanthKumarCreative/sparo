"use client"
import { io, type Socket } from "socket.io-client"
import {
  activityInvalidateSchema,
  type ActivityInvalidate,
} from "@costride/shared"
import { getPublicApiOrigin } from "./api-origin"
import { isDemoMode } from "./demo/mode"

type Listener = (event: ActivityInvalidate) => void

/**
 * Session-scoped Socket.IO client for activity.invalidate push hints.
 * One connection per signed-in tab; components subscribe and refetch once.
 */
class ActivityRealtime {
  private socket: Socket | null = null
  private generation = 0
  private token: string | undefined
  private listeners = new Set<Listener>()

  subscribe(listener: Listener) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private publish(event: ActivityInvalidate) {
    for (const listener of this.listeners) listener(event)
  }

  connect(token: string) {
    if (isDemoMode()) {
      this.token = token
      return
    }
    if (this.token === token && this.socket?.connected) return
    this.disconnect()
    this.generation++
    const generation = this.generation
    this.token = token
    const socket = io(getPublicApiOrigin(), {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      auth: { token },
      extraHeaders: { "ngrok-skip-browser-warning": "1" },
      transportOptions: {
        polling: {
          extraHeaders: { "ngrok-skip-browser-warning": "1" },
        },
      },
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 12,
    })
    this.socket = socket
    socket.on("activity.invalidate", (payload: unknown) => {
      if (generation !== this.generation) return
      try {
        this.publish(activityInvalidateSchema.parse(payload))
      } catch {
        // Ignore malformed push; clients still have focus refresh.
      }
    })
  }

  disconnect() {
    this.generation++
    this.token = undefined
    this.socket?.removeAllListeners()
    this.socket?.disconnect()
    this.socket = null
  }

  /** Demo / tests: synthesize a push without a server. */
  debugEmit(event: Omit<ActivityInvalidate, "at"> & { at?: string }) {
    this.publish(
      activityInvalidateSchema.parse({
        ...event,
        at: event.at ?? new Date().toISOString(),
      }),
    )
  }
}

export const activityRealtime = new ActivityRealtime()
