import { Server } from "socket.io";
import type { FastifyInstance } from "fastify";
import {
  RaffleEvents,
  RaffleSocketAuthSchema,
  type RaffleServerEvents,
} from "@meetstack/contracts";
import type { LiveRaffleService } from "@meetstack/module-live-raffle/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

export const raffleRoom = (code: string) => `session:${code}`;

export function attachRealtime(
  app: FastifyInstance,
  service: LiveRaffleService,
  limiter: CriticalRateLimiter,
  corsOrigin: string | boolean,
) {
  const io = new Server<
    Record<string, never>,
    RaffleServerEvents,
    Record<string, never>,
    { code: string; role: string }
  >(app.server, {
    cors: { origin: corsOrigin, methods: ["GET", "POST"] },
    maxHttpBufferSize: 16384,
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      callback(
        null,
        !origin ||
          corsOrigin === true ||
          corsOrigin === "*" ||
          origin === corsOrigin,
      );
    },
  });
  io.use((socket, next) => {
    void (async () => {
      const auth = RaffleSocketAuthSchema.parse(socket.handshake.auth);
      const quota = await limiter.consume(
        `socket:${socket.handshake.address}`,
        30,
        60,
      );
      if (!quota.allowed) throw new Error("Rate limited");
      if (auth.role === "host") {
        const authorization = socket.handshake.headers.authorization;
        const token =
          authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ??
          auth.hostToken;
        await service.authorize(auth.code, token);
      } else {
        await service.publicState(auth.code);
      }
      socket.data = { code: auth.code, role: auth.role };
      next();
    })().catch(() => next(new Error("Acesso à sessão recusado")));
  });
  io.on("connection", (socket) => {
    void (async () => {
      const { code, role } = socket.data;
      await socket.join(raffleRoom(code));
      if (role === "host") await socket.join(`${raffleRoom(code)}:host`);
      const snapshot = await service.publicState(code);
      socket.emit(RaffleEvents.snapshot, {
        ...snapshot,
        ...(await service.history(code)),
      });
    })().catch(() => socket.disconnect(true));
  });
  app.addHook("preClose", async () => {
    io.disconnectSockets(true);
    io.engine.close();
  });
  app.addHook("onClose", async () => {
    await new Promise<void>((resolve) => io.close(() => resolve()));
  });
  return io;
}
