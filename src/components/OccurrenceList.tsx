import type { CitizenFeedback, Occurrence, TechnicalUpdatePayload } from '../types/occurrence'
import OccurrenceCard from './OccurrenceCard'

interface OccurrenceListProps {
  occurrences: Occurrence[]
  onSupport: (id: string) => void
  votedByMe?: Set<string>
  myOccurrenceIds?: Set<string>
  currentUserId?: string | null
  isAdmin?: boolean
  showLastEvent?: boolean
  emptyMessage?: string
  onChangeStatus?: (id: string, status: Occurrence['status']) => void
  onDelete?: (id: string) => void
  onEdit?: (id: string, title: string, description: string) => void
  onSaveNote?: (id: string, note: string) => void
  onSaveTechnical?: (id: string, data: TechnicalUpdatePayload) => void
  onSaveCitizenFeedback?: (id: string, feedback: CitizenFeedback) => void
  theme?: 'light' | 'dark'
}

function OccurrenceList({
  occurrences,
  onSupport,
  votedByMe = new Set(),
  myOccurrenceIds = new Set(),
  currentUserId = null,
  isAdmin,
  showLastEvent = false,
  emptyMessage = 'Nenhuma ocorrência encontrada para essa busca.',
  onChangeStatus,
  onDelete,
  onEdit,
  onSaveNote,
  onSaveTechnical,
  onSaveCitizenFeedback,
  theme = 'dark',
}: OccurrenceListProps) {
  if (occurrences.length === 0) {
    return <div className="empty-state">{emptyMessage}</div>
  }

  return (
    <div className="occurrence-list">
      {occurrences.map((occurrence) => {
        const isCreator = Boolean(
          myOccurrenceIds.has(occurrence.id) ||
            (currentUserId && occurrence.createdBy === currentUserId)
        )
        return (
          <OccurrenceCard
            key={occurrence.id}
            occurrence={occurrence}
            onSupport={onSupport}
            isSupported={votedByMe.has(occurrence.id)}
            isAdmin={isAdmin}
            canGiveFeedback={isCreator}
            showLastEvent={showLastEvent}
            onChangeStatus={onChangeStatus}
            onDelete={onDelete}
            onEdit={onEdit}
            onSaveNote={onSaveNote}
            onSaveTechnical={onSaveTechnical}
            onSaveCitizenFeedback={onSaveCitizenFeedback}
            theme={theme}
          />
        )
      })}
    </div>
  )
}

export default OccurrenceList
