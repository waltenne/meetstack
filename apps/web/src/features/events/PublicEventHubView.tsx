import { useState } from "react";
import {
  Calendar,
  Clock,
  ExternalLink,
  Layers,
  Radio,
  RefreshCw,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { EventEngagementModule } from "@meetstack/contracts";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@meetstack/ui";
import { usePublicEventHub } from "./usePublicEventHub.js";

export function buildActivityJoinPath(
  moduleType: EventEngagementModule,
  sessionCode: string,
  eventSlug: string,
): string {
  const code = encodeURIComponent(sessionCode);
  const query = `?event=${encodeURIComponent(eventSlug)}`;
  switch (moduleType) {
    case "live-presentations":
      return `/presentations/join/${code}${query}`;
    case "live-quiz":
      return `/quiz/join/${code}${query}`;
    case "word-cloud":
      return `/word-cloud/join/${code}${query}`;
    case "live-raffle":
      return `/raffle/${code}${query}`;
    case "mascot-racer":
      return `/mascot-racer/join/${code}${query}`;
  }
}

export interface PublicEventHubViewProps {
  eventSlug: string;
}

export function PublicEventHubView({ eventSlug }: PublicEventHubViewProps) {
  const { t } = useTranslation("events");
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(
    null,
  );
  const hub = usePublicEventHub(eventSlug, selectedChannelId);

  if (hub.loading && !hub.event) {
    return (
      <div
        className="mx-auto flex min-h-[60vh] max-w-lg items-center justify-center p-6"
        data-testid="public-hub-loading"
      >
        <LoadingState label={t("hub.loading")} />
      </div>
    );
  }

  if (hub.notFound || !hub.event) {
    return (
      <div
        className="mx-auto max-w-lg p-6"
        data-testid="public-hub-unavailable"
      >
        <ErrorState
          title={t("hub.unavailableTitle")}
          description={t("hub.unavailableDescription")}
        />
      </div>
    );
  }

  const { event } = hub;
  const activeChannel =
    event.channels.find((c) => c.id === selectedChannelId) ??
    event.channels.find((c) => c.isDefault) ??
    event.channels[0] ??
    null;
  const activeActivity = activeChannel?.activeActivity ?? null;
  const canSwitchChannels =
    event.publicSettings.allowChannelSwitching && event.channels.length > 1;

  return (
    <div
      className="mx-auto w-full max-w-lg space-y-5 px-4 py-6 sm:py-8"
      data-testid="public-event-hub"
    >
      {/* Connectivity / Reconnecting / LAN banner */}
      {(hub.reconnecting || hub.offline) && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
          data-testid="public-hub-reconnecting"
        >
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-500" />
            <span>
              {event.publicSettings.offlineBannerMessage ??
                (hub.offline ? t("hub.offlineBanner") : t("hub.reconnecting"))}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={t("actions.retry")}
            onClick={() => void hub.refresh()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* Non-intrusive activity transition notice */}
      {hub.activityChangedNotice && event.status === "live" && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm text-foreground"
          data-testid="public-hub-activity-notice"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-primary" />
            <span>
              {t("hub.newActivityAvailable")}:{" "}
              <strong>{hub.activityChangedNotice.title}</strong>
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={hub.dismissActivityNotice}
          >
            {t("actions.dismiss")}
          </Button>
        </div>
      )}

      {/* Event Header */}
      <Card className="overflow-hidden">
        {event.branding.coverUrl && (
          <img
            src={event.branding.coverUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-32 w-full object-cover"
          />
        )}
        <div className="space-y-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {event.branding.logoUrl && (
                <img
                  src={event.branding.logoUrl}
                  alt={event.name}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-md border border-border object-contain bg-background p-1"
                />
              )}
              <div className="min-w-0 space-y-1">
                <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {event.name}
                </h1>
                {event.branding.tagline && (
                  <p className="text-sm text-muted-foreground">
                    {event.branding.tagline}
                  </p>
                )}
              </div>
            </div>
            <Badge variant={event.status === "live" ? "default" : "secondary"}>
              {t(`status.${event.status}`)}
            </Badge>
          </div>
          {event.description && (
            <p className="text-sm text-muted-foreground">{event.description}</p>
          )}
        </div>
      </Card>

      {/* Channel Switcher */}
      {canSwitchChannels && event.status === "live" && (
        <div
          className="space-y-2"
          role="group"
          aria-label={t("hub.selectChannel")}
          data-testid="public-hub-channel-switcher"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Layers className="h-3.5 w-3.5" />
            <span>{t("hub.selectChannel")}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {event.channels.map((ch) => (
              <Button
                key={ch.id}
                type="button"
                size="sm"
                variant={activeChannel?.id === ch.id ? "default" : "outline"}
                onClick={() => setSelectedChannelId(ch.id)}
              >
                {ch.name}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Main State Card */}
      {event.status === "scheduled" ? (
        <Card className="p-6" data-testid="public-hub-scheduled">
          <EmptyState
            icon={<Clock className="h-8 w-8 text-primary" />}
            title={t("hub.scheduledTitle")}
            description={t("hub.scheduledDescription")}
          />
        </Card>
      ) : event.status === "ended" ? (
        <Card className="p-6" data-testid="public-hub-ended">
          <EmptyState
            icon={<Calendar className="h-8 w-8 text-muted-foreground" />}
            title={t("hub.endedTitle")}
            description={t("hub.endedDescription")}
          />
        </Card>
      ) : activeActivity ? (
        <Card
          className="space-y-4 border-primary/40 bg-primary/5 p-5"
          data-testid="public-hub-active-activity"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
              <Radio className="h-4 w-4" />
              <span>{t("hub.activeNow")}</span>
            </div>
            <Badge variant="outline">
              {t(`modules.${activeActivity.moduleType}`)}
            </Badge>
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-foreground">
              {activeActivity.title}
            </h2>
            {activeChannel && (
              <p className="text-xs text-muted-foreground">
                {activeChannel.name}
              </p>
            )}
          </div>

          <a
            href={buildActivityJoinPath(
              activeActivity.moduleType,
              activeActivity.sessionCode,
              event.slug,
            )}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            data-testid="public-hub-join-activity"
          >
            <span>{t("hub.joinActivity")}</span>
            <ExternalLink className="h-4 w-4" />
          </a>
        </Card>
      ) : (
        <Card className="p-6" data-testid="public-hub-waiting">
          <EmptyState
            icon={<Radio className="h-8 w-8 text-muted-foreground" />}
            title={t("hub.waitingTitle")}
            description={t("hub.waitingDescription")}
          />
        </Card>
      )}
    </div>
  );
}
