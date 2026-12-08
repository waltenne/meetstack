import { z } from "zod";
import { PresentationSourceSchema } from "./presentation.js";

export const ModuleSettingsScopeSchema = z.enum(["GLOBAL", "WORKSPACE"]);
export type ModuleSettingsScope = z.infer<typeof ModuleSettingsScopeSchema>;

export const ExistingPresentationPolicySchema = z.enum([
  "preserve_existing",
  "block_execution",
]);
export type ExistingPresentationPolicy = z.infer<
  typeof ExistingPresentationPolicySchema
>;

export const PresentationSourceSettingSchema = z.object({
  enabled: z.boolean(),
});

export const PresentationModuleSettingsSchema = z.object({
  schemaVersion: z.literal(1),
  sources: z.record(PresentationSourceSchema, PresentationSourceSettingSchema),
  existingPresentationPolicy: ExistingPresentationPolicySchema,
});
export type PresentationModuleSettings = z.infer<
  typeof PresentationModuleSettingsSchema
>;

export const UpdateModuleSettingsInputSchema = z.object({
  settings: PresentationModuleSettingsSchema,
  reason: z.string().trim().min(3).max(500),
  expectedVersion: z.number().int().positive(),
});
export type UpdateModuleSettingsInput = z.infer<
  typeof UpdateModuleSettingsInputSchema
>;

export const PRESENTATION_MODULE_SETTINGS_DEFAULTS: PresentationModuleSettings =
  {
    schemaVersion: 1,
    sources: {
      native: { enabled: false },
      pdf: { enabled: true },
      pptx: { enabled: true },
      markdown: { enabled: false },
      google_slides: { enabled: false },
      canva: { enabled: false },
      slidev: { enabled: false },
    },
    existingPresentationPolicy: "preserve_existing",
  };

export const PresentationSourceDescriptorSchema = z.object({
  id: PresentationSourceSchema,
  category: z.enum(["file", "link", "creation"]),
  compatibility: z.enum(["supported", "experimental"]),
  extensions: z.array(z.string()),
  mimeTypes: z.array(z.string()),
  requiresInternet: z.boolean(),
  capabilities: z.array(z.string()),
});
export type PresentationSourceDescriptor = z.infer<
  typeof PresentationSourceDescriptorSchema
>;

export const PRESENTATION_SOURCE_CATALOG: PresentationSourceDescriptor[] = [
  {
    id: "native",
    category: "creation",
    compatibility: "supported",
    extensions: [],
    mimeTypes: [],
    requiresInternet: false,
    capabilities: [
      "navigation",
      "remote_control",
      "offline",
      "speaker_notes",
      "editing",
      "export",
    ],
  },
  {
    id: "pdf",
    category: "file",
    compatibility: "supported",
    extensions: [".pdf"],
    mimeTypes: ["application/pdf"],
    requiresInternet: false,
    capabilities: ["navigation", "remote_control", "offline", "speaker_notes"],
  },
  {
    id: "pptx",
    category: "file",
    compatibility: "supported",
    extensions: [".pptx"],
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    requiresInternet: false,
    capabilities: ["navigation", "remote_control", "offline", "speaker_notes"],
  },
  {
    id: "markdown",
    category: "file",
    compatibility: "supported",
    extensions: [".md", ".markdown"],
    mimeTypes: ["text/markdown"],
    requiresInternet: false,
    capabilities: ["navigation", "remote_control", "offline", "speaker_notes"],
  },
  {
    id: "google_slides",
    category: "link",
    compatibility: "experimental",
    extensions: [],
    mimeTypes: [],
    requiresInternet: true,
    capabilities: ["iframe", "media"],
  },
  {
    id: "canva",
    category: "link",
    compatibility: "experimental",
    extensions: [],
    mimeTypes: [],
    requiresInternet: true,
    capabilities: ["iframe", "media"],
  },
  {
    id: "slidev",
    category: "file",
    compatibility: "experimental",
    extensions: [".zip"],
    mimeTypes: ["application/zip"],
    requiresInternet: false,
    capabilities: [
      "navigation",
      "clicks",
      "transitions",
      "remote_control",
      "offline",
      "speaker_notes",
    ],
  },
];
