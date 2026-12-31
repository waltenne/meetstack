import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Layers,
  Link2,
  Pencil,
  Play,
  Plus,
  QrCode,
  Radio,
  Search,
  Square,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  ALLOWED_EVENT_STATUS_TRANSITIONS,
  EVENT_ENGAGEMENT_MODULES,
  EVENT_STATUSES,
  type EventCreateInput,
  type EventEngagementModule,
  type EventRecord,
  type EventStatus,
  type EventUpdateInput,
} from "@meetstack/contracts";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  LoadingState,
  SessionQRCode,
  usePublicOrigin,
} from "@meetstack/ui";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import { EventFormDialog } from "./EventFormDialog.js";
import { useEventList, useEventWorkspace } from "./useEvents.js";

const STATUS_BADGE_VARIANT: Record<
  EventStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  draft: "outline",
  scheduled: "secondary",
  live: "default",
  ended: "secondary",
  archived: "destructive",
};

export function EventsWorkspaceView() {
  const { t } = useTranslation("events");
  const { hasPermission } = useCapabilities();
  const canRead = hasPermission("events.read");
  const canManage = hasPermission("events.manage");
  const canOperate = hasPermission("events.operate");

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<EventStatus | "all">("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);

  const list = useEventList(canRead);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.events.filter((ev) => {
      if (statusFilter !== "all" && ev.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.slug.toLowerCase().includes(q) ||
        (ev.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [list.events, search, statusFilter]);

  if (!canRead) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <ErrorState
          title={t("permissions.deniedTitle")}
          description={t("permissions.deniedDescription")}
        />
      </div>
    );
  }

  if (selectedEventId) {
    return (
      <EventDetailWorkspace
        eventId={selectedEventId}
        canManage={canManage}
        canOperate={canOperate}
        onBack={() => {
          setSelectedEventId(null);
          void list.reload();
        }}
      />
    );
  }

  const handleFormSubmit = async (
    payload: EventCreateInput | EventUpdateInput,
    isEdit: boolean,
  ) => {
    if (isEdit && editingEvent) {
      await list.updateEvent(editingEvent.id, payload as EventUpdateInput);
    } else {
      const created = await list.createEvent(payload as EventCreateInput);
      setSelectedEventId(created.event.id);
    }
  };

  return (
    <div
      className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6"
      data-testid="events-dashboard"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("dashboard.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("dashboard.subtitle")}
          </p>
        </div>
        {canManage && (
          <Button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setDialogOpen(true);
            }}
            data-testid="create-event-button"
          >
            <Plus className="mr-2 h-4 w-4" />
            {t("actions.newEvent")}
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("dashboard.searchPlaceholder")}
            className="pl-9"
            aria-label={t("dashboard.searchPlaceholder")}
            data-testid="events-search-input"
          />
        </div>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label={t("dashboard.filterByStatus")}
        >
          {(["all", ...EVENT_STATUSES] as const).map((st) => (
            <Button
              key={st}
              type="button"
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              onClick={() => setStatusFilter(st)}
            >
              {st === "all" ? t("status.all") : t(`status.${st}`)}
            </Button>
          ))}
        </div>
      </div>

      {list.loading ? (
        <LoadingState label={t("states.loading")} />
      ) : list.error ? (
        <ErrorState
          title={t("states.errorTitle")}
          description={list.error}
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void list.reload()}
            >
              {t("actions.retry")}
            </Button>
          }
        />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-8 w-8 text-muted-foreground" />}
          title={t("states.emptyTitle")}
          description={t("states.emptyDescription")}
          action={
            canManage ? (
              <Button
                type="button"
                onClick={() => {
                  setEditingEvent(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                {t("actions.newEvent")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredEvents.map((ev) => (
            <Card
              key={ev.id}
              className="flex flex-col justify-between p-5 transition-colors hover:border-primary/40"
              data-testid={`event-card-${ev.slug}`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-foreground">
                      {ev.name}
                    </h2>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      /e/{ev.slug}
                    </p>
                  </div>
                  <Badge variant={STATUS_BADGE_VARIANT[ev.status]}>
                    {t(`status.${ev.status}`)}
                  </Badge>
                </div>
                {ev.description && (
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {ev.description}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  onClick={() => setSelectedEventId(ev.id)}
                  data-testid={`open-event-${ev.slug}`}
                >
                  {t("actions.openWorkspace")}
                </Button>
                {canManage && ev.status !== "archived" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingEvent(ev);
                      setDialogOpen(true);
                    }}
                    aria-label={t("actions.edit")}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <EventFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingEvent={editingEvent}
        onSubmit={handleFormSubmit}
      />
    </div>
  );
}

interface EventDetailWorkspaceProps {
  eventId: string;
  canManage: boolean;
  canOperate: boolean;
  onBack: () => void;
}

function EventDetailWorkspace({
  eventId,
  canManage,
  canOperate,
  onBack,
}: EventDetailWorkspaceProps) {
  const { t } = useTranslation("events");
  const ws = useEventWorkspace(eventId);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(
    null,
  );
  const [editOpen, setEditOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const { origin: publicOrigin } = usePublicOrigin();
  const [pendingStatus, setPendingStatus] = useState<EventStatus | null>(null);
  const [channelName, setChannelName] = useState("");
  const [channelSlug, setChannelSlug] = useState("");
  const [bindModule, setBindModule] =
    useState<EventEngagementModule>("live-raffle");
  const [bindCode, setBindCode] = useState("");
  const [bindTitle, setBindTitle] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  if (ws.loading && !ws.detail) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <LoadingState label={t("states.loading")} />
      </div>
    );
  }

  if (ws.error || !ws.detail) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <ErrorState
          title={t("states.errorTitle")}
          description={ws.error ?? t("states.notFound")}
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void ws.reload()}
            >
              {t("actions.backToList")}
            </Button>
          }
        />
      </div>
    );
  }

  const { event, channels, bindings } = ws.detail;
  const activeChannel =
    channels.find((c) => c.id === selectedChannelId) ??
    channels.find((c) => c.isDefault) ??
    channels[0] ??
    null;

  const channelBindings = activeChannel
    ? bindings.filter((b) => b.channelId === activeChannel.id)
    : [];

  const activeBinding = activeChannel?.activeBindingId
    ? (channelBindings.find((b) => b.id === activeChannel.activeBindingId) ??
      null)
    : null;

  const allowedTransitions = ALLOWED_EVENT_STATUS_TRANSITIONS[event.status];
  const isArchived = event.status === "archived";
  const canSwitchActivity =
    canOperate && event.status !== "ended" && event.status !== "archived";

  const handleTransition = async (nextStatus: EventStatus) => {
    setActionError(null);
    try {
      await ws.updateEvent({ status: nextStatus });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("states.errorTitle"),
      );
    }
  };

  const handleCreateChannel = async () => {
    if (!channelName.trim() || !channelSlug.trim()) return;
    setActionError(null);
    try {
      await ws.createChannel({
        name: channelName.trim(),
        slug: channelSlug.trim().toLowerCase(),
      });
      setChannelName("");
      setChannelSlug("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("states.errorTitle"),
      );
    }
  };

  const handleBindSession = async () => {
    if (!activeChannel || !bindCode.trim() || !bindTitle.trim()) return;
    setActionError(null);
    try {
      await ws.bindSession({
        channelId: activeChannel.id,
        moduleType: bindModule,
        sessionCode: bindCode.trim(),
        title: bindTitle.trim(),
        isPublic: true,
      });
      setBindCode("");
      setBindTitle("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("states.errorTitle"),
      );
    }
  };

  const handleSetActive = async (bindingId: string | null) => {
    if (!activeChannel) return;
    setActionError(null);
    try {
      await ws.setActiveActivity({
        channelId: activeChannel.id,
        bindingId,
        expectedRevision: activeChannel.revision,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("states.errorTitle"),
      );
    }
  };

  return (
    <div
      className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6"
      data-testid="event-workspace"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="-ml-2"
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            {t("actions.backToList")}
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold text-foreground">
              {event.name}
            </h1>
            <Badge variant={STATUS_BADGE_VARIANT[event.status]}>
              {t(`status.${event.status}`)}
            </Badge>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            /e/{event.slug}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setQrOpen(true)}
            data-testid="share-event-qr-button"
          >
            <QrCode className="mr-1.5 h-4 w-4" />
            {t("actions.shareQr")}
          </Button>
          {canManage && !isArchived && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="mr-1.5 h-4 w-4" />
              {t("actions.edit")}
            </Button>
          )}
          {canManage &&
            allowedTransitions.map((nextStatus) => (
              <Button
                key={nextStatus}
                type="button"
                size="sm"
                variant={
                  nextStatus === "ended" || nextStatus === "archived"
                    ? "destructive"
                    : "default"
                }
                onClick={() => {
                  if (nextStatus === "ended" || nextStatus === "archived") {
                    setPendingStatus(nextStatus);
                  } else {
                    void handleTransition(nextStatus);
                  }
                }}
                data-testid={`transition-${nextStatus}`}
              >
                {t(`transitions.${nextStatus}`)}
              </Button>
            ))}
        </div>
      </div>

      {ws.conflictNotice && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-foreground"
          data-testid="event-conflict-banner"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span>
              {t("workspace.conflictNotice")} ({ws.conflictNotice})
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={ws.clearConflictNotice}
          >
            {t("actions.dismiss")}
          </Button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Channels column */}
        <Card className="space-y-4 p-4">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">
              {t("workspace.channelsTitle")}
            </h2>
          </div>

          <div className="space-y-1.5">
            {channels.map((ch) => {
              const selected = activeChannel?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChannelId(ch.id)}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                    selected
                      ? "border-primary bg-primary/10 font-medium text-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-muted/50"
                  }`}
                >
                  <span className="truncate">{ch.name}</span>
                  <div className="flex items-center gap-1.5">
                    {ch.activeBindingId && (
                      <Badge variant="default">LIVE</Badge>
                    )}
                    <span className="font-mono text-xs opacity-70">
                      r{ch.revision}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {canManage && !isArchived && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t("workspace.addChannel")}
              </p>
              <Input
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                placeholder={t("workspace.channelNamePlaceholder")}
              />
              <Input
                value={channelSlug}
                onChange={(e) => setChannelSlug(e.target.value.toLowerCase())}
                placeholder="track-devops"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => void handleCreateChannel()}
                disabled={!channelName.trim() || !channelSlug.trim()}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                {t("actions.addChannel")}
              </Button>
            </div>
          )}
        </Card>

        {/* Active Activity & Session Bindings column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Active Activity Card */}
          <Card className="space-y-3 p-5" data-testid="active-activity-card">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">
                  {t("workspace.activeActivityTitle")} — {activeChannel?.name}
                </h2>
              </div>
              {activeBinding && canSwitchActivity && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleSetActive(null)}
                  data-testid="deactivate-activity-button"
                >
                  <Square className="mr-1.5 h-3.5 w-3.5" />
                  {t("actions.deactivate")}
                </Button>
              )}
            </div>

            {activeBinding ? (
              <div className="flex items-center justify-between rounded-md border border-primary/40 bg-primary/5 p-3">
                <div>
                  <p className="font-medium text-foreground">
                    {activeBinding.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(`modules.${activeBinding.moduleType}`)} ·{" "}
                    <span className="font-mono">
                      {activeBinding.sessionCode}
                    </span>
                  </p>
                </div>
                <Badge variant="default">{t("workspace.liveNow")}</Badge>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("workspace.noActiveActivity")}
              </p>
            )}
          </Card>

          {/* Bound Sessions */}
          <Card className="space-y-4 p-5">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                {t("workspace.bindingsTitle")}
              </h2>
            </div>

            {channelBindings.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("workspace.noBindings")}
              </p>
            ) : (
              <div className="space-y-2">
                {channelBindings.map((b) => {
                  const isActive = activeChannel?.activeBindingId === b.id;
                  return (
                    <div
                      key={b.id}
                      className="flex flex-col gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                      data-testid={`binding-row-${b.sessionCode}`}
                    >
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {b.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t(`modules.${b.moduleType}`)} ·{" "}
                          <span className="font-mono">{b.sessionCode}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {canSwitchActivity && !isActive && b.isPublic && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleSetActive(b.id)}
                            data-testid={`activate-binding-${b.sessionCode}`}
                          >
                            <Play className="mr-1.5 h-3.5 w-3.5" />
                            {t("actions.activate")}
                          </Button>
                        )}
                        {canManage && !isArchived && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void ws.unbindSession(b.id)}
                            aria-label={t("actions.unbind")}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {canManage && !isArchived && activeChannel && (
              <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
                <FormField
                  label={t("workspace.moduleLabel")}
                  htmlFor="bind-module-select"
                >
                  <select
                    id="bind-module-select"
                    value={bindModule}
                    onChange={(e) =>
                      setBindModule(e.target.value as EventEngagementModule)
                    }
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                    data-testid="bind-module-select"
                  >
                    {EVENT_ENGAGEMENT_MODULES.map((mod) => (
                      <option key={mod} value={mod}>
                        {t(`modules.${mod}`)}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField
                  label={t("workspace.sessionCodeLabel")}
                  htmlFor="bind-code-input"
                >
                  <Input
                    id="bind-code-input"
                    value={bindCode}
                    onChange={(e) => setBindCode(e.target.value)}
                    placeholder="ABC123"
                    data-testid="bind-code-input"
                  />
                </FormField>
                <FormField
                  label={t("workspace.sessionTitleLabel")}
                  htmlFor="bind-title-input"
                >
                  <Input
                    id="bind-title-input"
                    value={bindTitle}
                    onChange={(e) => setBindTitle(e.target.value)}
                    placeholder={t("workspace.sessionTitlePlaceholder")}
                    data-testid="bind-title-input"
                  />
                </FormField>
                <div className="sm:col-span-3">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleBindSession()}
                    disabled={!bindCode.trim() || !bindTitle.trim()}
                    data-testid="bind-session-submit"
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    {t("actions.bindSession")}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>

      <EventFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editingEvent={event}
        onSubmit={async (payload) => {
          await ws.updateEvent(payload as EventUpdateInput);
        }}
      />

      <ConfirmDialog
        open={pendingStatus !== null}
        onOpenChange={(open) => {
          if (!open) setPendingStatus(null);
        }}
        title={t("confirm.transitionTitle")}
        description={
          pendingStatus ? t(`confirm.transition.${pendingStatus}`) : ""
        }
        confirmLabel={
          pendingStatus ? t(`transitions.${pendingStatus}`) : t("actions.save")
        }
        variant="destructive"
        onConfirm={async () => {
          if (pendingStatus) {
            const target = pendingStatus;
            setPendingStatus(null);
            await handleTransition(target);
          }
        }}
      />

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("hub.qrTitle")}</DialogTitle>
            <DialogDescription>{t("hub.qrDescription")}</DialogDescription>
          </DialogHeader>
          <div className="flex justify-center py-2">
            <SessionQRCode
              sessionCode={event.slug}
              customUrl={`${publicOrigin.replace(/\/+$/, "")}/e/${encodeURIComponent(event.slug)}`}
              size="lg"
              showCode={false}
              showCopy
              showStatus
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
