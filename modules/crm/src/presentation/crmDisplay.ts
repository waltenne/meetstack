import type {
  RelationshipRole,
  SponsorshipStage,
} from "../domain/crm-models.js";
export const STAGE_LABELS: Record<SponsorshipStage, string> = {
  prospecting: "Prospecção",
  contact_initiated: "Contato iniciado",
  proposal_sent: "Proposta enviada",
  negotiation: "Negociação",
  confirmed: "Confirmado",
  closed_lost: "Encerrado sem acordo",
};

export const ROLE_LABELS: Record<RelationshipRole, string> = {
  sponsor: "Patrocinador",
  speaker: "Palestrante",
  partner: "Parceiro",
  participant: "Participante",
};

export function formatCurrency(amount: number, currency = "BRL") {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
  }).format(amount);
}
