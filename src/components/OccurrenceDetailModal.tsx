import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MapContainer, TileLayer, Marker } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import {
  X,
  MapPin,
  Tag,
  AlertTriangle,
  ThumbsUp,
  Share2,
  CheckCircle2,
  Shield,
  User,
  Calendar,
  Navigation,
  ChevronDown,
  ImageOff,
  Pencil,
  Trash2,
  MessageSquarePlus,
  Save,
  ImagePlus,
  Building2,
  FileText,
  Clock3,
} from 'lucide-react'
import type {
  CitizenFeedback,
  Occurrence,
  OccurrenceSecretariat,
  TechnicalUpdatePayload,
} from '../types/occurrence'
import {
  CITIZEN_FEEDBACK_LABELS,
  SECRETARIATS,
  SECRETARIAT_LABELS,
  SLA_STATUS_COLORS,
  SLA_STATUS_LABELS,
  computeSlaStatus,
} from '../lib/protocol'
import { compressAndGetBase64 } from '../lib/imageUtils'
import OccurrenceTimeline from './OccurrenceTimeline'

const pinIcon = L.divIcon({
  html: `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-12px)">
      <svg width="28" height="34" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0px 3px 6px rgba(0,0,0,0.45))">
        <path d="M12 0C5.37 0 0 5.37 0 12C0 21 12 30 12 30C12 30 24 21 24 12C24 5.37 18.63 0 12 0Z" fill="#007aff"/>
        <circle cx="12" cy="12" r="5" fill="white"/>
      </svg>
    </div>
  `,
  className: 'custom-leaflet-marker',
  iconSize: [28, 34],
  iconAnchor: [14, 34],
})

interface OccurrenceDetailModalProps {
  occurrence: Occurrence
  onClose: () => void
  onSupport: (id: string) => void
  isSupported: boolean
  isAdmin?: boolean
  canGiveFeedback?: boolean
  onChangeStatus?: (id: string, status: Occurrence['status']) => void
  onDelete?: (id: string) => void
  onEdit?: (id: string, title: string, description: string) => void
  onSaveNote?: (id: string, note: string) => void
  onSaveTechnical?: (id: string, data: TechnicalUpdatePayload) => void
  onSaveCitizenFeedback?: (id: string, feedback: CitizenFeedback) => void
  theme?: 'light' | 'dark'
}

const STATUS_LABELS: Record<Occurrence['status'], string> = {
  aberta: 'Aberta',
  'em análise': 'Em análise',
  resolvida: 'Resolvida',
}

const SEVERITY_LABELS: Record<Occurrence['severity'], string> = {
  baixa: 'Baixa',
  média: 'Média',
  alta: 'Alta',
}

const SEVERITY_COLORS: Record<Occurrence['severity'], string> = {
  baixa: '#34d399',
  média: '#fbbf24',
  alta: '#f87171',
}

const STATUS_COLORS: Record<Occurrence['status'], string> = {
  aberta: '#818cf8',
  'em análise': '#fbbf24',
  resolvida: '#4ade80',
}

function getStatusBg(status: Occurrence['status']): string {
  if (status === 'aberta') return 'rgba(99,102,241,0.15)'
  if (status === 'em análise') return 'rgba(245,158,11,0.15)'
  return 'rgba(34,197,94,0.15)'
}

function formatDate(dateStr: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateStr))
  } catch {
    return dateStr
  }
}

function getStatusClass(status: string) {
  if (status === 'aberta') return 'aberta'
  if (status === 'em análise') return 'em-analise'
  return 'resolvida'
}

