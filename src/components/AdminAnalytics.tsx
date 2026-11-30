import { useMemo, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts'
import { BarChart3, X } from 'lucide-react'
import type { Occurrence } from '../types/occurrence'

interface AdminAnalyticsProps {
  occurrences: Occurrence[]
  theme?: 'light' | 'dark'
  onClose?: () => void
}

const COLORS = ['#818cf8', '#34d399', '#fbbf24', '#f87171', '#60a5fa', '#a78bfa', '#fb923c', '#4ade80']

export default function AdminAnalytics({ occurrences, theme = 'dark', onClose }: AdminAnalyticsProps) {
  const [referenceNow] = useState(() => Date.now())
  const isDark = theme === 'dark'
  const textColor = isDark ? '#d4d4df' : '#374151'
  const mutedColor = isDark ? '#9ca3af' : '#6b7280'
  const bg = isDark ? 'rgba(20, 20, 25, 0.7)' : 'rgba(255, 255, 255, 0.95)'
  const border = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)'
  const gridStroke = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)'
  const tooltipStyle = {
    background: isDark ? '#1a1a24' : '#ffffff',
    border: `1px solid ${border}`,
    borderRadius: 10,
    fontSize: 12,
    color: textColor,
  }

  // Top 8 bairros por ocorrências pendentes
  const neighborhoodData = useMemo(() => {
    const counter = new Map<string, number>()
    occurrences
      .filter((o) => o.status !== 'resolvida')
      .forEach((o) => {
        const key = o.neighborhood || 'Não informado'
        counter.set(key, (counter.get(key) ?? 0) + 1)
      })
    return [...counter.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({
        name: name.length > 13 ? `${name.slice(0, 12)}…` : name,
        value,
      }))
  }, [occurrences])

  // Distribuição por categoria (Donut)
  const categoryData = useMemo(() => {
    const counter = new Map<string, number>()
    occurrences.forEach((o) => counter.set(o.category, (counter.get(o.category) ?? 0) + 1))
    return [...counter.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name, value]) => ({
        name: name.length > 20 ? `${name.slice(0, 19)}…` : name,
        value,
      }))
  }, [occurrences])

  // Série temporal: criadas vs resolvidas nos últimos 30 dias (agrupado por dia)
  const timelineSeriesData = useMemo(() => {
    const cutoff = referenceNow - 30 * 24 * 60 * 60 * 1000
    const bucket = new Map<string, { label: string; sortKey: number; registradas: number; resolvidas: number }>()

    occurrences.forEach((o) => {
      const createdMs = new Date(o.createdAt).getTime()
      if (!Number.isNaN(createdMs) && createdMs >= cutoff) {
        const d = new Date(createdMs)
        const key = d.toISOString().slice(0, 10)
        const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
        const entry = bucket.get(key) ?? { label, sortKey: createdMs, registradas: 0, resolvidas: 0 }
        entry.registradas += 1
        bucket.set(key, entry)
      }

      if (o.status === 'resolvida') {
        const resEvent = o.timeline?.find((t) =>
          t.description.toLowerCase().includes('resolvida')
        )
        const resMs = resEvent ? new Date(resEvent.date).getTime() : createdMs
        if (!Number.isNaN(resMs) && resMs >= cutoff) {
          const d = new Date(resMs)
          const key = d.toISOString().slice(0, 10)
          const label = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
          const entry = bucket.get(key) ?? { label, sortKey: resMs, registradas: 0, resolvidas: 0 }
          entry.resolvidas += 1
          bucket.set(key, entry)
        }
      }
    })

    return [...bucket.values()].sort((a, b) => a.sortKey - b.sortKey)
  }, [occurrences, referenceNow])

  // Carga por secretaria
  const secretariatData = useMemo(() => {
    const counter = new Map<string, { total: number; resolved: number }>()
    occurrences.forEach((o) => {
      const key = o.secretariat ?? 'Outros'
      const existing = counter.get(key) ?? { total: 0, resolved: 0 }
      existing.total += 1
      if (o.status === 'resolvida') existing.resolved += 1
      counter.set(key, existing)
    })
    return [...counter.entries()].map(([name, { total, resolved }]) => ({
      name,
      pendentes: total - resolved,
      resolvidas: resolved,
    }))
  }, [occurrences])

  const panelStyle: React.CSSProperties = {
    background: bg,
    border: `1px solid ${border}`,
    borderRadius: 16,
    padding: '16px 18px',
    boxShadow: isDark ? '0 12px 32px rgba(0,0,0,0.4)' : '0 8px 24px rgba(0,0,0,0.04)',
    backdropFilter: 'blur(15px)',
    WebkitBackdropFilter: 'blur(15px)',
  }

  return (
    <section className="admin-analytics-section" style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BarChart3 size={18} color="#818cf8" />
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: textColor }}>
            Inteligência Urbana & Analytics
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="admin-btn-secondary"
            title="Fechar painel de gráficos"
          >
            <X size={14} />
            <span>Ocultar gráficos</span>
          </button>
        )}
      </div>

      {/* Charts Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
          {/* 1. Bar chart: Top bairros pendentes */}
          <div style={panelStyle}>
            <p style={{ fontSize: 12, fontWeight: 700, color: textColor, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Top bairros por ocorrências pendentes
            </p>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={neighborhoodData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: mutedColor }} />
                <YAxis tick={{ fontSize: 10, fill: mutedColor }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" fill="#818cf8" radius={[4, 4, 0, 0]} name="Pendentes" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* 2. Donut chart: Distribuição por categoria */}
          <div style={panelStyle}>
            <p style={{ fontSize: 12, fontWeight: 700, color: textColor, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Distribuição por categoria
            </p>
            <ResponsiveContainer width="100%" height={230}>
              <PieChart margin={{ top: 0, bottom: 0 }}>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="42%"
                  innerRadius={45}
                  outerRadius={68}
                  paddingAngle={3}
                  dataKey="value"
                  nameKey="name"
                >
                  {categoryData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: unknown, name: unknown) => {
                    const totalVal = categoryData.reduce((acc, c) => acc + (c.value || 0), 0)
                    const numVal = Number(val) || 0
                    const pct = totalVal > 0 ? Math.round((numVal / totalVal) * 100) : 0
                    return [`${numVal} ocorrência(s) (${pct}%)`, String(name || '')]
                  }}
                  contentStyle={tooltipStyle}
                />
                <Legend
                  verticalAlign="bottom"
                  align="center"
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{
                    fontSize: 11,
                    color: textColor,
                    paddingTop: 10,
                    maxHeight: 65,
                    overflowY: 'auto',
                  }}
                  formatter={(value: string) => {
                    const item = categoryData.find((c) => c.name === value)
                    const totalVal = categoryData.reduce((acc, c) => acc + (c.value || 0), 0)
                    const numVal = item ? item.value : 0
                    const pct = totalVal > 0 ? Math.round((numVal / totalVal) * 100) : 0
                    return (
                      <span style={{ color: textColor, marginRight: 6 }}>
                        {value} ({pct}%)
                      </span>
                    )
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* 3. Line chart: Registradas vs Resolvidas (últimos 30 dias) */}
          <div style={panelStyle}>
            <p style={{ fontSize: 12, fontWeight: 700, color: textColor, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Registradas vs. resolvidas (30 dias)
            </p>
            <ResponsiveContainer width="100%" height={210}>
              <LineChart data={timelineSeriesData} margin={{ top: 4, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: mutedColor }} />
                <YAxis tick={{ fontSize: 10, fill: mutedColor }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 10, color: textColor }} />
                <Line type="monotone" dataKey="registradas" stroke="#818cf8" strokeWidth={2} dot={{ r: 3 }} name="Registradas" />
                <Line type="monotone" dataKey="resolvidas" stroke="#34d399" strokeWidth={2} dot={{ r: 3 }} name="Resolvidas" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* 4. Stacked bar: Desempenho por secretaria */}
          <div style={panelStyle}>
            <p style={{ fontSize: 12, fontWeight: 700, color: textColor, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Demandas por secretaria responsável
            </p>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={secretariatData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: mutedColor }} />
                <YAxis tick={{ fontSize: 10, fill: mutedColor }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 10, color: textColor }} />
                <Bar dataKey="pendentes" stackId="a" fill="#f87171" name="Pendentes" radius={[0, 0, 0, 0]} />
                <Bar dataKey="resolvidas" stackId="a" fill="#34d399" name="Resolvidas" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    )
  }
