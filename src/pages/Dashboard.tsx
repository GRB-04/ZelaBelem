import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Clock3,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  List,
  ListFilter,
  Map as MapIcon,
  MapPinned,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react'
import TopBar from '../components/TopBar'
import MetricCard from '../components/MetricCard'
import OccurrenceList from '../components/OccurrenceList'
import OccurrenceMap from '../components/OccurrenceMap'
import ReportIssueModal from '../components/ReportIssueModal'
import OccurrenceDetailModal from '../components/OccurrenceDetailModal'
import UrbanAssistantChat from '../components/UrbanAssistantChat'
import AdminAnalytics from '../components/AdminAnalytics'
import ExecutiveReportModal from '../components/ExecutiveReportModal'
import * as XLSX from 'xlsx'
import { mockOccurrences } from '../data/mockOccurrences'
import type {
  CitizenFeedback,
  Occurrence,
  OccurrenceEvent,
  OccurrenceSecretariat,
  SlaStatus,
  TechnicalUpdatePayload,
} from '../types/occurrence'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import type { AdminSession } from '../lib/adminSession'
import {
  CITIZEN_FEEDBACK_LABELS,
  SECRETARIATS,
  SECRETARIAT_LABELS,
  SLA_STATUS_LABELS,
  computeSlaDeadline,
  computeSlaStatus,
  getDeterministicProtocol,
  getSecretariatForCategory,
} from '../lib/protocol'

interface DbIssue {
  id: string | number
  user_id?: string | null
  title: string
  description?: string | null
  category: string
  status?: string | null
  severity?: string | null
  neighborhood?: string | null
  address?: string | null
  lat: number | string
  lng: number | string
  created_at: string
  anonymous?: boolean | null
  photo_url?: string | null
  admin_note?: string | null
  protocol?: string | null
  secretariat?: string | null
  sla_deadline?: string | null
  timeline?: OccurrenceEvent[] | null
  citizen_feedback?: string | null
  after_image_url?: string | null
  technical_report?: string | null
  technical_report_by?: string | null
  estimated_date?: string | null
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJsonStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore storage quota errors */
  }
}

