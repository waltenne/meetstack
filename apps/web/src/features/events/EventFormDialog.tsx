import { useEffect, useMemo, useState } from "react";
import { Calendar, Palette, Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  EventCreateInput,
  EventRecord,
  EventUpdateInput,
} from "@meetstack/contracts";
import {
  Button,
  ConfigurationDialog,
  FormField,
  Input,
  Textarea,
} from "@meetstack/ui";

export interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingEvent?: EventRecord | null;
  onSubmit: (
    payload: EventCreateInput | EventUpdateInput,
    isEdit: boolean,
  ) => Promise<void>;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function EventFormDialog({
  open,
  onOpenChange,
  editingEvent,
  onSubmit,
}: EventFormDialogProps) {
  const { t } = useTranslation("events");
  const isEdit = Boolean(editingEvent);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [tagline, setTagline] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setSubmitting(false);
    if (editingEvent) {
      setName(editingEvent.name);
      setSlug(editingEvent.slug);
      setSlugTouched(true);
      setDescription(editingEvent.description ?? "");
      setStartsAt(toDatetimeLocal(editingEvent.startsAt));
      setEndsAt(toDatetimeLocal(editingEvent.endsAt));
      setLogoUrl(editingEvent.branding?.logoUrl ?? "");
      setCoverUrl(editingEvent.branding?.coverUrl ?? "");
      setTagline(editingEvent.branding?.tagline ?? "");
    } else {
      setName("");
      setSlug("");
      setSlugTouched(false);
      setDescription("");
      setStartsAt("");
      setEndsAt("");
      setLogoUrl("");
      setCoverUrl("");
      setTagline("");
    }
  }, [open, editingEvent]);

  const isDirty = useMemo(() => {
    if (!editingEvent) {
      return Boolean(name || slug || description || logoUrl || coverUrl);
    }
    return (
      name !== editingEvent.name ||
      description !== (editingEvent.description ?? "") ||
      logoUrl !== (editingEvent.branding?.logoUrl ?? "") ||
      coverUrl !== (editingEvent.branding?.coverUrl ?? "") ||
      tagline !== (editingEvent.branding?.tagline ?? "")
    );
  }, [editingEvent, name, slug, description, logoUrl, coverUrl, tagline]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!isEdit && !slugTouched) {
      setSlug(slugify(value));
    }
  };

  const handleSave = async () => {
    setErrorMessage(null);
    const trimmedName = name.trim();
    const trimmedSlug = slug.trim();
    if (trimmedName.length < 2) {
      setErrorMessage(t("form.errors.nameRequired"));
      return;
    }
    if (!isEdit && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)) {
      setErrorMessage(t("form.errors.slugInvalid"));
      return;
    }
    const branding = {
      ...(logoUrl.trim() ? { logoUrl: logoUrl.trim() } : {}),
      ...(coverUrl.trim() ? { coverUrl: coverUrl.trim() } : {}),
      ...(tagline.trim() ? { tagline: tagline.trim() } : {}),
    };
    const startsIso = startsAt ? new Date(startsAt).toISOString() : null;
    const endsIso = endsAt ? new Date(endsAt).toISOString() : null;

    setSubmitting(true);
    try {
      if (isEdit) {
        const updatePayload: EventUpdateInput = {
          name: trimmedName,
          description: description.trim() || null,
          startsAt: startsIso,
          endsAt: endsIso,
          branding,
        };
        await onSubmit(updatePayload, true);
      } else {
        const createPayload: EventCreateInput = {
          name: trimmedName,
          slug: trimmedSlug,
          description: description.trim() || null,
          startsAt: startsIso,
          endsAt: endsIso,
          branding,
        };
        await onSubmit(createPayload, false);
      }
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t("form.errors.saveFailed"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const tabs = [
    {
      id: "general",
      label: t("form.tabs.general"),
      icon: Settings2,
      content: (
        <div className="space-y-4">
          <FormField
            label={t("form.fields.name")}
            htmlFor="event-name-input"
            required
          >
            <Input
              id="event-name-input"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={t("form.placeholders.name")}
              data-testid="event-name-input"
            />
          </FormField>

          <FormField
            label={t("form.fields.slug")}
            htmlFor="event-slug-input"
            description={t("form.hints.slug")}
            required={!isEdit}
          >
            <Input
              id="event-slug-input"
              value={slug}
              disabled={isEdit}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="devopsdays-goiania-2026"
              data-testid="event-slug-input"
            />
          </FormField>

          <FormField
            label={t("form.fields.description")}
            htmlFor="event-description-input"
          >
            <Textarea
              id="event-description-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("form.placeholders.description")}
              rows={3}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label={t("form.fields.startsAt")}
              htmlFor="event-starts-at"
            >
              <Input
                id="event-starts-at"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </FormField>
            <FormField label={t("form.fields.endsAt")} htmlFor="event-ends-at">
              <Input
                id="event-ends-at"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </FormField>
          </div>
        </div>
      ),
    },
    {
      id: "branding",
      label: t("form.tabs.branding"),
      icon: Palette,
      content: (
        <div className="space-y-4">
          <FormField
            label={t("form.fields.tagline")}
            htmlFor="event-tagline-input"
          >
            <Input
              id="event-tagline-input"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder={t("form.placeholders.tagline")}
            />
          </FormField>
          <FormField
            label={t("form.fields.logoUrl")}
            htmlFor="event-logo-url"
            description={t("form.hints.assetUrl")}
          >
            <Input
              id="event-logo-url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="/assets/logo.png"
            />
          </FormField>
          <FormField
            label={t("form.fields.coverUrl")}
            htmlFor="event-cover-url"
            description={t("form.hints.assetUrl")}
          >
            <Input
              id="event-cover-url"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://cdn.example.com/cover.png"
            />
          </FormField>
        </div>
      ),
    },
  ];

  return (
    <ConfigurationDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? t("form.editTitle") : t("form.createTitle")}
      description={
        isEdit ? t("form.editDescription") : t("form.createDescription")
      }
      icon={<Calendar className="h-5 w-5 text-primary" />}
      size="md"
      tabs={tabs}
      defaultTab="general"
      isDirty={isDirty}
      isSubmitting={submitting}
      errorMessage={errorMessage}
      testId="event-form-dialog"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {t("actions.cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={submitting}
            data-testid="event-form-submit"
          >
            {isEdit ? t("actions.save") : t("actions.create")}
          </Button>
        </div>
      }
    />
  );
}
