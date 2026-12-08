export type SponsorshipStage =
  | "prospecting"
  | "contact_initiated"
  | "proposal_sent"
  | "negotiation"
  | "confirmed"
  | "closed_lost";

export type SponsorshipType = "financial" | "in_kind" | "mixed";

export type RelationshipRole =
  "sponsor" | "speaker" | "partner" | "participant";

export type ActivityType =
  "meeting" | "call" | "chat" | "email" | "note" | "task";

export type ActivityStatus = "logged" | "pending" | "completed" | "canceled";

export interface CrmEventEdition {
  id: string;
  workspaceId: string;
  eventName: string;
  edition: string;
  label: string;
}

export interface CrmOrganization {
  id: string;
  workspaceId: string;
  name: string;
  website?: string;
  notes?: string;
  archived: boolean;
  createdAt: number;
}

export interface CrmContact {
  id: string;
  workspaceId: string;
  name: string;
  email?: string;
  phone?: string;
  roleTitle?: string;
  organizationId?: string;
  notes?: string;
  archived: boolean;
  createdAt: number;
}

export interface CrmRelationship {
  id: string;
  workspaceId: string;
  contactId: string;
  eventEditionId: string;
  role: RelationshipRole;
  stage: string;
  owner: string;
  nextStep?: string;
  dueDate?: string;
  archived: boolean;
  createdAt: number;
}

export interface CrmDeliverable {
  id: string;
  description: string;
  owner: string;
  dueDate?: string;
  status: "pending" | "in_progress" | "completed";
}

export interface CrmSponsorship {
  id: string;
  workspaceId: string;
  organizationId: string;
  eventEditionId: string;
  primaryContactId?: string;
  owner: string;
  tier?: string;
  type: SponsorshipType;
  proposedAmount: number;
  confirmedAmount: number;
  currency: string;
  inKindDescription?: string;
  stage: SponsorshipStage;
  lostReason?: string;
  nextAction?: string;
  deliverables: CrmDeliverable[];
  history: Array<{ at: number; actor: string; message: string }>;
  createdAt: number;
}

export interface CrmActivity {
  id: string;
  workspaceId: string;
  type: ActivityType;
  status: ActivityStatus;
  subject: string;
  outcome?: string;
  owner: string;
  dueDate?: string;
  eventEditionId?: string;
  contactId?: string;
  organizationId?: string;
  sponsorshipId?: string;
  createdAt: number;
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