export default function OccurrenceDetailModal({
  occurrence,
  onClose,
  onSupport,
  isSupported,
  isAdmin = false,
  canGiveFeedback = false,
  onChangeStatus,
  onDelete,
  onEdit,
  onSaveNote,
  onSaveTechnical,
  onSaveCitizenFeedback,
  theme = 'dark',
}: OccurrenceDetailModalProps) {
  const isDark = theme === 'dark'
  const [copied, setCopied] = useState(false)
  const [imgError, setImgError] = useState(false)
  const [afterImgError, setAfterImgError] = useState(false)
  const modalRef = useRef<HTMLDivElement>(null)

  // Admin state
  const [editingFields, setEditingFields] = useState(false)
  const [editTitle, setEditTitle] = useState(occurrence.title)
  const [editDescription, setEditDescription] = useState(occurrence.description)
  const [adminNote, setAdminNote] = useState(occurrence.adminNote ?? '')
  const [editingNote, setEditingNote] = useState(false)
  const [noteSaved, setNoteSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Technical report & routing state (admin)
  const [techReport, setTechReport] = useState(occurrence.technicalReport ?? '')
  const [techReportBy, setTechReportBy] = useState(occurrence.technicalReportBy ?? '')
  const [estimatedDate, setEstimatedDate] = useState(
    occurrence.estimatedDate ??
      (occurrence.slaDeadline ? occurrence.slaDeadline.slice(0, 10) : '')
  )
  const [secretariatEdit, setSecretariatEdit] = useState<OccurrenceSecretariat>(
    occurrence.secretariat ?? 'Outros'
  )
  const [afterImgPreview, setAfterImgPreview] = useState<string>(occurrence.afterImageUrl ?? '')
  const [editingTech, setEditingTech] = useState(false)
  const [techSaved, setTechSaved] = useState(false)
  const [uploadingAfterImg, setUploadingAfterImg] = useState(false)

  function handleSaveEdit() {
    onEdit?.(occurrence.id, editTitle.trim() || occurrence.title, editDescription.trim())
    setEditingFields(false)
  }

  function handleSaveNote() {
    onSaveNote?.(occurrence.id, adminNote)
    setEditingNote(false)
    setNoteSaved(true)
    setTimeout(() => setNoteSaved(false), 2500)
  }

  async function handleAfterImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingAfterImg(true)
    try {
      const compressed = await compressAndGetBase64(file)
      setAfterImgPreview(compressed)
      setAfterImgError(false)
    } catch (err) {
      console.warn('Falha ao processar foto pós-obra:', err)
    } finally {
      setUploadingAfterImg(false)
    }
  }

  function handleSaveTechnical() {
    onSaveTechnical?.(occurrence.id, {
      technicalReport: techReport.trim(),
      technicalReportBy: techReportBy.trim(),
      estimatedDate: estimatedDate || undefined,
      secretariat: secretariatEdit,
      afterImageUrl: afterImgPreview || undefined,
    })
    setEditingTech(false)
    setTechSaved(true)
    setTimeout(() => setTechSaved(false), 2500)
  }

  function handleDeleteClick() {
    if (confirmDelete) {
      onDelete?.(occurrence.id)
      onClose()
    } else {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 3500)
    }
  }

  const slaStatus =
    occurrence.slaDeadline && occurrence.status !== 'resolvida'
      ? computeSlaStatus(occurrence.slaDeadline, occurrence.status)
      : null

  const hasCoords =
    typeof occurrence.latitude === 'number' &&
    typeof occurrence.longitude === 'number' &&
    !isNaN(occurrence.latitude) &&
    !isNaN(occurrence.longitude) &&
    occurrence.latitude !== 0 &&
    occurrence.longitude !== 0

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  function handleShare() {
    const protocolLine = occurrence.protocol ? `Protocolo: ${occurrence.protocol}\n` : ''
    const text = `${protocolLine}Ocorrência em ${occurrence.neighborhood}: ${occurrence.title}\n${occurrence.description}\n\nRegistrado no Zela Belém`
    if (navigator.share) {
      navigator.share({ title: occurrence.title, text }).catch(() => {})
    } else {
      navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const bg = isDark ? '#141418' : '#ffffff'
  const surface = isDark ? '#1e1e24' : '#f8f8fa'
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'
  const text = isDark ? '#f0f0f5' : '#111827'
  const muted = isDark ? '#8888a0' : '#6b7280'
  const inputBg = isDark ? '#1e1e28' : '#f0f0f5'

  const stadiaKey = import.meta.env.VITE_STADIA_API_KEY || '11ea0e11-72f1-4a3f-b211-4c8f0bc64590'

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backgroundColor: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        overflowY: 'auto',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        ref={modalRef}
        style={{
          width: '100%',
          maxWidth: 700,
          background: bg,
          border: `1px solid ${border}`,
          borderRadius: 24,
          overflow: 'hidden',
          boxShadow: '0 32px 80px rgba(0,0,0,0.6)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '90vh',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          animation: 'slideUpFade 0.25s ease',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hero: Photo or Map */}
        <div style={{ position: 'relative', height: 240, flexShrink: 0, background: isDark ? '#0e0e14' : '#e8ecf0', overflow: 'hidden' }}>
          {occurrence.imageUrl && !imgError ? (
            <img
              src={occurrence.imageUrl}
              alt="Foto da ocorrência"
              onError={() => setImgError(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : hasCoords ? (
            <MapContainer
              center={[occurrence.latitude, occurrence.longitude]}
              zoom={16}
              zoomControl={false}
              scrollWheelZoom={false}
              dragging={false}
              attributionControl={false}
              style={{ width: '100%', height: '100%' }}
            >
              <TileLayer
                url={isDark
                  ? `https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png?api_key=${stadiaKey}`
                  : `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${stadiaKey}`
                }
              />
              <Marker position={[occurrence.latitude, occurrence.longitude]} icon={pinIcon} />
            </MapContainer>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 8, color: muted }}>
              <ImageOff size={36} strokeWidth={1.5} />
              <span style={{ fontSize: 13 }}>Sem imagem ou localização</span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            style={{
              position: 'absolute',
              top: 14,
              right: 14,
              width: 36,
              height: 36,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(6px)',
              color: '#fff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 10,
            }}
            aria-label="Fechar"
          >
            <X size={16} />
          </button>

          {occurrence.imageUrl && !imgError && hasCoords && (
            <a
              href={`https://maps.google.com/?q=${occurrence.latitude},${occurrence.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                position: 'absolute',
                bottom: 14,
                right: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 20,
                background: 'rgba(0,0,0,0.6)',
                backdropFilter: 'blur(6px)',
                color: '#fff',
                fontSize: 12,
                fontWeight: 600,
                textDecoration: 'none',
                zIndex: 10,
              }}
            >
              <Navigation size={12} />
              Ver no mapa
            </a>
          )}
        </div>

        {/* Body */}
        <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Protocol + Secretariat + SLA bar */}
          {(occurrence.protocol || occurrence.secretariat || slaStatus) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', paddingBottom: 12, borderBottom: `1px solid ${border}` }}>
              {occurrence.protocol && (
                <span style={{
                  fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
                  color: '#818cf8', background: 'rgba(129,140,248,0.14)',
                  padding: '4px 10px', borderRadius: 20, fontFamily: 'monospace',
                }}>
                  Protocolo: {occurrence.protocol}
                </span>
              )}
              {occurrence.secretariat && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  fontSize: 11, fontWeight: 600, color: text,
                  padding: '4px 10px', borderRadius: 20,
                  background: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                }}>
                  <Building2 size={12} />
                  {SECRETARIAT_LABELS[occurrence.secretariat] ?? occurrence.secretariat}
                </span>
              )}
              {slaStatus && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  fontSize: 11, fontWeight: 600,
                  color: SLA_STATUS_COLORS[slaStatus],
                  padding: '4px 10px', borderRadius: 20,
                  background: `${SLA_STATUS_COLORS[slaStatus]}18`,
                }}>
                  <Clock3 size={12} />
                  {SLA_STATUS_LABELS[slaStatus]}
                  {occurrence.slaDeadline && ` — prazo ${new Date(occurrence.slaDeadline).toLocaleDateString('pt-BR')}`}
                </span>
              )}
            </div>
          )}

          {/* Title + Admin status control */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: text, lineHeight: 1.3 }}>
                {occurrence.title}
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: muted }}>
                {occurrence.anonymous ? 'Anônimo' : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><User size={12} /> Cidadão identificado</span>}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
              {isAdmin && onChangeStatus ? (
                <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                  <select
                    className={`admin-status-select admin-status-select--${getStatusClass(occurrence.status)}`}
                    value={occurrence.status}
                    onChange={(e) => onChangeStatus(occurrence.id, e.target.value as Occurrence['status'])}
                    style={{ fontSize: 13, padding: '6px 28px 6px 12px' }}
                  >
                    <option value="aberta">Aberta</option>
                    <option value="em análise">Em análise</option>
                    <option value="resolvida">Resolvida</option>
                  </select>
                  <ChevronDown size={12} className="admin-status-chevron" />
                </div>
              ) : (
                <span style={{
                  padding: '5px 14px',
                  borderRadius: 20,
                  fontSize: 12,
                  fontWeight: 700,
                  background: getStatusBg(occurrence.status),
                  color: STATUS_COLORS[occurrence.status],
                  border: `1px solid ${STATUS_COLORS[occurrence.status]}40`,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}>
                  {STATUS_LABELS[occurrence.status]}
                </span>
              )}
              {isAdmin && (
                <span style={{ fontSize: 11, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Shield size={11} /> Modo Admin
                </span>
              )}
            </div>
          </div>

          {/* Description */}
          <div style={{ background: surface, borderRadius: 14, padding: '16px 18px', border: `1px solid ${border}` }}>
            <p style={{ margin: 0, fontSize: 14, color: text, lineHeight: 1.65 }}>
              {occurrence.description || <span style={{ color: muted, fontStyle: 'italic' }}>Sem descrição fornecida.</span>}
            </p>
          </div>

          {/* Metadata grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <InfoTile icon={<Tag size={14} />} label="Categoria" value={occurrence.category} isDark={isDark} />
            <InfoTile
              icon={<AlertTriangle size={14} />}
              label="Urgência"
              value={SEVERITY_LABELS[occurrence.severity]}
              valueColor={SEVERITY_COLORS[occurrence.severity]}
              isDark={isDark}
            />
            <InfoTile icon={<MapPin size={14} />} label="Bairro" value={occurrence.neighborhood} isDark={isDark} />
            <InfoTile icon={<Calendar size={14} />} label="Registrado em" value={formatDate(occurrence.createdAt)} isDark={isDark} />
          </div>

          {/* Full address */}
          {occurrence.address && (
            <div style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              background: surface,
              borderRadius: 14,
              padding: '14px 18px',
              border: `1px solid ${border}`,
            }}>
              <MapPin size={16} style={{ color: '#007aff', flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 11, color: muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 3 }}>
                  Endereço completo
                </div>
                <div style={{ fontSize: 14, color: text, fontWeight: 500 }}>{occurrence.address}</div>
                {hasCoords && (
                  <div style={{ fontSize: 12, color: muted, marginTop: 4 }}>
                    {occurrence.latitude.toFixed(5)}, {occurrence.longitude.toFixed(5)}
                    {' · '}
                    <a
                      href={`https://maps.google.com/?q=${occurrence.latitude},${occurrence.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#007aff', textDecoration: 'none', fontWeight: 500 }}
                    >
                      Abrir no Google Maps
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Before / After photo evidence (shown when afterImageUrl exists) */}
          {occurrence.afterImageUrl && !afterImgError && (
            <div style={{
              background: surface,
              borderRadius: 14,
              padding: '14px 18px',
              border: `1px solid ${border}`,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}>
              <div style={{ fontSize: 11, color: '#34d399', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Comprovação fotográfica pós-obra
              </div>
              <div style={{
                display: 'grid',
                gridTemplateColumns: occurrence.imageUrl && !imgError ? '1fr 1fr' : '1fr',
                gap: 10,
              }}>
                {occurrence.imageUrl && !imgError && (
                  <div>
                    <div style={{ fontSize: 11, color: muted, marginBottom: 4, fontWeight: 600 }}>Antes (Relato)</div>
                    <img
                      src={occurrence.imageUrl}
                      alt="Antes do serviço"
                      style={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 10, border: `1px solid ${border}` }}
                    />
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 11, color: '#34d399', marginBottom: 4, fontWeight: 600 }}>Depois (Serviço concluído)</div>
                  <img
                    src={occurrence.afterImageUrl}
                    alt="Depois do serviço"
                    onError={() => setAfterImgError(true)}
                    style={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 10, border: '1px solid rgba(52,211,153,0.35)' }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Map below if hero shows photo */}
          {occurrence.imageUrl && !imgError && hasCoords && (
            <div style={{ borderRadius: 16, overflow: 'hidden', height: 200, border: `1px solid ${border}` }}>
              <MapContainer
                center={[occurrence.latitude, occurrence.longitude]}
                zoom={16}
                zoomControl={false}
                scrollWheelZoom={false}
                dragging={false}
                attributionControl={false}
                style={{ width: '100%', height: '100%' }}
              >
                <TileLayer
                  url={isDark
                    ? `https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png?api_key=${stadiaKey}`
                    : `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=${stadiaKey}`
                  }
                />
                <Marker position={[occurrence.latitude, occurrence.longitude]} icon={pinIcon} />
              </MapContainer>
            </div>
          )}

          {/* Admin note — visible to everyone */}
          {occurrence.adminNote && (
            <div style={{
              background: 'rgba(34,197,94,0.07)',
              border: '1px solid rgba(34,197,94,0.22)',
              borderRadius: 14,
              padding: '14px 18px',
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
            }}>
              <Shield size={15} style={{ color: '#4ade80', flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontSize: 11, color: '#4ade80', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
                  Resposta oficial da prefeitura
                </div>
                <div style={{ fontSize: 13, color: text, lineHeight: 1.55 }}>{occurrence.adminNote}</div>
              </div>
            </div>
          )}

          {/* Technical Report public display (when filled) */}
          {occurrence.technicalReport && (
            <div style={{
              background: surface,
              border: `1px solid ${border}`,
              borderRadius: 14,
              padding: '14px 18px',
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
            }}>
              <FileText size={15} style={{ color: '#818cf8', flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: '#818cf8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
                  Relatório técnico {occurrence.technicalReportBy ? `— ${occurrence.technicalReportBy}` : ''}
                </div>
                <div style={{ fontSize: 13, color: text, lineHeight: 1.55 }}>{occurrence.technicalReport}</div>
                {occurrence.estimatedDate && (
                  <div style={{ fontSize: 11, color: muted, marginTop: 6 }}>
                    Prazo estimado de atendimento: {new Date(`${occurrence.estimatedDate}T12:00:00`).toLocaleDateString('pt-BR')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Occurrence Timeline */}
          <div style={{ background: surface, borderRadius: 14, padding: '16px 18px', border: `1px solid ${border}` }}>
            <h3 style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: muted, margin: '0 0 14px 0' }}>
              Histórico e linha do tempo
            </h3>
            <OccurrenceTimeline events={occurrence.timeline ?? []} theme={theme} />
          </div>

          {/* Citizen Feedback (when status is resolvida) */}
          {occurrence.status === 'resolvida' && (
            <div style={{ background: surface, borderRadius: 14, padding: '16px 18px', border: `1px solid ${border}` }}>
              <h3 style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: muted, margin: '0 0 10px 0' }}>
                Avaliação do cidadão sobre a resolução
              </h3>
              {occurrence.citizenFeedback ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{
                    fontSize: 13, fontWeight: 600, padding: '6px 14px', borderRadius: 20,
                    background: occurrence.citizenFeedback === 'resolvido'
                      ? 'rgba(52,211,153,0.15)'
                      : occurrence.citizenFeedback === 'parcial'
                        ? 'rgba(251,191,36,0.15)'
                        : 'rgba(248,113,113,0.15)',
                    color: occurrence.citizenFeedback === 'resolvido'
                      ? '#34d399'
                      : occurrence.citizenFeedback === 'parcial'
                        ? '#fbbf24'
                        : '#f87171',
                  }}>
                    {CITIZEN_FEEDBACK_LABELS[occurrence.citizenFeedback]}
                  </span>
                </div>
              ) : !isAdmin && canGiveFeedback ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {(['resolvido', 'parcial', 'nao_resolvido'] as const).map((fb) => {
                    const fbColors = { resolvido: '#34d399', parcial: '#fbbf24', nao_resolvido: '#f87171' }
                    return (
                      <button
                        key={fb}
                        type="button"
                        onClick={() => onSaveCitizenFeedback?.(occurrence.id, fb)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: 20,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: `1px solid ${fbColors[fb]}50`,
                          background: `${fbColors[fb]}14`,
                          color: fbColors[fb],
                          transition: 'all 0.2s',
                        }}
                      >
                        {CITIZEN_FEEDBACK_LABELS[fb]}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: muted, fontStyle: 'italic' }}>
                  Aguardando avaliação de encerramento do cidadão solicitante.
                </p>
              )}
            </div>
          )}

          {/* Admin panel */}
          {isAdmin && (
            <div style={{
              background: 'rgba(245,158,11,0.06)',
              border: '1px solid rgba(245,158,11,0.18)',
              borderRadius: 16,
              padding: '16px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f59e0b' }}>
                  <Shield size={14} />
                  <span style={{ fontSize: 13, fontWeight: 700 }}>Painel de Gestão Operacional</span>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {!editingFields && (
                    <button
                      type="button"
                      onClick={() => { setEditingFields(true); setEditTitle(occurrence.title); setEditDescription(occurrence.description) }}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px',
                        borderRadius: 20, fontSize: 12, fontWeight: 600,
                        background: 'rgba(99,102,241,0.15)', color: '#818cf8',
                        border: '1px solid rgba(99,102,241,0.3)', cursor: 'pointer',
                      }}
                    >
                      <Pencil size={11} /> Editar texto
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={handleDeleteClick}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px',
                        borderRadius: 20, fontSize: 12, fontWeight: 600,
                        background: confirmDelete ? 'rgba(239,68,68,0.25)' : 'rgba(239,68,68,0.1)',
                        color: '#f87171',
                        border: confirmDelete ? '1px solid rgba(239,68,68,0.5)' : '1px solid rgba(239,68,68,0.25)',
                        cursor: 'pointer', transition: 'all 0.2s',
                      }}
                    >
                      <Trash2 size={11} />
                      {confirmDelete ? 'Confirmar exclusão?' : 'Excluir'}
                    </button>
                  )}
                </div>
              </div>

              {editingFields && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input
                    autoFocus
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    style={{
                      fontSize: 14, fontWeight: 600, padding: '8px 12px',
                      borderRadius: 10, border: '1px solid rgba(245,158,11,0.3)',
                      background: inputBg, color: text, outline: 'none', width: '100%',
                    }}
                    placeholder="Título"
                  />
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    rows={3}
                    style={{
                      fontSize: 13, padding: '8px 12px',
                      borderRadius: 10, border: '1px solid rgba(245,158,11,0.3)',
                      background: inputBg, color: text, outline: 'none',
                      resize: 'vertical', width: '100%', fontFamily: 'inherit',
                    }}
                    placeholder="Descrição"
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 16px',
                        borderRadius: 10, fontSize: 13, fontWeight: 600,
                        background: '#22c55e', color: '#fff', border: 'none', cursor: 'pointer',
                      }}
                    >
                      <Save size={13} /> Salvar alterações
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingFields(false)}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 14px',
                        borderRadius: 10, fontSize: 13, fontWeight: 500,
                        background: 'transparent', color: muted,
                        border: `1px solid ${border}`, cursor: 'pointer',
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {/* Admin official note */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f59e0b' }}>
                  <MessageSquarePlus size={13} />
                  <span style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Nota oficial (visível ao público)
                  </span>
                </div>
                {editingNote ? (
                  <>
                    <textarea
                      autoFocus
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      rows={3}
                      placeholder="Ex: Equipe de manutenção acionada. Prazo estimado: 5 dias úteis."
                      style={{
                        fontSize: 13, padding: '10px 14px',
                        borderRadius: 10, border: '1px solid rgba(245,158,11,0.35)',
                        background: inputBg, color: text, outline: 'none',
                        resize: 'vertical', width: '100%', fontFamily: 'inherit',
                      }}
                    />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        onClick={handleSaveNote}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 16px',
                          borderRadius: 10, fontSize: 13, fontWeight: 600,
                          background: '#f59e0b', color: '#000', border: 'none', cursor: 'pointer',
                        }}
                      >
                        <Save size={13} /> Publicar nota
                      </button>
                      <button
                        type="button"
                        onClick={() => { setEditingNote(false); setAdminNote(occurrence.adminNote ?? '') }}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 14px',
                          borderRadius: 10, fontSize: 13, fontWeight: 500,
                          background: 'transparent', color: muted,
                          border: `1px solid ${border}`, cursor: 'pointer',
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </>
                ) : (
                  <div
                    onClick={() => setEditingNote(true)}
                    style={{
                      minHeight: 44, padding: '10px 14px',
                      borderRadius: 10, border: '1px dashed rgba(245,158,11,0.3)',
                      background: 'rgba(245,158,11,0.04)',
                      cursor: 'pointer', fontSize: 13,
                      color: adminNote ? text : muted,
                      fontStyle: adminNote ? 'normal' : 'italic',
                      lineHeight: 1.5,
                    }}
                  >
                    {noteSaved
                      ? <span style={{ color: '#4ade80' }}>Nota salva com sucesso!</span>
                      : adminNote || 'Clique para adicionar uma resposta oficial…'}
                  </div>
                )}
              </div>

              {/* Technical Routing & After-work Evidence */}
              <div style={{ paddingTop: 12, borderTop: '1px solid rgba(245,158,11,0.16)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#818cf8' }}>
                    <FileText size={13} />
                    <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Encaminhamento, Relatório Técnico e Pós-Obra
                    </span>
                  </div>
                  {!editingTech && (
                    <button
                      type="button"
                      onClick={() => setEditingTech(true)}
                      style={{
                        fontSize: 11, padding: '4px 12px', borderRadius: 20, cursor: 'pointer',
                        border: '1px solid rgba(129,140,248,0.35)', background: 'rgba(129,140,248,0.12)',
                        color: '#818cf8', fontWeight: 600,
                      }}
                    >
                      Atualizar dados técnicos
                    </button>
                  )}
                </div>

                {techSaved && (
                  <span style={{ fontSize: 12, color: '#34d399', fontWeight: 600 }}>
                    Dados técnicos e encaminhamento atualizados!
                  </span>
                )}

                {editingTech && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <label style={{ fontSize: 11, color: muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          Secretaria Responsável
                        </label>
                        <select
                          value={secretariatEdit}
                          onChange={(e) => setSecretariatEdit(e.target.value as OccurrenceSecretariat)}
                          style={{
                            width: '100%', padding: '8px 10px', borderRadius: 8,
                            border: `1px solid ${border}`, background: inputBg, color: text, fontSize: 13, outline: 'none',
                          }}
                        >
                          {SECRETARIATS.map((s) => (
                            <option key={s} value={s}>{SECRETARIAT_LABELS[s]}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: 11, color: muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          Prazo estimado de atendimento
                        </label>
                        <input
                          type="date"
                          value={estimatedDate}
                          onChange={(e) => setEstimatedDate(e.target.value)}
                          style={{
                            width: '100%', padding: '8px 10px', borderRadius: 8,
                            border: `1px solid ${border}`, background: inputBg, color: text, fontSize: 13, outline: 'none',
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: 11, color: muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Responsável técnico
                      </label>
                      <input
                        type="text"
                        value={techReportBy}
                        onChange={(e) => setTechReportBy(e.target.value)}
                        placeholder="Ex: Eng. João Moraes - SESAN"
                        style={{
                          width: '100%', padding: '8px 10px', borderRadius: 8,
                          border: `1px solid ${border}`, background: inputBg, color: text, fontSize: 13, outline: 'none',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: 11, color: muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Relatório técnico
                      </label>
                      <textarea
                        value={techReport}
                        onChange={(e) => setTechReport(e.target.value)}
                        rows={3}
                        placeholder="Parecer da vistoria, materiais aplicados ou diagnóstico..."
                        style={{
                          width: '100%', padding: '8px 10px', borderRadius: 8,
                          border: `1px solid ${border}`, background: inputBg, color: text, fontSize: 13, outline: 'none',
                          resize: 'vertical', fontFamily: 'inherit',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: 11, color: muted, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Foto pós-obra (comprovação de serviço)
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <label
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                            padding: '7px 12px', borderRadius: 8, cursor: 'pointer',
                            border: `1px dashed ${border}`, background: inputBg, color: text, fontSize: 12, fontWeight: 600,
                          }}
                        >
                          <ImagePlus size={14} />
                          <span>{uploadingAfterImg ? 'Processando...' : afterImgPreview ? 'Trocar foto pós-obra' : 'Anexar foto pós-obra'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={handleAfterImageUpload}
                          />
                        </label>
                        {afterImgPreview && (
                          <img
                            src={afterImgPreview}
                            alt="Preview pós-obra"
                            style={{ width: 56, height: 42, objectFit: 'cover', borderRadius: 8, border: '1px solid rgba(52,211,153,0.4)' }}
                          />
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        onClick={handleSaveTechnical}
                        disabled={uploadingAfterImg}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          padding: '8px 18px', borderRadius: 10, fontSize: 13, fontWeight: 600,
                          cursor: 'pointer', border: '1px solid rgba(129,140,248,0.4)',
                          background: 'rgba(129,140,248,0.2)', color: '#818cf8',
                        }}
                      >
                        <Save size={13} /> Salvar dados técnicos
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTech(false)}
                        style={{
                          padding: '8px 14px', borderRadius: 10, fontSize: 13, fontWeight: 500,
                          cursor: 'pointer', border: `1px solid ${border}`, background: 'transparent', color: muted,
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', gap: 10, paddingTop: 4 }}>
            <button
              type="button"
              onClick={() => onSupport(occurrence.id)}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '13px 20px',
                borderRadius: 14,
                border: isSupported ? '1px solid rgba(0,122,255,0.4)' : `1px solid ${border}`,
                background: isSupported ? 'rgba(0,122,255,0.15)' : surface,
                color: isSupported ? '#007aff' : text,
                fontWeight: 600,
                fontSize: 14,
                cursor: isAdmin ? 'not-allowed' : 'pointer',
                opacity: isAdmin ? 0.5 : 1,
                transition: 'all 0.2s',
              }}
              disabled={isAdmin}
              title={isAdmin ? 'Administradores não apoiam ocorrências' : undefined}
            >
              {isSupported ? <CheckCircle2 size={16} /> : <ThumbsUp size={16} />}
              {isSupported ? 'Apoiado' : 'Apoiar'}
              <span style={{
                background: isSupported ? 'rgba(0,122,255,0.2)' : (isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'),
                borderRadius: 20,
                padding: '1px 8px',
                fontSize: 12,
                fontWeight: 700,
              }}>
                {occurrence.supportCount}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '13px 20px',
                borderRadius: 14,
                border: `1px solid ${border}`,
                background: surface,
                color: copied ? '#4ade80' : text,
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
                transition: 'all 0.2s',
                minWidth: 120,
              }}
            >
              {copied ? <CheckCircle2 size={16} /> : <Share2 size={16} />}
              {copied ? 'Copiado!' : 'Compartilhar'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}

interface InfoTileProps {
  icon: React.ReactNode
  label: string
  value: string
  valueColor?: string
  isDark: boolean
}

function InfoTile({ icon, label, value, valueColor, isDark }: InfoTileProps) {
  const surface = isDark ? '#1e1e24' : '#f8f8fa'
  const border = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
  const text = isDark ? '#f0f0f5' : '#111827'
  const muted = isDark ? '#8888a0' : '#6b7280'

  return (
    <div style={{
      background: surface,
      border: `1px solid ${border}`,
      borderRadius: 14,
      padding: '12px 16px',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: muted }}>
        {icon}
        <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, color: valueColor ?? text }}>{value || '—'}</div>
    </div>
  )
}
