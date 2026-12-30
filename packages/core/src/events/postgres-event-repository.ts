import { and, desc, eq, sql } from "drizzle-orm";
import type {
  EventBranding,
  EventChannelRecord,
  EventEngagementModule,
  EventPublicSettings,
  EventRecord,
  EventSessionBindingRecord,
  EventStatus,
} from "@meetstack/contracts";
import type { Database } from "../db/client.js";
import { eventChannels, events, eventSessionBindings } from "../db/schema.js";
import { isPgUniqueViolation } from "../db/pg-errors.js";
import {
  EventConflictError,
  EventNotFoundError,
  type EventRepository,
} from "./event-repository.js";

function mapEvent(row: typeof events.$inferSelect): EventRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    branding: (row.branding ?? {}) as EventBranding,
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    status: row.status as EventStatus,
    publicSettings: {
      allowChannelSwitching: true,
      ...(row.publicSettings as Partial<EventPublicSettings>),
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapChannel(
  row: typeof eventChannels.$inferSelect,
): EventChannelRecord {
  return {
    id: row.id,
    eventId: row.eventId,
    slug: row.slug,
    name: row.name,
    isDefault: row.isDefault,
    activeBindingId: row.activeBindingId,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapBinding(
  row: typeof eventSessionBindings.$inferSelect,
): EventSessionBindingRecord {
  return {
    id: row.id,
    eventId: row.eventId,
    channelId: row.channelId,
    moduleType: row.moduleType as EventEngagementModule,
    sessionCode: row.sessionCode,
    title: row.title,
    isPublic: row.isPublic,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PostgresEventRepository implements EventRepository {
  constructor(private readonly db: Database) {}

  async createEvent(
    event: EventRecord,
    defaultChannel: EventChannelRecord,
  ): Promise<{ event: EventRecord; defaultChannel: EventChannelRecord }> {
    try {
      return await this.db.transaction(async (tx) => {
        const [ev] = await tx
          .insert(events)
          .values({
            id: event.id,
            slug: event.slug,
            name: event.name,
            description: event.description,
            branding: event.branding as Record<string, unknown>,
            startsAt: event.startsAt ? new Date(event.startsAt) : null,
            endsAt: event.endsAt ? new Date(event.endsAt) : null,
            status: event.status,
            publicSettings: event.publicSettings as Record<string, unknown>,
            createdAt: new Date(event.createdAt),
            updatedAt: new Date(event.updatedAt),
          })
          .returning();
        const [ch] = await tx
          .insert(eventChannels)
          .values({
            id: defaultChannel.id,
            eventId: defaultChannel.eventId,
            slug: defaultChannel.slug,
            name: defaultChannel.name,
            isDefault: defaultChannel.isDefault,
            activeBindingId: defaultChannel.activeBindingId,
            revision: defaultChannel.revision,
            createdAt: new Date(defaultChannel.createdAt),
            updatedAt: new Date(defaultChannel.updatedAt),
          })
          .returning();
        return { event: mapEvent(ev!), defaultChannel: mapChannel(ch!) };
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new EventConflictError(`Slug de evento já em uso: ${event.slug}`);
      }
      throw err;
    }
  }

  async getEventById(id: string): Promise<EventRecord | null> {
    const [row] = await this.db.select().from(events).where(eq(events.id, id));
    return row ? mapEvent(row) : null;
  }

  async getEventBySlug(slug: string): Promise<EventRecord | null> {
    const [row] = await this.db
      .select()
      .from(events)
      .where(eq(events.slug, slug));
    return row ? mapEvent(row) : null;
  }

  async listEvents(): Promise<EventRecord[]> {
    const rows = await this.db
      .select()
      .from(events)
      .orderBy(desc(events.createdAt));
    return rows.map(mapEvent);
  }

  async updateEvent(
    id: string,
    patch: Partial<
      Pick<
        EventRecord,
        | "name"
        | "description"
        | "branding"
        | "startsAt"
        | "endsAt"
        | "status"
        | "publicSettings"
        | "updatedAt"
      >
    >,
  ): Promise<EventRecord | null> {
    const values: Record<string, unknown> = {};
    if (patch.name !== undefined) values.name = patch.name;
    if (patch.description !== undefined) values.description = patch.description;
    if (patch.branding !== undefined) values.branding = patch.branding;
    if (patch.startsAt !== undefined)
      values.startsAt = patch.startsAt ? new Date(patch.startsAt) : null;
    if (patch.endsAt !== undefined)
      values.endsAt = patch.endsAt ? new Date(patch.endsAt) : null;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.publicSettings !== undefined)
      values.publicSettings = patch.publicSettings;
    if (patch.updatedAt !== undefined)
      values.updatedAt = new Date(patch.updatedAt);

    const [row] = await this.db
      .update(events)
      .set(values)
      .where(eq(events.id, id))
      .returning();
    return row ? mapEvent(row) : null;
  }

  async createChannel(
    channel: EventChannelRecord,
  ): Promise<EventChannelRecord> {
    try {
      const [row] = await this.db
        .insert(eventChannels)
        .values({
          id: channel.id,
          eventId: channel.eventId,
          slug: channel.slug,
          name: channel.name,
          isDefault: channel.isDefault,
          activeBindingId: channel.activeBindingId,
          revision: channel.revision,
          createdAt: new Date(channel.createdAt),
          updatedAt: new Date(channel.updatedAt),
        })
        .returning();
      return mapChannel(row!);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new EventConflictError(
          `Canal já existe neste evento: ${channel.slug}`,
        );
      }
      throw err;
    }
  }

  async listChannels(eventId: string): Promise<EventChannelRecord[]> {
    const rows = await this.db
      .select()
      .from(eventChannels)
      .where(eq(eventChannels.eventId, eventId))
      .orderBy(desc(eventChannels.isDefault));
    return rows.map(mapChannel);
  }

  async getChannel(
    eventId: string,
    channelId: string,
  ): Promise<EventChannelRecord | null> {
    const [row] = await this.db
      .select()
      .from(eventChannels)
      .where(
        and(
          eq(eventChannels.id, channelId),
          eq(eventChannels.eventId, eventId),
        ),
      );
    return row ? mapChannel(row) : null;
  }

  async setChannelActiveBinding(params: {
    eventId: string;
    channelId: string;
    activeBindingId: string | null;
    expectedRevision?: number;
    updatedAt: string;
  }): Promise<EventChannelRecord> {
    const conditions = [
      eq(eventChannels.id, params.channelId),
      eq(eventChannels.eventId, params.eventId),
    ];
    if (params.expectedRevision !== undefined) {
      conditions.push(eq(eventChannels.revision, params.expectedRevision));
    }
    const [row] = await this.db
      .update(eventChannels)
      .set({
        activeBindingId: params.activeBindingId,
        revision: sql`${eventChannels.revision} + 1`,
        updatedAt: new Date(params.updatedAt),
      })
      .where(and(...conditions))
      .returning();

    if (!row) {
      const exists = await this.getChannel(params.eventId, params.channelId);
      if (!exists) {
        throw new EventNotFoundError("Canal do evento não encontrado");
      }
      throw new EventConflictError(
        `Revisão desatualizada: esperado ${params.expectedRevision}, atual ${exists.revision}`,
      );
    }
    return mapChannel(row);
  }

  async createBinding(
    binding: EventSessionBindingRecord,
  ): Promise<EventSessionBindingRecord> {
    try {
      const [row] = await this.db
        .insert(eventSessionBindings)
        .values({
          id: binding.id,
          eventId: binding.eventId,
          channelId: binding.channelId,
          moduleType: binding.moduleType,
          sessionCode: binding.sessionCode,
          title: binding.title,
          isPublic: binding.isPublic,
          createdAt: new Date(binding.createdAt),
        })
        .returning();
      return mapBinding(row!);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new EventConflictError(
          `Sessão ${binding.moduleType}:${binding.sessionCode} já vinculada a este canal`,
        );
      }
      throw err;
    }
  }

  async listBindings(
    eventId: string,
    channelId?: string,
  ): Promise<EventSessionBindingRecord[]> {
    const condition = channelId
      ? and(
          eq(eventSessionBindings.eventId, eventId),
          eq(eventSessionBindings.channelId, channelId),
        )
      : eq(eventSessionBindings.eventId, eventId);
    const rows = await this.db
      .select()
      .from(eventSessionBindings)
      .where(condition);
    return rows.map(mapBinding);
  }

  async getBinding(
    eventId: string,
    bindingId: string,
  ): Promise<EventSessionBindingRecord | null> {
    const [row] = await this.db
      .select()
      .from(eventSessionBindings)
      .where(
        and(
          eq(eventSessionBindings.id, bindingId),
          eq(eventSessionBindings.eventId, eventId),
        ),
      );
    return row ? mapBinding(row) : null;
  }

  async deleteBinding(eventId: string, bindingId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx
        .update(eventChannels)
        .set({
          activeBindingId: null,
          revision: sql`${eventChannels.revision} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(eventChannels.eventId, eventId),
            eq(eventChannels.activeBindingId, bindingId),
          ),
        );
      const deleted = await tx
        .delete(eventSessionBindings)
        .where(
          and(
            eq(eventSessionBindings.id, bindingId),
            eq(eventSessionBindings.eventId, eventId),
          ),
        )
        .returning({ id: eventSessionBindings.id });
      return deleted.length > 0;
    });
  }
}
