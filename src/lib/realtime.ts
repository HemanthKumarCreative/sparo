"use client";
import { createId } from "./id"
import { io, type Socket } from "socket.io-client";
import {
  chatMessageSchema,
  locationPeerSchema,
  poolsSnapshotEventSchema,
  roomErrorSchema,
  type ChatMessage,
  type LocationPeer,
  type MemberPool,
} from "@costride/shared";
import { getPublicApiOrigin } from "./api-origin";
import { isDemoMode } from "./demo/mode";
import { demoStore } from "./demo/store";

export type RealtimeState =
  | "idle"
  | "connecting"
  | "connected"
  | "error"
  | "closed";

export class PoolRealtime {
  private socket: Socket | null = null;
  private generation = 0;
  state: RealtimeState = "idle";
  lastError = "";
  snapshot: MemberPool | null = null;
  messages: ChatMessage[] = [];
  peers: LocationPeer[] = [];
  private listeners = new Set<() => void>();

  subscribeChanged = () => {
    for (const listener of this.listeners) listener();
  };

  onChange(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  connect(token: string): void {
    this.disconnect();
    this.generation++;
    const generation = this.generation;
    this.state = "connecting";
    this.lastError = "";
    this.subscribeChanged();

    if (isDemoMode()) {
      void token;
      setTimeout(() => {
        if (generation !== this.generation) return;
        this.state = "connected";
        this.lastError = "";
        this.subscribeChanged();
      }, 40);
      return;
    }

    const socket = io(getPublicApiOrigin(), {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      auth: { token },
      // Free ngrok interstitial blocks browser GETs used by Engine.IO polling.
      extraHeaders: { "ngrok-skip-browser-warning": "1" },
      transportOptions: {
        polling: {
          extraHeaders: { "ngrok-skip-browser-warning": "1" },
        },
      },
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 8,
    });
    this.socket = socket;
    socket.on("connect", () => {
      if (generation !== this.generation) return;
      this.state = "connected";
      this.lastError = "";
      this.subscribeChanged();
    });
    socket.on("disconnect", () => {
      if (generation !== this.generation) return;
      this.state = this.socket ? "connecting" : "closed";
      this.subscribeChanged();
    });
    socket.on("connect_error", () => {
      if (generation !== this.generation) return;
      this.state = "error";
      this.lastError = "Live connection failed";
      this.subscribeChanged();
    });
    socket.on("Pools.snapshot", (payload: unknown) => {
      if (generation !== this.generation) return;
      const event = poolsSnapshotEventSchema.parse(payload);
      this.snapshot = event.snapshot;
      this.subscribeChanged();
    });
    socket.on("chat.message", (payload: unknown) => {
      if (generation !== this.generation) return;
      const message = chatMessageSchema.parse(payload);
      if (this.messages.some((item) => item.messageId === message.messageId))
        return;
      this.messages = [...this.messages, message].slice(-50);
      this.subscribeChanged();
    });
    socket.on("location.peer", (payload: unknown) => {
      if (generation !== this.generation) return;
      const peer = locationPeerSchema.parse(payload);
      const rest = this.peers.filter((item) => item.riderId !== peer.riderId);
      this.peers = [...rest, peer];
      this.subscribeChanged();
    });
    socket.on("room.error", (payload: unknown) => {
      if (generation !== this.generation) return;
      const error = roomErrorSchema.parse(payload);
      this.lastError = error.message;
      this.state = "error";
      this.subscribeChanged();
    });
  }

  disconnect(): void {
    this.generation++;
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.state = "idle";
    this.snapshot = null;
    this.messages = [];
    this.peers = [];
    this.subscribeChanged();
  }

  joinPool(poolId: string) {
    if (isDemoMode()) {
      if (this.state !== "connected") return;
      const store = demoStore.get();
      this.snapshot = store.pool?.id === poolId ? store.pool : null;
      this.messages = store.messages.filter((m) => m.poolId === poolId);
      this.peers = store.peers.filter((p) => p.poolId === poolId);
      this.subscribeChanged();
      return;
    }
    if (!this.socket || this.state !== "connected") return;
    this.socket.emit("room.subscribe", { poolId });
  }

  sendChat(poolId: string, clientMessageId: string, text: string) {
    if (isDemoMode()) {
      if (this.state !== "connected") return;
      const store = demoStore.get();
      const message = {
        poolId,
        messageId: createId(),
        clientMessageId,
        senderId: store.profile.id,
        senderName: store.profile.display_name,
        text,
        sentAt: new Date().toISOString(),
      };
      demoStore.set({
        messages: [...store.messages, message].slice(-50),
      });
      this.messages = [...this.messages, message].slice(-50);
      this.subscribeChanged();
      return;
    }
    if (!this.socket || this.state !== "connected") return;
    this.socket.emit("chat.send", { poolId, clientMessageId, text });
  }

  publishLocation(
    poolId: string,
    body: {
      point: LocationPeer["point"];
      accuracyM: LocationPeer["accuracyM"];
      observedAt: string;
      sequence: number;
    },
  ) {
    if (isDemoMode()) {
      if (this.state !== "connected") return;
      const store = demoStore.get();
      const peer = {
        poolId,
        riderId: store.profile.id,
        point: body.point,
        accuracyM: body.accuracyM,
        observedAt: body.observedAt,
        sequence: body.sequence,
      };
      const rest = store.peers.filter(
        (item) =>
          !(item.poolId === poolId && item.riderId === store.profile.id),
      );
      demoStore.set({ peers: [...rest, peer] });
      this.peers = [...this.peers.filter((p) => p.riderId !== peer.riderId), peer];
      this.subscribeChanged();
      return;
    }
    if (!this.socket || this.state !== "connected") return;
    this.socket.emit("location.update", {
      poolId,
      point: body.point,
      accuracyM: body.accuracyM,
      observedAt: body.observedAt,
      sequence: body.sequence,
    });
  }
}