function getMostFrequentCategory(occurrences: Occurrence[]) {
  const counter = new Map<string, number>()
  occurrences.forEach((item) => {
    counter.set(item.category, (counter.get(item.category) ?? 0) + 1)
  })
  return [...counter.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—'
}

function getTopNeighborhood(occurrences: Occurrence[]) {
  const counter = new Map<string, number>()
  occurrences.forEach((item) => {
    counter.set(item.neighborhood, (counter.get(item.neighborhood) ?? 0) + 1)
  })
  return [...counter.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—'
}

function getAverageResolutionDays(occurrences: Occurrence[]) {
  const resolved = occurrences.filter((item) => item.status === 'resolvida')
  if (resolved.length === 0) return 0

  const totalDays = resolved.reduce((sum, item) => {
    const created = new Date(item.createdAt)
    const resolvedDate = new Date()
    const diff = Math.max(
      1,
      Math.floor((resolvedDate.getTime() - created.getTime()) / (1000 * 60 * 60 * 24))
    )
    return sum + diff
  }, 0)

  return Math.round(totalDays / resolved.length)
}

interface DashboardProps {
  session?: { user?: { id?: string; email?: string; user_metadata?: Record<string, unknown> } } | null
  adminSession?: AdminSession | null
  onAdminLogout?: () => void
  onCitizenLogout?: () => void
}

function Dashboard({ session, adminSession, onAdminLogout, onCitizenLogout }: DashboardProps) {
  const isAdmin = !!(adminSession?.isAdmin)
  const currentUserId = session?.user?.id ?? null

  const [search, setSearch] = useState('')
  const [protocolSearch, setProtocolSearch] = useState('')
  const [citizenTab, setCitizenTab] = useState<'todas' | 'minhas'>('todas')
  const [mobileView, setMobileView] = useState<'lista' | 'mapa'>('lista')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [occurrences, setOccurrences] = useState<Occurrence[]>([])
  const [votedByMe, setVotedByMe] = useState<Set<string>>(new Set())
  const [myOccurrenceIds, setMyOccurrenceIds] = useState<Set<string>>(
    () => new Set(readJsonStorage<string[]>('zelabelem_my_occurrence_ids', []))
  )
  const [theme, setTheme] = useState<'light' | 'dark'>('dark')
  const [prefilledData, setPrefilledData] = useState<Partial<Occurrence> | Record<string, unknown> | null>(null)
  const [selectedMapOccurrence, setSelectedMapOccurrence] = useState<Occurrence | null>(null)
  const [showExecutiveReport, setShowExecutiveReport] = useState(false)
  const [showAdminCharts, setShowAdminCharts] = useState(false)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [isAdminFiltersOpen, setIsAdminFiltersOpen] = useState(false)
  const exportDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target as Node)
      ) {
        setIsExportOpen(false)
      }
    }
    if (isExportOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isExportOpen])

  // Admin exclusive filter states
  const [adminStatusFilter, setAdminStatusFilter] = useState<'todos' | Occurrence['status']>('todos')
  const [adminSeverityFilter, setAdminSeverityFilter] = useState<'todas' | Occurrence['severity']>('todas')
  const [adminNeighborhoodFilter, setAdminNeighborhoodFilter] = useState<string>('todos')
  const [adminCategoryFilter, setAdminCategoryFilter] = useState<string>('todas')
  const [adminSecretariatFilter, setAdminSecretariatFilter] = useState<string>(() =>
    adminSession?.role === 'fiscal' && adminSession.secretariat ? adminSession.secretariat : 'todas'
  )
  const [adminSlaFilter, setAdminSlaFilter] = useState<'todos' | SlaStatus>('todos')
  const [adminSortBy, setAdminSortBy] = useState<'recentes' | 'antigas' | 'apoios'>('recentes')

  const currentUserName = useMemo(() => {
    if (isAdmin) return adminSession?.name || 'Administrador'
    if (!session?.user) return 'Convidado'
    const metadata = (session.user.user_metadata ?? {}) as Record<string, unknown>
    const fullName =
      (metadata.full_name as string) ||
      (metadata.name as string) ||
      (metadata.nome as string) ||
      session.user.email?.split('@')[0] ||
      'Cidadão'
    return String(fullName).trim().split(' ')[0]
  }, [session, isAdmin, adminSession])

  async function handleLogout() {
    try {
      if (isAdmin && onAdminLogout) {
        onAdminLogout()
        return
      }
      if (onCitizenLogout) {
        onCitizenLogout()
        return
      }
      localStorage.removeItem('zelabelem_guest_mode')
      if (isSupabaseConfigured) {
        await supabase.auth.signOut()
      }
    } finally {
      window.location.reload()
    }
  }

  const enrichWithLocalMetadata = useCallback((items: Occurrence[]): Occurrence[] => {
    const statusOverrides = readJsonStorage<Record<string, Occurrence['status']>>('zelabelem_status_overrides', {})
    const adminNotesMap = readJsonStorage<Record<string, string>>('zelabelem_admin_notes', {})
    const editsMap = readJsonStorage<Record<string, { title?: string; description?: string }>>('zelabelem_occurrence_edits', {})
    const protocolsMap = readJsonStorage<Record<string, string>>('zelabelem_protocols', {})
    const timelinesMap = readJsonStorage<Record<string, OccurrenceEvent[]>>('zelabelem_timelines', {})
    const techDataMap = readJsonStorage<Record<string, TechnicalUpdatePayload>>('zelabelem_technical_data', {})
    const feedbackMap = readJsonStorage<Record<string, CitizenFeedback>>('zelabelem_citizen_feedback', {})

    return items.map((item) => {
      const edited = editsMap[item.id]
      const tech = techDataMap[item.id]
      const finalStatus = statusOverrides[item.id] ?? item.status
      const protocol = protocolsMap[item.id] ?? item.protocol ?? getDeterministicProtocol(item.id, item.createdAt)
      const secretariat = (tech?.secretariat ?? item.secretariat ?? getSecretariatForCategory(item.category)) as OccurrenceSecretariat
      const estimatedDate = tech?.estimatedDate ?? item.estimatedDate
      const slaDeadline =
        (estimatedDate ? `${estimatedDate}T18:00:00.000Z` : undefined) ??
        item.slaDeadline ??
        computeSlaDeadline(item.createdAt, item.severity)

      const defaultTimeline: OccurrenceEvent[] = item.timeline?.length
        ? item.timeline
        : [
            {
              date: item.createdAt,
              actor: 'citizen',
              description: item.anonymous ? 'Ocorrência registrada anonimamente.' : 'Ocorrência registrada pelo cidadão.',
            },
            {
              date: item.createdAt,
              actor: 'system',
              description: `Protocolo ${protocol} gerado e encaminhado para ${secretariat}.`,
            },
          ]

      const extraTimeline = timelinesMap[item.id] ?? []
      const mergedTimeline =
        extraTimeline.length > 0 && extraTimeline.length >= defaultTimeline.length
          ? extraTimeline
          : [...defaultTimeline, ...extraTimeline.filter((e) => !defaultTimeline.some((d) => d.date === e.date && d.description === e.description))]

      return {
        ...item,
        title: edited?.title ?? item.title,
        description: edited?.description ?? item.description,
        status: finalStatus,
        adminNote: adminNotesMap[item.id] ?? item.adminNote,
        protocol,
        secretariat,
        slaDeadline,
        slaStatus: computeSlaStatus(slaDeadline, finalStatus),
        timeline: mergedTimeline,
        citizenFeedback: feedbackMap[item.id] ?? item.citizenFeedback,
        technicalReport: tech?.technicalReport ?? item.technicalReport,
        technicalReportBy: tech?.technicalReportBy ?? item.technicalReportBy,
        estimatedDate,
        afterImageUrl: tech?.afterImageUrl ?? item.afterImageUrl,
      }
    })
  }, [])

  const loadMockData = useCallback(() => {
    const localVotes = readJsonStorage<string[]>('zelabelem_votes', [])
    const votesSet = new Set<string>(localVotes)
    const countsMap = readJsonStorage<Record<string, number>>('zelabelem_vote_counts', {})
    const deletedSet = new Set<string>(readJsonStorage<string[]>('zelabelem_deleted_ids', []))
    const localCreated = readJsonStorage<Occurrence[]>('zelabelem_local_occurrences', [])

    const baseList = [...localCreated, ...mockOccurrences]
      .filter((item) => !deletedSet.has(item.id))
      .map((item) => {
        const added = votesSet.has(item.id) ? 1 : 0
        const baseCount = countsMap[item.id] !== undefined ? countsMap[item.id] : item.supportCount
        return {
          ...item,
          supportCount: Math.max(0, baseCount + added),
        }
      })

    setOccurrences(enrichWithLocalMetadata(baseList))
    setVotedByMe(votesSet)
  }, [enrichWithLocalMetadata])

  const loadData = useCallback(async () => {
    if (isSupabaseConfigured) {
      try {
        const { data: dbIssues, error: issuesError } = await supabase
          .from('issues')
          .select('*')
          .order('created_at', { ascending: false })

        if (issuesError) throw issuesError

        const { data: dbVoteCounts, error: votesError } = await supabase
          .from('issue_vote_counts')
          .select('issue_id, count')

        const votesMap: Record<string, number> = {}
        if (!votesError && dbVoteCounts) {
          dbVoteCounts.forEach((row: { issue_id: string | number; count?: number | null }) => {
            votesMap[String(row.issue_id)] = Number(row.count ?? 0)
          })
        }

        const votesSet = new Set<string>()
        if (currentUserId) {
          const { data: dbUserVotes } = await supabase
            .from('issue_votes')
            .select('issue_id')
            .eq('user_id', currentUserId)

          if (dbUserVotes) {
            dbUserVotes.forEach((row: { issue_id: string | number }) => {
              votesSet.add(String(row.issue_id))
            })
          }
        }

        const mapped: Occurrence[] = ((dbIssues as DbIssue[]) ?? []).map((db: DbIssue) => {
          let statusStr: Occurrence['status'] = 'aberta'
          const dbStatus = String(db.status ?? '').toLowerCase().trim()
          if (dbStatus === 'resolvido' || dbStatus === 'resolvida') statusStr = 'resolvida'
          else if (dbStatus === 'em_analise' || dbStatus === 'em análise' || dbStatus === 'analise') statusStr = 'em análise'

          let sevStr: Occurrence['severity'] = 'baixa'
          const dbSev = String(db.severity ?? '').toLowerCase().trim()
          if (dbSev === 'critical' || dbSev === 'high' || dbSev === 'alta') sevStr = 'alta'
          else if (dbSev === 'medium' || dbSev === 'média' || dbSev === 'media') sevStr = 'média'

          return {
            id: String(db.id),
            createdBy: db.user_id ?? undefined,
            title: db.title,
            description: db.description ?? '',
            category: db.category,
            status: statusStr,
            severity: sevStr,
            neighborhood: db.neighborhood ?? 'Belém',
            address: db.address ?? '',
            latitude: Number(db.lat),
            longitude: Number(db.lng),
            createdAt: db.created_at,
            supportCount: votesMap[String(db.id)] ?? 0,
            anonymous: db.anonymous ?? false,
            imageUrl: db.photo_url ?? undefined,
            adminNote: db.admin_note ?? undefined,
            protocol: db.protocol ?? undefined,
            secretariat: (db.secretariat as OccurrenceSecretariat) ?? undefined,
            slaDeadline: db.sla_deadline ?? undefined,
            timeline: Array.isArray(db.timeline) ? db.timeline : undefined,
            citizenFeedback: (db.citizen_feedback as CitizenFeedback) ?? undefined,
            afterImageUrl: db.after_image_url ?? undefined,
            technicalReport: db.technical_report ?? undefined,
            technicalReportBy: db.technical_report_by ?? undefined,
            estimatedDate: db.estimated_date ?? undefined,
          }
        })

        setOccurrences(enrichWithLocalMetadata(mapped))
        setVotedByMe(votesSet)
      } catch (err) {
        console.error('Erro ao carregar dados do Supabase:', err)
        loadMockData()
      }
    } else {
      loadMockData()
    }
  }, [currentUserId, loadMockData, enrichWithLocalMetadata])

  useEffect(() => {
    loadData()

    if (isSupabaseConfigured) {
      const channel = supabase
        .channel('schema-db-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'issues' },
          () => {
            loadData()
          }
        )
        .subscribe()

      return () => {
        channel.unsubscribe()
      }
    }
  }, [loadData])

  const myDemands = useMemo(() => {
    return occurrences.filter(
      (item) => myOccurrenceIds.has(item.id) || (currentUserId && item.createdBy === currentUserId)
    )
  }, [occurrences, myOccurrenceIds, currentUserId])

  const filteredOccurrences = useMemo(() => {
    let result = !isAdmin && citizenTab === 'minhas' ? myDemands : occurrences

    const term = search.trim().toLowerCase()
    if (term) {
      result = result.filter((item) => {
        const searchable = [
          item.protocol ?? '',
          item.secretariat ?? '',
          item.title,
          item.description,
          item.address,
          item.neighborhood,
          item.category,
          item.status,
          item.severity,
          item.adminNote ?? '',
          item.technicalReport ?? '',
        ]
          .join(' ')
          .toLowerCase()

        return searchable.includes(term)
      })
    }

    const protoTerm = protocolSearch.trim().toLowerCase()
    if (protoTerm) {
      result = result.filter((item) =>
        (item.protocol ?? '').toLowerCase().includes(protoTerm)
      )
    }

    if (isAdmin) {
      if (adminStatusFilter !== 'todos') {
        result = result.filter((item) => item.status === adminStatusFilter)
      }
      if (adminSeverityFilter !== 'todas') {
        result = result.filter((item) => item.severity === adminSeverityFilter)
      }
      if (adminNeighborhoodFilter !== 'todos') {
        result = result.filter((item) => item.neighborhood === adminNeighborhoodFilter)
      }
      if (adminCategoryFilter !== 'todas') {
        result = result.filter((item) => item.category === adminCategoryFilter)
      }
      if (adminSecretariatFilter !== 'todas') {
        result = result.filter((item) => (item.secretariat ?? 'Outros') === adminSecretariatFilter)
      }
      if (adminSlaFilter !== 'todos') {
        result = result.filter((item) => {
          if (item.status === 'resolvida') return adminSlaFilter === 'no_prazo'
          return computeSlaStatus(item.slaDeadline, item.status) === adminSlaFilter
        })
      }

      result = [...result].sort((a, b) => {
        if (adminSortBy === 'apoios') {
          return b.supportCount - a.supportCount
        }
        if (adminSortBy === 'antigas') {
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
    }

    return result
  }, [
    occurrences,
    myDemands,
    citizenTab,
    search,
    protocolSearch,
    isAdmin,
    adminStatusFilter,
    adminSeverityFilter,
    adminNeighborhoodFilter,
    adminCategoryFilter,
    adminSecretariatFilter,
    adminSlaFilter,
    adminSortBy,
  ])

  const availableNeighborhoods = useMemo(() => {
    const set = new Set<string>()
    occurrences.forEach((o) => {
      if (o.neighborhood) set.add(o.neighborhood)
    })
    return Array.from(set).sort()
  }, [occurrences])

  const availableCategories = useMemo(() => {
    const set = new Set<string>()
    occurrences.forEach((o) => {
      if (o.category) set.add(o.category)
    })
    return Array.from(set).sort()
  }, [occurrences])

  const hasActiveAdminFilters = useMemo(() => {
    return (
      adminStatusFilter !== 'todos' ||
      adminSeverityFilter !== 'todas' ||
      adminNeighborhoodFilter !== 'todos' ||
      adminCategoryFilter !== 'todas' ||
      adminSecretariatFilter !== 'todas' ||
      adminSlaFilter !== 'todos' ||
      adminSortBy !== 'recentes'
    )
  }, [
    adminStatusFilter,
    adminSeverityFilter,
    adminNeighborhoodFilter,
    adminCategoryFilter,
    adminSecretariatFilter,
    adminSlaFilter,
    adminSortBy,
  ])

  function handleResetAdminFilters() {
    setAdminStatusFilter('todos')
    setAdminSeverityFilter('todas')
    setAdminNeighborhoodFilter('todos')
    setAdminCategoryFilter('todas')
    setAdminSecretariatFilter('todas')
    setAdminSlaFilter('todos')
    setAdminSortBy('recentes')
  }

  function appendTimelineEvent(id: string, event: OccurrenceEvent) {
    const existing = occurrences.find((item) => item.id === id)
    const nextTimeline = [...(existing?.timeline ?? []), event]
    const timelinesMap = readJsonStorage<Record<string, OccurrenceEvent[]>>('zelabelem_timelines', {})
    timelinesMap[id] = nextTimeline
    writeJsonStorage('zelabelem_timelines', timelinesMap)

    setOccurrences((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const updatedTimeline = [...(item.timeline ?? []), event]
        return { ...item, timeline: updatedTimeline }
      })
    )
  }

  function handleExportXlsx() {
    if (filteredOccurrences.length === 0) {
      alert('Nenhuma ocorrência para exportar.')
      return
    }

    const headers = [
      'Protocolo Oficial',
      'Título da Ocorrência',
      'Descrição Detalhada',
      'Secretaria Responsável',
      'Categoria do Serviço',
      'Bairro de Belém',
      'Logradouro / Endereço',
      'Nível de Gravidade',
      'Status Operacional',
      'Situação do SLA',
      'Data Limite SLA',
      'Apoios Populares',
      'Data de Abertura',
      'Resposta da Prefeitura',
      'Parecer Técnico do Fiscal',
      'Responsável Técnico',
      'Avaliação do Cidadão',
    ]

    const rows = filteredOccurrences.map((item) => {
      const slaSt = computeSlaStatus(item.slaDeadline, item.status)
      const clean = (val: string | undefined | null) =>
        (val || '').replace(/[\r\n]+/g, ' ').trim()

      return [
        item.protocol || item.id,
        clean(item.title),
        clean(item.description),
        item.secretariat || 'Outros',
        clean(item.category),
        clean(item.neighborhood),
        clean(item.address),
        item.severity,
        item.status,
        item.status === 'resolvida' ? 'Concluído' : SLA_STATUS_LABELS[slaSt],
        item.slaDeadline ? new Date(item.slaDeadline).toLocaleDateString('pt-BR') : '—',
        item.supportCount,
        new Date(item.createdAt).toLocaleString('pt-BR'),
        clean(item.adminNote),
        clean(item.technicalReport),
        clean(item.technicalReportBy),
        item.citizenFeedback ? CITIZEN_FEEDBACK_LABELS[item.citizenFeedback] : '—',
      ]
    })

    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows])

    // Auto fit column widths so text is never cut off
    ws['!cols'] = [
      { wch: 18 }, // Protocolo
      { wch: 35 }, // Título
      { wch: 45 }, // Descrição
      { wch: 25 }, // Secretaria
      { wch: 22 }, // Categoria
      { wch: 20 }, // Bairro
      { wch: 30 }, // Endereço
      { wch: 15 }, // Gravidade
      { wch: 15 }, // Status
      { wch: 18 }, // SLA
      { wch: 16 }, // Prazo SLA
      { wch: 16 }, // Apoios
      { wch: 20 }, // Data Abertura
      { wch: 35 }, // Resposta Prefeitura
      { wch: 40 }, // Parecer Técnico
      { wch: 25 }, // Responsável Técnico
      { wch: 22 }, // Avaliação Cidadão
    ]

    XLSX.utils.book_append_sheet(wb, ws, 'Demandas Belém')
    const timestamp = new Date().toISOString().slice(0, 10)
    XLSX.writeFile(wb, `zelabelem_planilha_demandas_${timestamp}.xlsx`)
  }

  function handleExportCsv() {
    if (filteredOccurrences.length === 0) {
      alert('Nenhuma ocorrência para exportar.')
      return
    }

    const headers = [
      'Protocolo',
      'Título',
      'Descrição',
      'Categoria',
      'Secretaria',
      'Bairro',
      'Endereço',
      'Severidade',
      'Status',
      'Status SLA',
      'Prazo SLA',
      'Apoiadores',
      'Data de Criação',
      'Resposta Oficial Admin',
      'Relatório Técnico',
      'Avaliação Cidadão',
    ]

    const cleanCell = (val: string | undefined | null) =>
      (val || '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/"/g, '""')
        .trim()

    const rows = filteredOccurrences.map((item) => {
      const slaSt = computeSlaStatus(item.slaDeadline, item.status)
      return [
        `"${item.protocol || item.id}"`,
        `"${cleanCell(item.title)}"`,
        `"${cleanCell(item.description)}"`,
        `"${cleanCell(item.category)}"`,
        `"${cleanCell(item.secretariat || 'Outros')}"`,
        `"${cleanCell(item.neighborhood)}"`,
        `"${cleanCell(item.address)}"`,
        `"${item.severity}"`,
        `"${item.status}"`,
        `"${item.status === 'resolvida' ? 'Concluído' : SLA_STATUS_LABELS[slaSt]}"`,
        `"${item.slaDeadline ? new Date(item.slaDeadline).toLocaleDateString('pt-BR') : '—'}"`,
        item.supportCount,
        `"${new Date(item.createdAt).toLocaleString('pt-BR')}"`,
        `"${cleanCell(item.adminNote)}"`,
        `"${cleanCell(item.technicalReport)}"`,
        `"${item.citizenFeedback ? CITIZEN_FEEDBACK_LABELS[item.citizenFeedback] : '—'}"`,
      ]
    })

    const csvContent = '\uFEFFsep=;\r\n' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const timestamp = new Date().toISOString().slice(0, 10)
    link.href = url
    link.setAttribute('download', `zelabelem_relatorio_admin_${timestamp}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const metrics = useMemo(() => {
    const active = occurrences.filter((item) => item.status !== 'resolvida').length
    const resolvedThisMonth = occurrences.filter((item) => item.status === 'resolvida').length
    const avgDays = getAverageResolutionDays(occurrences)
    const topNeighborhood = getTopNeighborhood(occurrences)
    const topCategory = getMostFrequentCategory(occurrences)

    const total = occurrences.length
    const resolutionRate = total > 0 ? Math.round((resolvedThisMonth / total) * 100) : 0
    const overdue = occurrences.filter(
      (o) => o.status !== 'resolvida' && computeSlaStatus(o.slaDeadline, o.status) === 'atrasado'
    ).length
    const inAnalysis = occurrences.filter((o) => o.status === 'em análise').length

    return {
      active,
      resolvedThisMonth,
      avgDays,
      topNeighborhood,
      topCategory,
      total,
      resolutionRate,
      overdue,
      inAnalysis,
    }
  }, [occurrences])

  async function handleSupport(id: string) {
    const isSupported = votedByMe.has(id)
    const shouldVote = !isSupported

    setOccurrences((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, supportCount: item.supportCount + (shouldVote ? 1 : -1) } : item
      )
    )

    setVotedByMe((prev) => {
      const next = new Set(prev)
      if (shouldVote) next.add(id)
      else next.delete(id)
      return next
    })

    if (isSupabaseConfigured && currentUserId) {
      try {
        if (shouldVote) {
          const { error } = await supabase
            .from('issue_votes')
            .insert({ issue_id: id, user_id: currentUserId })

          if (error && error.code !== '23505') throw error
        } else {
          const { error } = await supabase
            .from('issue_votes')
            .delete()
            .eq('issue_id', id)
            .eq('user_id', currentUserId)

          if (error) throw error
        }
      } catch (err) {
        console.error('Erro ao salvar voto no Supabase:', err)
        loadData()
      }
    } else {
      const votesSet = new Set<string>(readJsonStorage<string[]>('zelabelem_votes', []))
      if (shouldVote) votesSet.add(id)
      else votesSet.delete(id)
      writeJsonStorage('zelabelem_votes', Array.from(votesSet))

      const countsMap = readJsonStorage<Record<string, number>>('zelabelem_vote_counts', {})
      const target = occurrences.find((x) => x.id === id)
      if (target) {
        countsMap[id] = target.supportCount + (shouldVote ? 1 : -1)
        writeJsonStorage('zelabelem_vote_counts', countsMap)
      }
    }
  }

  // Admin: change occurrence status + auto timeline log
  async function handleChangeStatus(id: string, newStatus: Occurrence['status']) {
    const statusLabelMap: Record<Occurrence['status'], string> = {
      aberta: 'Aberta',
      'em análise': 'Em análise',
      resolvida: 'Resolvida',
    }

    setOccurrences((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: newStatus,
              slaStatus: computeSlaStatus(item.slaDeadline, newStatus),
            }
          : item
      )
    )

    appendTimelineEvent(id, {
      date: new Date().toISOString(),
      actor: 'admin',
      actorName: adminSession?.institution || adminSession?.name || 'Administração',
      description: `Status atualizado para "${statusLabelMap[newStatus]}".`,
    })

    const statusOverrides = readJsonStorage<Record<string, Occurrence['status']>>('zelabelem_status_overrides', {})
    statusOverrides[id] = newStatus
    writeJsonStorage('zelabelem_status_overrides', statusOverrides)

    if (isSupabaseConfigured) {
      try {
        let dbStatus = 'aberto'
        if (newStatus === 'em análise') dbStatus = 'em_analise'
        else if (newStatus === 'resolvida') dbStatus = 'resolvido'

        const { data, error } = await supabase
          .from('issues')
          .update({ status: dbStatus })
          .eq('id', id)
          .select()

        if (error) throw error
        if (!data || data.length === 0) {
          throw new Error('Permissão negada ou ocorrência não encontrada no banco de dados.')
        }
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : String(err)
        console.error('Erro ao atualizar status no Supabase:', err)
        alert(`Não foi possível atualizar o status no banco de dados: ${errorMessage}`)
        await loadData()
      }
    }
  }

  // Admin: delete occurrence (gestor only)
  async function handleDelete(id: string) {
    setOccurrences((prev) => prev.filter((item) => item.id !== id))

    const deletedList = readJsonStorage<string[]>('zelabelem_deleted_ids', [])
    if (!deletedList.includes(id)) {
      deletedList.push(id)
      writeJsonStorage('zelabelem_deleted_ids', deletedList)
    }

    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('issues').delete().eq('id', id)
        if (error) throw error
      } catch (err) {
        console.error('Erro ao excluir ocorrência:', err)
        alert('Não foi possível excluir a ocorrência no banco de dados.')
        await loadData()
      }
    } else {
      const list = readJsonStorage<Occurrence[]>('zelabelem_local_occurrences', [])
      writeJsonStorage('zelabelem_local_occurrences', list.filter((o) => o.id !== id))
    }
  }

  // Admin: edit occurrence title/description
  async function handleEdit(id: string, title: string, description: string) {
    setOccurrences((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title, description } : item))
    )

    const edits = readJsonStorage<Record<string, { title?: string; description?: string }>>('zelabelem_occurrence_edits', {})
    edits[id] = { title, description }
    writeJsonStorage('zelabelem_occurrence_edits', edits)

    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase
          .from('issues')
          .update({ title, description })
          .eq('id', id)
        if (error) throw error
      } catch (err) {
        console.error('Erro ao editar ocorrência:', err)
        alert('Não foi possível salvar as alterações no banco de dados.')
        await loadData()
      }
    } else {
      const list = readJsonStorage<Occurrence[]>('zelabelem_local_occurrences', [])
      writeJsonStorage(
        'zelabelem_local_occurrences',
        list.map((o) => (o.id === id ? { ...o, title, description } : o))
      )
    }
  }

  // Admin: save official note
  async function handleSaveNote(id: string, note: string) {
    setOccurrences((prev) =>
      prev.map((item) => (item.id === id ? { ...item, adminNote: note } : item))
    )

    appendTimelineEvent(id, {
      date: new Date().toISOString(),
      actor: 'admin',
      actorName: adminSession?.institution || adminSession?.name || 'Administração',
      description: 'Nota oficial publicada pela equipe gestora.',
    })

    const notes = readJsonStorage<Record<string, string>>('zelabelem_admin_notes', {})
    notes[id] = note
    writeJsonStorage('zelabelem_admin_notes', notes)

    if (isSupabaseConfigured) {
      try {
        await supabase.from('issues').update({ admin_note: note }).eq('id', id)
      } catch (err) {
        console.error('Erro ao salvar nota admin:', err)
      }
    }
  }

  // Admin: save technical routing, report, deadline & after-work image
  async function handleSaveTechnical(id: string, data: TechnicalUpdatePayload) {
    const newSlaDeadline = data.estimatedDate ? `${data.estimatedDate}T18:00:00.000Z` : undefined

    setOccurrences((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const updatedDeadline = newSlaDeadline ?? item.slaDeadline
        return {
          ...item,
          ...data,
          slaDeadline: updatedDeadline,
          slaStatus: computeSlaStatus(updatedDeadline, item.status),
        }
      })
    )

    const summaryParts: string[] = []
    if (data.secretariat) summaryParts.push(`encaminhado para ${data.secretariat}`)
    if (data.technicalReport) summaryParts.push('relatório técnico registrado')
    if (data.afterImageUrl) summaryParts.push('foto pós-obra anexada')
    if (data.estimatedDate) {
      summaryParts.push(
        `prazo ajustado para ${new Date(`${data.estimatedDate}T12:00:00`).toLocaleDateString('pt-BR')}`
      )
    }

    appendTimelineEvent(id, {
      date: new Date().toISOString(),
      actor: 'admin',
      actorName: data.technicalReportBy || adminSession?.institution || adminSession?.name || 'Equipe Técnica',
      description:
        summaryParts.length > 0
          ? `Atualização técnica: ${summaryParts.join(', ')}.`
          : 'Dados técnicos atualizados.',
    })

    const techMap = readJsonStorage<Record<string, TechnicalUpdatePayload>>('zelabelem_technical_data', {})
    techMap[id] = { ...(techMap[id] ?? {}), ...data }
    writeJsonStorage('zelabelem_technical_data', techMap)

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('issues')
          .update({
            secretariat: data.secretariat,
            technical_report: data.technicalReport,
            technical_report_by: data.technicalReportBy,
            estimated_date: data.estimatedDate,
            sla_deadline: newSlaDeadline,
            after_image_url: data.afterImageUrl,
          })
          .eq('id', id)
      } catch {
        /* ignore if extra columns haven't been migrated in Postgres yet */
      }
    }
  }

  // Citizen: save resolution evaluation feedback
  async function handleSaveCitizenFeedback(id: string, feedback: CitizenFeedback) {
    setOccurrences((prev) =>
      prev.map((item) => (item.id === id ? { ...item, citizenFeedback: feedback } : item))
    )

    appendTimelineEvent(id, {
      date: new Date().toISOString(),
      actor: 'citizen',
      actorName: currentUserName,
      description: `Cidadão avaliou a resolução: ${CITIZEN_FEEDBACK_LABELS[feedback]}.`,
    })

    const feedbackMap = readJsonStorage<Record<string, CitizenFeedback>>('zelabelem_citizen_feedback', {})
    feedbackMap[id] = feedback
    writeJsonStorage('zelabelem_citizen_feedback', feedbackMap)

    if (isSupabaseConfigured) {
      try {
        await supabase.from('issues').update({ citizen_feedback: feedback }).eq('id', id)
      } catch {
        /* ignore if extra column not yet in Postgres */
      }
    }
  }

  async function handleCreateOccurrence(newOccurrence: Occurrence) {
    setOccurrences((prev) => [newOccurrence, ...prev])

    const registerOwnership = (occId: string) => {
      setMyOccurrenceIds((prev) => {
        const next = new Set(prev)
        next.add(occId)
        writeJsonStorage('zelabelem_my_occurrence_ids', Array.from(next))
        return next
      })

      if (newOccurrence.protocol) {
        const protocolsMap = readJsonStorage<Record<string, string>>('zelabelem_protocols', {})
        protocolsMap[occId] = newOccurrence.protocol
        writeJsonStorage('zelabelem_protocols', protocolsMap)
      }
      if (newOccurrence.timeline) {
        const timelinesMap = readJsonStorage<Record<string, OccurrenceEvent[]>>('zelabelem_timelines', {})
        timelinesMap[occId] = newOccurrence.timeline
        writeJsonStorage('zelabelem_timelines', timelinesMap)
      }
      if (newOccurrence.secretariat || newOccurrence.slaDeadline) {
        const techMap = readJsonStorage<Record<string, TechnicalUpdatePayload>>('zelabelem_technical_data', {})
        techMap[occId] = {
          ...(techMap[occId] ?? {}),
          secretariat: newOccurrence.secretariat,
          estimatedDate: newOccurrence.slaDeadline?.slice(0, 10),
        }
        writeJsonStorage('zelabelem_technical_data', techMap)
      }
    }

    registerOwnership(newOccurrence.id)

    if (isSupabaseConfigured && currentUserId) {
      try {
        const dbStatus = 'aberto'
        let dbSeverity: 'critical' | 'high' | 'medium' | 'low' = 'medium'
        if (newOccurrence.severity === 'alta') dbSeverity = 'high'
        else if (newOccurrence.severity === 'baixa') dbSeverity = 'low'

        const payload = {
          title: newOccurrence.title,
          description: newOccurrence.description || null,
          address: newOccurrence.address || null,
          neighborhood: newOccurrence.neighborhood || null,
          category: newOccurrence.category,
          status: dbStatus,
          severity: dbSeverity,
          lat: newOccurrence.latitude,
          lng: newOccurrence.longitude,
          user_id: currentUserId,
          photo_url: newOccurrence.imageUrl || null,
        }

        const { data: inserted, error } = await supabase
          .from('issues')
          .insert(payload)
          .select('id')
          .single()

        if (error) throw error

        if (inserted?.id) {
          const dbId = String(inserted.id)
          registerOwnership(dbId)
          try {
            await supabase
              .from('issues')
              .update({
                protocol: newOccurrence.protocol,
                secretariat: newOccurrence.secretariat,
                sla_deadline: newOccurrence.slaDeadline,
                timeline: newOccurrence.timeline,
              })
              .eq('id', inserted.id)
          } catch {
            /* non-blocking if extended columns not in DB yet */
          }
        }

        await loadData()
      } catch (err) {
        console.error('Erro ao criar ocorrência no Supabase:', err)
        alert('Ocorrência criada localmente, mas houve um erro ao enviar para o banco de dados.')
      }
    } else {
      const list = readJsonStorage<Occurrence[]>('zelabelem_local_occurrences', [])
      writeJsonStorage('zelabelem_local_occurrences', [newOccurrence, ...list])
    }
  }

  function handleStartReport(data: Partial<Occurrence> | Record<string, unknown>) {
    setPrefilledData(data)
    setIsChatOpen(false)
    setIsModalOpen(true)
  }

  const liveSelectedMapOccurrence = useMemo(
    () =>
      selectedMapOccurrence
        ? occurrences.find((o) => o.id === selectedMapOccurrence.id) ?? selectedMapOccurrence
        : null,
    [occurrences, selectedMapOccurrence]
  )

  return (
    <div className={`dashboard ${theme}`} style={{ position: 'relative' }}>
      {/* Vídeo de fundo em loop, sem áudio */}
      <video
        autoPlay
        loop
        muted
        playsInline
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      >
        <source src="/bandeira_para.mp4" type="video/mp4" />
      </video>

      {/* Camada de escurecimento sobre o vídeo para garantir leitura dos cards */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background:
            theme === 'dark'
              ? 'linear-gradient(rgba(11, 11, 13, 0.70), rgba(11, 11, 13, 0.88))'
              : 'linear-gradient(rgba(240, 244, 248, 0.78), rgba(240, 244, 248, 0.88))',
          zIndex: 0,
          pointerEvents: 'none',
          backdropFilter: 'blur(3px)',
        }}
      />

      <div className="dashboard-content-layer" style={{ position: 'relative', zIndex: 1 }}>
        <TopBar
          search={search}
          onSearchChange={setSearch}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          userName={currentUserName}
          onLogout={handleLogout}
          isAdmin={isAdmin}
        />

        <main className="page-shell">
        {isAdmin && (
          <div className="admin-status-bar">
            <div className="admin-status-bar-left">
              <Shield size={16} className="admin-status-bar-icon" />
              <div className="admin-status-bar-info">
                <span className="admin-status-bar-title">
                  Modo <strong>{adminSession?.roleTitle || 'Gestor Geral'}</strong>
                  <span className="admin-status-bar-sub"> &bull; {adminSession?.institution || 'Prefeitura de Belém'}</span>
                </span>
                {adminSession?.email && (
                  <span className="admin-status-bar-email">{adminSession.email}</span>
                )}
              </div>
            </div>

            <div className="admin-status-bar-actions">
              <button
                type="button"
                onClick={() => setShowAdminCharts((prev) => !prev)}
                className={`admin-btn-secondary${showAdminCharts ? ' active' : ''}`}
                title="Visualizar gráficos e indicadores de inteligência urbana"
              >
                <BarChart3 size={13} />
                <span>{showAdminCharts ? 'Ocultar Gráficos' : 'Gráficos & BI'}</span>
              </button>

              {/* Menu de Exportação Unificado (PDF, Excel, CSV) */}
              <div className="admin-export-dropdown-wrap" ref={exportDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsExportOpen((prev) => !prev)}
                  className="admin-btn-export"
                  title="Exportar dados e relatórios"
                  aria-expanded={isExportOpen}
                >
                  <Download size={13} />
                  <span>Exportar ({filteredOccurrences.length})</span>
                  <ChevronDown size={12} />
                </button>

                {isExportOpen && (
                  <div className="admin-export-menu" role="menu">
                    <button
                      type="button"
                      onClick={() => {
                        setIsExportOpen(false)
                        setShowExecutiveReport(true)
                      }}
                      className="admin-export-menu-item"
                      role="menuitem"
                    >
                      <FileText size={16} className="admin-export-menu-icon" style={{ color: '#818cf8' }} />
                      <div className="admin-export-menu-text">
                        <span className="admin-export-menu-title">Relatório Executivo em PDF</span>
                        <span className="admin-export-menu-desc">Dossiê oficial com gráficos, indicadores e assinaturas</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsExportOpen(false)
                        handleExportXlsx()
                      }}
                      className="admin-export-menu-item"
                      role="menuitem"
                    >
                      <FileSpreadsheet size={16} className="admin-export-menu-icon" style={{ color: '#34d399' }} />
                      <div className="admin-export-menu-text">
                        <span className="admin-export-menu-title">Planilha Excel (.xlsx)</span>
                        <span className="admin-export-menu-desc">Colunas ajustadas, sem corte de texto e acentuação corrigida</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsExportOpen(false)
                        handleExportCsv()
                      }}
                      className="admin-export-menu-item"
                      role="menuitem"
                    >
                      <Download size={16} className="admin-export-menu-icon" style={{ color: '#60a5fa' }} />
                      <div className="admin-export-menu-text">
                        <span className="admin-export-menu-title">Arquivo CSV (.csv)</span>
                        <span className="admin-export-menu-desc">Padrão para importação em outros sistemas</span>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Unified Metrics Grid: same responsive layout for citizen and admin */}
        <div className="metrics-grid">
          {isAdmin ? (
            <>
              <MetricCard
                title="Total na base"
                value={metrics.total}
                subtitle="Ocorrências registradas"
                icon={<Activity size={18} />}
              />
              <MetricCard
                title="Taxa de resolução"
                value={`${metrics.resolutionRate}%`}
                subtitle={`${metrics.resolvedThisMonth} concluídas`}
                icon={<ShieldCheck size={18} />}
              />
              <MetricCard
                title="Em atraso (SLA)"
                value={metrics.overdue}
                subtitle="Prazo limite vencido"
                icon={<Clock3 size={18} />}
              />
              <MetricCard
                title="Em análise técnica"
                value={metrics.inAnalysis}
                subtitle="Secretarias atuando"
                icon={<FileText size={18} />}
              />
              <MetricCard
                title="Tempo médio"
                value={`${metrics.avgDays} dias`}
                subtitle="Estimativa de resolução"
                icon={<Zap size={18} />}
              />
            </>
          ) : (
            <>
              <MetricCard
                title="Ocorrências ativas"
                value={metrics.active}
                subtitle="Ainda não resolvidas"
                icon={<Activity size={18} />}
              />
              <MetricCard
                title="Resolvidas no mês"
                value={metrics.resolvedThisMonth}
                subtitle="Acompanhamento mensal"
                icon={<ShieldAlert size={18} />}
              />
              <MetricCard
                title="Tempo médio"
                value={`${metrics.avgDays} dias`}
                subtitle="Estimativa de resolução"
                icon={<Clock3 size={18} />}
              />
              <MetricCard
                title="Bairro com mais ocorrências"
                value={metrics.topNeighborhood}
                subtitle="Maior concentração"
                icon={<MapPinned size={18} />}
              />
              <MetricCard
                title="Categoria mais frequente"
                value={metrics.topCategory}
                subtitle="Problema dominante"
                icon={<AlertTriangle size={18} />}
              />
            </>
          )}
        </div>

        {/* Collapsible Analytics Charts */}
        {isAdmin && showAdminCharts && (
          <AdminAnalytics occurrences={occurrences} theme={theme} onClose={() => setShowAdminCharts(false)} />
        )}

        {/* Mobile view tabs - only visible on mobile via CSS */}
        <div className={`mobile-view-tabs ${theme}`}>
          <button
            type="button"
            className={`mobile-view-tab-btn${mobileView === 'lista' ? ' active' : ''}`}
            onClick={() => setMobileView('lista')}
          >
            <List size={15} /> Lista
          </button>
          <button
            type="button"
            className={`mobile-view-tab-btn${mobileView === 'mapa' ? ' active' : ''}`}
            onClick={() => setMobileView('mapa')}
          >
            <MapIcon size={15} /> Mapa
          </button>
        </div>

        <div className="main-grid">
          <section className={`panel${mobileView === 'mapa' ? ' panel--mobile-hidden' : ''}`}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 className="panel-title">
                  {!isAdmin && citizenTab === 'minhas' ? 'Minhas Demandas' : 'Ocorrências'}
                </h2>
                <p className="panel-subtitle">
                  {filteredOccurrences.length} resultado(s) exibido(s)
                </p>
              </div>

              {!isAdmin ? (
                <div className="citizen-tabs">
                  <button
                    type="button"
                    className={`citizen-tab-btn${citizenTab === 'todas' ? ' active' : ''}`}
                    onClick={() => setCitizenTab('todas')}
                  >
                    <ListFilter size={13} />
                    Todas ({occurrences.length})
                  </button>
                  <button
                    type="button"
                    className={`citizen-tab-btn${citizenTab === 'minhas' ? ' active' : ''}`}
                    onClick={() => setCitizenTab('minhas')}
                  >
                    <ClipboardList size={13} />
                    Minhas Demandas ({myDemands.length})
                  </button>
                </div>
              ) : (
                <div className="citizen-tabs admin-quick-tabs">
                  <button
                    type="button"
                    className={`citizen-tab-btn${adminStatusFilter === 'todos' && adminSlaFilter === 'todos' ? ' active' : ''}`}
                    onClick={() => {
                      setAdminStatusFilter('todos')
                      setAdminSlaFilter('todos')
                    }}
                  >
                    <ListFilter size={13} />
                    Todas ({occurrences.length})
                  </button>
                  <button
                    type="button"
                    className={`citizen-tab-btn${adminSlaFilter === 'atrasado' ? ' active admin-tab-overdue' : ''}`}
                    onClick={() => {
                      setAdminSlaFilter((prev) => (prev === 'atrasado' ? 'todos' : 'atrasado'))
                    }}
                    title="Filtrar ocorrências em atraso de SLA"
                  >
                    <Clock3 size={13} />
                    Atrasadas ({metrics.overdue})
                  </button>
                  <button
                    type="button"
                    className={`citizen-tab-btn${adminStatusFilter === 'em análise' ? ' active admin-tab-analysis' : ''}`}
                    onClick={() => {
                      setAdminStatusFilter((prev) => (prev === 'em análise' ? 'todos' : 'em análise'))
                    }}
                    title="Filtrar ocorrências em análise"
                  >
                    <FileText size={13} />
                    Em análise ({metrics.inAnalysis})
                  </button>
                  <button
                    type="button"
                    className={`citizen-tab-btn${adminStatusFilter === 'resolvida' ? ' active admin-tab-resolved' : ''}`}
                    onClick={() => {
                      setAdminStatusFilter((prev) => (prev === 'resolvida' ? 'todos' : 'resolvida'))
                    }}
                    title="Filtrar ocorrências resolvidas"
                  >
                    <ShieldCheck size={13} />
                    Resolvidas ({metrics.resolvedThisMonth})
                  </button>
                  <button
                    type="button"
                    className={`citizen-tab-btn${isAdminFiltersOpen ? ' active' : ''}${hasActiveAdminFilters ? ' has-filter' : ''}`}
                    onClick={() => setIsAdminFiltersOpen((prev) => !prev)}
                    title="Filtros avançados (Secretaria, Severidade, Bairro, Categoria)"
                  >
                    <SlidersHorizontal size={13} />
                    Filtros {hasActiveAdminFilters ? '•' : ''}
                  </button>
                </div>
              )}
            </div>

            {/* Admin Advanced Filter Tray (Collapsible) */}
            {isAdmin && isAdminFiltersOpen && (
              <div className="admin-filter-tray">
                <div className="admin-filter-tray-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <SlidersHorizontal size={14} color="#f59e0b" />
                    <span style={{ fontSize: 13, fontWeight: 700 }}>Filtros Avançados</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {hasActiveAdminFilters && (
                      <button
                        type="button"
                        onClick={handleResetAdminFilters}
                        className="admin-btn-secondary"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                      >
                        <RotateCcw size={11} /> Limpar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAdminFiltersOpen(false)}
                      className="admin-btn-secondary"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                    >
                      <X size={11} /> Fechar
                    </button>
                  </div>
                </div>

                <div className="admin-filter-grid">
                  {/* Secretaria Responsável */}
                  <div className="admin-filter-field">
                    <label className="admin-filter-label">Secretaria Responsável</label>
                    <select
                      value={adminSecretariatFilter}
                      onChange={(e) => setAdminSecretariatFilter(e.target.value)}
                      className="admin-filter-select"
                    >
                      <option value="todas">Todas as secretarias</option>
                      {SECRETARIATS.map((sec) => (
                        <option key={sec} value={sec}>
                          {SECRETARIAT_LABELS[sec]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Status */}
                  <div className="admin-filter-field">
                    <label className="admin-filter-label">Status</label>
                    <select
                      value={adminStatusFilter}
                      onChange={(e) => setAdminStatusFilter(e.target.value as 'todos' | Occurrence['status'])}
                      className="admin-filter-select"
                    >
                      <option value="todos">Todos os status</option>
                      <option value="aberta">Aberta</option>
                      <option value="em análise">Em análise</option>
                      <option value="resolvida">Resolvida</option>
                    </select>
                  </div>

                  {/* Prazo SLA */}
                  <div className="admin-filter-field">
                    <label className="admin-filter-label">Prazo (SLA)</label>
                    <select
                      value={adminSlaFilter}
                      onChange={(e) => setAdminSlaFilter(e.target.value as 'todos' | SlaStatus)}
                      className="admin-filter-select"
                    >
                      <option value="todos">Todos os prazos</option>
                      <option value="atrasado">Em atraso</option>
                      <option value="proximo">Próximo do limite</option>
                      <option value="no_prazo">No prazo</option>
                    </select>
                  </div>

                  {/* Severidade */}
                  <div className="admin-filter-field">
                    <label className="admin-filter-label">Severidade</label>
                    <select
                      value={adminSeverityFilter}
                      onChange={(e) => setAdminSeverityFilter(e.target.value as 'todas' | Occurrence['severity'])}
                      className="admin-filter-select"
                    >
                      <option value="todas">Todas as severidades</option>
                      <option value="alta">Alta</option>
                      <option value="média">Média</option>
                      <option value="baixa">Baixa</option>
                    </select>
                  </div>

                  {/* Bairro */}
                  <div className="admin-filter-field">
                    <label className="admin-filter-label">Bairro</label>
                    <select
                      value={adminNeighborhoodFilter}
                      onChange={(e) => setAdminNeighborhoodFilter(e.target.value)}
                      className="admin-filter-select"
                    >
                      <option value="todos">Todos os bairros</option>
                      {availableNeighborhoods.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Categoria */}
                  <div className="admin-filter-field">
                    <label className="admin-filter-label">Categoria</label>
                    <select
                      value={adminCategoryFilter}
                      onChange={(e) => setAdminCategoryFilter(e.target.value)}
                      className="admin-filter-select"
                    >
                      <option value="todas">Todas as categorias</option>
                      {availableCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Ordenação */}
                  <div className="admin-filter-field">
                    <label className="admin-filter-label">Ordenar por</label>
                    <select
                      value={adminSortBy}
                      onChange={(e) => setAdminSortBy(e.target.value as 'recentes' | 'antigas' | 'apoios')}
                      className="admin-filter-select"
                    >
                      <option value="recentes">Mais recentes</option>
                      <option value="apoios">Mais apoiadas</option>
                      <option value="antigas">Mais antigas</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Active filters summary */}
            {isAdmin && hasActiveAdminFilters && (
              <div className="admin-filter-active-summary" style={{ margin: '6px 0 10px 0' }}>
                <span style={{ fontSize: 11, opacity: 0.8 }}>Filtros ativos:</span>
                {adminSecretariatFilter !== 'todas' && (
                  <button type="button" className="admin-filter-pill" onClick={() => setAdminSecretariatFilter('todas')}>
                    Secretaria: {adminSecretariatFilter} &times;
                  </button>
                )}
                {adminStatusFilter !== 'todos' && (
                  <button type="button" className="admin-filter-pill" onClick={() => setAdminStatusFilter('todos')}>
                    Status: {adminStatusFilter} &times;
                  </button>
                )}
                {adminSlaFilter !== 'todos' && (
                  <button type="button" className="admin-filter-pill" onClick={() => setAdminSlaFilter('todos')}>
                    SLA: {SLA_STATUS_LABELS[adminSlaFilter]} &times;
                  </button>
                )}
                {adminSeverityFilter !== 'todas' && (
                  <button type="button" className="admin-filter-pill" onClick={() => setAdminSeverityFilter('todas')}>
                    Severidade: {adminSeverityFilter} &times;
                  </button>
                )}
                {adminNeighborhoodFilter !== 'todos' && (
                  <button type="button" className="admin-filter-pill" onClick={() => setAdminNeighborhoodFilter('todos')}>
                    Bairro: {adminNeighborhoodFilter} &times;
                  </button>
                )}
                {adminCategoryFilter !== 'todas' && (
                  <button type="button" className="admin-filter-pill" onClick={() => setAdminCategoryFilter('todas')}>
                    Categoria: {adminCategoryFilter} &times;
                  </button>
                )}
                {adminSortBy !== 'recentes' && (
                  <button type="button" className="admin-filter-pill" onClick={() => setAdminSortBy('recentes')}>
                    Ordem: {adminSortBy} &times;
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetAdminFilters}
                  className="admin-filter-pill"
                  style={{ background: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.4)', color: '#f87171' }}
                >
                  Limpar todos
                </button>
              </div>
            )}

            {/* Protocol quick lookup bar */}
            <div className="protocol-search-wrap">
              <Search size={14} className="protocol-search-icon" />
              <input
                type="text"
                className="protocol-search-input"
                placeholder="Consultar por protocolo (ex: BEL-2026-04821)"
                value={protocolSearch}
                onChange={(e) => setProtocolSearch(e.target.value)}
                aria-label="Consultar por número de protocolo"
              />
              {protocolSearch && (
                <button
                  type="button"
                  onClick={() => setProtocolSearch('')}
                  className="protocol-search-clear"
                  aria-label="Limpar busca por protocolo"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <OccurrenceList
              occurrences={filteredOccurrences}
              onSupport={handleSupport}
              votedByMe={votedByMe}
              myOccurrenceIds={myOccurrenceIds}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              showLastEvent={!isAdmin && citizenTab === 'minhas'}
              emptyMessage={
                !isAdmin && citizenTab === 'minhas' && !protocolSearch.trim() && !search.trim()
                  ? 'Você ainda não registrou nenhuma ocorrência neste acesso. Clique em "Reportar ocorrência" para gerar seu primeiro protocolo.'
                  : 'Nenhuma ocorrência encontrada para essa busca.'
              }
              onChangeStatus={handleChangeStatus}
              onDelete={adminSession?.role === 'fiscal' ? undefined : handleDelete}
              onEdit={handleEdit}
              onSaveNote={handleSaveNote}
              onSaveTechnical={handleSaveTechnical}
              onSaveCitizenFeedback={handleSaveCitizenFeedback}
              theme={theme}
            />
          </section>

          <section className={`panel${mobileView === 'lista' ? ' panel--mobile-hidden' : ''}`}>
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Mapa urbano</h2>
                <p className="panel-subtitle">Belém em tempo quase real</p>
              </div>
            </div>

            <div className="map-panel-body">
              <OccurrenceMap
                occurrences={filteredOccurrences}
                theme={theme}
                onSupport={handleSupport}
                votedByMe={votedByMe}
                isAdmin={isAdmin}
                onChangeStatus={handleChangeStatus}
                onMarkerClick={(occurrence) => setSelectedMapOccurrence(occurrence)}
              />
            </div>
          </section>
        </div>
      </main>

      {/* Admin cannot report occurrences — only citizens */}
      {!isAdmin && (
        <div className="floating-actions">
          <button
            type="button"
            className="chat-fab"
            onClick={() => setIsChatOpen((prev) => !prev)}
            aria-label="Abrir chat"
          >
            <MessageCircle size={18} />
          </button>

          <button
            type="button"
            className="floating-button"
            onClick={() => setIsModalOpen(true)}
          >
            <Plus size={18} />
            Reportar ocorrência
          </button>
        </div>
      )}

      {isChatOpen && !isAdmin ? (
        <UrbanAssistantChat
          onClose={() => setIsChatOpen(false)}
          onStartReport={handleStartReport}
          currentUserName={session?.user?.email?.split('@')[0] || 'Usuário'}
        />
      ) : null}

      {isModalOpen && !isAdmin ? (
        <ReportIssueModal
          onClose={() => {
            setIsModalOpen(false)
            setPrefilledData(null)
          }}
          onCreate={handleCreateOccurrence}
          initialData={prefilledData}
          theme={theme}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
        />
      ) : null}

      {/* Detail modal opened when clicking a map pin */}
      {liveSelectedMapOccurrence && (
        <OccurrenceDetailModal
          occurrence={liveSelectedMapOccurrence}
          onClose={() => setSelectedMapOccurrence(null)}
          onSupport={handleSupport}
          isSupported={votedByMe.has(liveSelectedMapOccurrence.id)}
          isAdmin={isAdmin}
          canGiveFeedback={Boolean(
            myOccurrenceIds.has(liveSelectedMapOccurrence.id) ||
              (currentUserId && liveSelectedMapOccurrence.createdBy === currentUserId)
          )}
          onChangeStatus={handleChangeStatus}
          onDelete={adminSession?.role === 'fiscal' ? undefined : handleDelete}
          onEdit={handleEdit}
          onSaveNote={handleSaveNote}
          onSaveTechnical={handleSaveTechnical}
          onSaveCitizenFeedback={handleSaveCitizenFeedback}
          theme={theme}
        />
      )}
      </div>

      {showExecutiveReport && (
        <ExecutiveReportModal
          isOpen={showExecutiveReport}
          onClose={() => setShowExecutiveReport(false)}
          occurrences={filteredOccurrences}
          adminSession={adminSession}
          activeSecretariatFilter={adminSecretariatFilter}
          theme={theme}
          onExportXlsx={handleExportXlsx}
        />
      )}
    </div>
  )
}

export default Dashboard
