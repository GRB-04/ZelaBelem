export type OccurrenceStatus = 'aberta' | 'em análise' | 'resolvida'
export type OccurrenceSeverity = 'baixa' | 'média' | 'alta'
export type OccurrenceSecretariat = 'SESAN' | 'SEMOB' | 'SEURB' | 'SEMMA' | 'SEGEP' | 'Outros'
export type SlaStatus = 'no_prazo' | 'proximo' | 'atrasado'
export type CitizenFeedback = 'resolvido' | 'parcial' | 'nao_resolvido'

export interface OccurrenceEvent {
  date: string
  actor: 'citizen' | 'admin' | 'system'
  description: string
  actorName?: string
}

export interface TechnicalUpdatePayload {
  technicalReport?: string
  technicalReportBy?: string
  estimatedDate?: string
  secretariat?: OccurrenceSecretariat
  afterImageUrl?: string
}

export interface Occurrence {
  id: string
  title: string
  description: string
  address: string
  neighborhood: string
  category: string
  status: OccurrenceStatus
  severity: OccurrenceSeverity
  latitude: number
  longitude: number
  createdAt: string
  supportCount: number
  anonymous: boolean
  imageUrl?: string
  adminNote?: string
  // Modelo cívico expandido
  protocol?: string
  secretariat?: OccurrenceSecretariat
  slaDeadline?: string
  slaStatus?: SlaStatus
  timeline?: OccurrenceEvent[]
  citizenFeedback?: CitizenFeedback
  afterImageUrl?: string
  technicalReport?: string
  technicalReportBy?: string
  estimatedDate?: string
  createdBy?: string
}
