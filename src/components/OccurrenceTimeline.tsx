import type { OccurrenceEvent } from '../types/occurrence'

interface OccurrenceTimelineProps {
  events: OccurrenceEvent[]
  theme?: 'light' | 'dark'
}

const ACTOR_CONFIG = {
  citizen: { label: 'Cidadão', color: '#818cf8', bg: 'rgba(129,140,248,0.14)' },
  admin: { label: 'Equipe Técnica', color: '#fbbf24', bg: 'rgba(251,191,36,0.14)' },
  system: { label: 'Sistema', color: '#9ca3af', bg: 'rgba(156,163,175,0.14)' },
}

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export default function OccurrenceTimeline({ events, theme = 'dark' }: OccurrenceTimelineProps) {
  const isDark = theme === 'dark'
  const textColor = isDark ? '#d4d4df' : '#374151'
  const mutedColor = isDark ? '#8888a0' : '#6b7280'
  const lineColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'

  if (!events || events.length === 0) {
    return (
      <p style={{ fontSize: 13, color: mutedColor, fontStyle: 'italic', margin: 0 }}>
        Nenhum evento registrado ainda.
      </p>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {events.map((evt, idx) => {
        const cfg = ACTOR_CONFIG[evt.actor] ?? ACTOR_CONFIG.system
        const isLast = idx === events.length - 1
        return (
          <div key={`${evt.date}-${idx}`} style={{ display: 'flex', gap: 12, position: 'relative' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 20, flexShrink: 0 }}>
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: cfg.color,
                  border: `2px solid ${cfg.color}`,
                  flexShrink: 0,
                  marginTop: 5,
                  boxShadow: `0 0 6px ${cfg.color}55`,
                }}
              />
              {!isLast && (
                <div style={{ width: 1, flexGrow: 1, background: lineColor, minHeight: 20, marginTop: 3 }} />
              )}
            </div>
            <div style={{ paddingBottom: isLast ? 2 : 14, flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 20,
                    background: cfg.bg,
                    color: cfg.color,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  {cfg.label}
                </span>
                {evt.actorName && (
                  <span style={{ fontSize: 11, color: mutedColor, fontWeight: 500 }}>{evt.actorName}</span>
                )}
                <span style={{ fontSize: 11, color: mutedColor, marginLeft: 'auto' }}>
                  {formatDate(evt.date)}
                </span>
              </div>
              <p style={{ fontSize: 13, color: textColor, margin: 0, lineHeight: 1.5 }}>
                {evt.description}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
