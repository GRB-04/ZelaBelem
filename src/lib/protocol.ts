import type {
  CitizenFeedback,
  OccurrenceSecretariat,
  OccurrenceSeverity,
  OccurrenceStatus,
  SlaStatus,
} from '../types/occurrence'

export const SECRETARIATS: OccurrenceSecretariat[] = [
  'SESAN',
  'SEMOB',
  'SEURB',
  'SEMMA',
  'SEGEP',
  'Outros',
]

export const SECRETARIAT_LABELS: Record<OccurrenceSecretariat, string> = {
  SESAN: 'SESAN - Saneamento',
  SEMOB: 'SEMOB - Mobilidade Urbana',
  SEURB: 'SEURB - Urbanismo',
  SEMMA: 'SEMMA - Meio Ambiente',
  SEGEP: 'SEGEP - Gestão e Patrimônio',
  Outros: 'Outros Órgãos',
}

export const SLA_STATUS_LABELS: Record<SlaStatus, string> = {
  no_prazo: 'No prazo',
  proximo: 'Próximo do limite',
  atrasado: 'Em atraso',
}

export const SLA_STATUS_COLORS: Record<SlaStatus, string> = {
  no_prazo: '#34d399',
  proximo: '#fbbf24',
  atrasado: '#f87171',
}

export const CITIZEN_FEEDBACK_LABELS: Record<CitizenFeedback, string> = {
  resolvido: 'Sim, está resolvido',
  parcial: 'Parcialmente resolvido',
  nao_resolvido: 'Não foi resolvido',
}

// Mapeamento de categorias (com e sem acento por segurança) para secretarias de Belém
const CATEGORY_SECRETARIAT_MAP: Record<string, OccurrenceSecretariat> = {
  'Vias e Pavimentação': 'SEURB',
  'Vias e Pavimentacao': 'SEURB',
  'Drenagem e Alagamentos': 'SESAN',
  'Iluminação Pública': 'SEGEP',
  'Iluminacao Publica': 'SEGEP',
  'Resíduos Sólidos': 'SESAN',
  'Residuos Solidos': 'SESAN',
  'Calçadas e Acessibilidade': 'SEURB',
  'Calcadas e Acessibilidade': 'SEURB',
  'Abastecimento de Água': 'SESAN',
  'Abastecimento de Agua': 'SESAN',
  'Esgoto e Saneamento': 'SESAN',
  'Conservação do Patrimônio': 'SEURB',
  'Conservacao do Patrimonio': 'SEURB',
  'Arborização e Meio Ambiente': 'SEMMA',
  'Arborizacao e Meio Ambiente': 'SEMMA',
  'Áreas Verdes': 'SEMMA',
  'Areas Verdes': 'SEMMA',
  'Sinalização de Trânsito': 'SEMOB',
  'Sinalizacao de Transito': 'SEMOB',
  'Segurança Urbana / Espaço Público': 'SEGEP',
  'Outros': 'Outros',
}

// Dias de SLA conforme urgência
const SLA_DAYS: Record<string, number> = {
  alta: 2,     // 48 horas
  média: 10,   // 10 dias
  media: 10,
  baixa: 20,   // 20 dias
}

export function generateProtocol(date: Date = new Date()): string {
  const year = date.getFullYear()
  const seq = Math.floor(Math.random() * 90000) + 10000
  return `BEL-${year}-${seq.toString().padStart(5, '0')}`
}

/** Gera protocolo determinístico para registros legados que ainda não possuem protocolo salvo. */
export function getDeterministicProtocol(id: string, createdAt: string): string {
  const parsed = new Date(createdAt)
  const year = Number.isNaN(parsed.getTime()) ? new Date().getFullYear() : parsed.getFullYear()
  let hash = 0
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 90000
  }
  const seq = 10000 + Math.abs(hash)
  return `BEL-${year}-${seq.toString().padStart(5, '0')}`
}

export function getSecretariatForCategory(category: string): OccurrenceSecretariat {
  if (CATEGORY_SECRETARIAT_MAP[category]) {
    return CATEGORY_SECRETARIAT_MAP[category]
  }
  const lower = category.toLowerCase()
  if (lower.includes('drenagem') || lower.includes('alagamento') || lower.includes('esgoto') || lower.includes('lixo') || lower.includes('resíduo') || lower.includes('água')) {
    return 'SESAN'
  }
  if (lower.includes('trânsito') || lower.includes('semáforo') || lower.includes('sinalização')) {
    return 'SEMOB'
  }
  if (lower.includes('via') || lower.includes('buraco') || lower.includes('calçada') || lower.includes('patrimônio')) {
    return 'SEURB'
  }
  if (lower.includes('árvore') || lower.includes('ambiente') || lower.includes('verde')) {
    return 'SEMMA'
  }
  if (lower.includes('iluminação') || lower.includes('poste') || lower.includes('segurança')) {
    return 'SEGEP'
  }
  return 'Outros'
}

export function computeSlaDeadline(createdAt: string, severity: OccurrenceSeverity | string): string {
  const created = new Date(createdAt)
  const baseMs = Number.isNaN(created.getTime()) ? Date.now() : created.getTime()
  const days = SLA_DAYS[severity] ?? 10
  return new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString()
}

export function computeSlaStatus(
  slaDeadline: string | undefined,
  status?: OccurrenceStatus,
  referenceMs: number = Date.now()
): SlaStatus {
  if (status === 'resolvida') return 'no_prazo'
  if (!slaDeadline) return 'no_prazo'
  const deadline = new Date(slaDeadline).getTime()
  if (Number.isNaN(deadline)) return 'no_prazo'
  const diff = deadline - referenceMs
  const twoDaysMs = 2 * 24 * 60 * 60 * 1000

  if (diff < 0) return 'atrasado'
  if (diff < twoDaysMs) return 'proximo'
  return 'no_prazo'
}
