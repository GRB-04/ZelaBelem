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
import {
  Printer,
  Download,
  X,
  FileText,
  Building2,
  ShieldCheck,
} from 'lucide-react'
import type { Occurrence } from '../types/occurrence'
import type { AdminSession } from '../lib/adminSession'
import {
  SECRETARIAT_LABELS,
  SLA_STATUS_LABELS,
  CITIZEN_FEEDBACK_LABELS,
  computeSlaStatus,
} from '../lib/protocol'

interface ExecutiveReportModalProps {
  isOpen: boolean
  onClose: () => void
  occurrences: Occurrence[]
  adminSession?: AdminSession | null
  activeSecretariatFilter?: string
  theme?: 'light' | 'dark'
  onExportXlsx: () => void
}

const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']

export default function ExecutiveReportModal({
  isOpen,
  onClose,
  occurrences,
  adminSession,
  activeSecretariatFilter = 'todas',
  onExportXlsx,
}: ExecutiveReportModalProps) {
  const [referenceNow] = useState(() => Date.now())
  const [reportCode] = useState(() => 'REL-BEL-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000))
  const [emissionDate] = useState(() =>
    new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  )

  // KPIs
  const kpis = useMemo(() => {
    const total = occurrences.length
    const resolvedList = occurrences.filter((o) => o.status === 'resolvida')
    const resolved = resolvedList.length
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0

    const overdue = occurrences.filter(
      (o) =>
        o.status !== 'resolvida' &&
        computeSlaStatus(o.slaDeadline, o.status, referenceNow) === 'atrasado'
    ).length

    const inAnalysis = occurrences.filter((o) => o.status === 'em análise').length

    const avgDays =
      resolvedList.length > 0
        ? Math.max(
            1,
            Math.round(
              resolvedList.reduce((sum, o) => {
                const created = new Date(o.createdAt).getTime()
                const resolvedEvent = o.timeline?.find(
                  (t) =>
                    t.description.toLowerCase().includes('resolvida') ||
                    t.description.toLowerCase().includes('concluída')
                )
                const endMs = resolvedEvent ? new Date(resolvedEvent.date).getTime() : referenceNow
                return sum + Math.max(1, (endMs - created) / (1000 * 60 * 60 * 24))
              }, 0) / resolvedList.length
            )
          )
        : 0

    return { total, resolved, resolutionRate, overdue, inAnalysis, avgDays }
  }, [occurrences, referenceNow])

  // Chart data: Top Bairros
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
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }))
  }, [occurrences])

  // Chart data: Categorias
  const categoryData = useMemo(() => {
    const counter = new Map<string, number>()
    occurrences.forEach((o) => {
      const key = o.category || 'Outros'
      counter.set(key, (counter.get(key) ?? 0) + 1)
    })
    return [...counter.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value]) => ({ name, value }))
  }, [occurrences])

  // Chart data: Tendencia 14 dias
  const monthlyTrend = useMemo(() => {
    const days = 14
    const list: { day: string; criadas: number; resolvidas: number }[] = []
    const now = new Date(referenceNow)

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dayStr = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
      const endOfDay = startOfDay + 24 * 60 * 60 * 1000

      const criadas = occurrences.filter((o) => {
        const t = new Date(o.createdAt).getTime()
        return t >= startOfDay && t < endOfDay
      }).length

      const resolvidas = occurrences.filter((o) => {
        if (o.status !== 'resolvida') return false
        const resolvedEvent = o.timeline?.find(
          (ev) =>
            ev.description.toLowerCase().includes('resolvida') ||
            ev.description.toLowerCase().includes('concluída')
        )
        const t = resolvedEvent ? new Date(resolvedEvent.date).getTime() : new Date(o.createdAt).getTime()
        return t >= startOfDay && t < endOfDay
      }).length

      list.push({ day: dayStr, criadas, resolvidas })
    }
    return list
  }, [occurrences, referenceNow])

  // Chart data: Secretarias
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

  if (!isOpen) return null

  const handlePrint = () => {
    window.print()
  }

  const secretariatFilterLabel =
    activeSecretariatFilter && activeSecretariatFilter !== 'todas'
      ? SECRETARIAT_LABELS[activeSecretariatFilter as keyof typeof SECRETARIAT_LABELS] || activeSecretariatFilter
      : 'Todas as Secretarias (Visão Consolidada Belém)'

  return (
    <div className="executive-report-overlay" role="dialog" aria-modal="true">
      <div className="executive-report-modal">
        {/* Floating action bar (Hidden on Print) */}
        <header className="executive-report-toolbar no-print">
          <div className="executive-report-toolbar-info">
            <FileText size={18} style={{ color: '#818cf8' }} />
            <div>
              <strong className="executive-report-toolbar-title">Relatório Executivo Oficial (Dossiê PDF)</strong>
              <p className="executive-report-toolbar-subtitle">
                Pré-visualização para impressão e exportação com gráficos vetoriais em alta resolução
              </p>
            </div>
          </div>
          <div className="executive-report-toolbar-actions">
            <button
              type="button"
              onClick={handlePrint}
              className="executive-report-btn executive-report-btn--primary"
              title="Abrir diálogo do navegador para Salvar em PDF ou Imprimir"
            >
              <Printer size={15} /> Imprimir / Salvar em PDF
            </button>
            <button
              type="button"
              onClick={onExportXlsx}
              className="executive-report-btn executive-report-btn--secondary"
              title="Baixar planilha Excel (.xlsx) oficial com formatação automática"
            >
              <Download size={15} /> Planilha Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="executive-report-btn executive-report-btn--close"
              title="Fechar visualização do relatório"
            >
              <X size={16} /> Fechar
            </button>
          </div>
        </header>

        {/* Printable Document Body */}
        <div className="executive-document">
          {/* Institutional Header */}
          <header className="executive-doc-header">
            <div className="executive-doc-seal">
              <div className="executive-seal-badge">
                <Building2 size={28} />
              </div>
              <div className="executive-seal-text">
                <span className="executive-seal-gov">PREFEITURA MUNICIPAL DE BELÉM</span>
                <span className="executive-seal-dept">Gabinete Municipal de Gestão Urbana e Serviços Públicos</span>
                <span className="executive-seal-system">SISTEMA INTEGRADO DE GESTÃO CÍVICA • ZELA BELÉM</span>
              </div>
            </div>
            <div className="executive-doc-meta-card">
              <div className="executive-meta-row">
                <span className="executive-meta-label">Código do Documento:</span>
                <strong className="executive-meta-val">{reportCode}</strong>
              </div>
              <div className="executive-meta-row">
                <span className="executive-meta-label">Emissão:</span>
                <span className="executive-meta-val">{emissionDate}</span>
              </div>
              <div className="executive-meta-row">
                <span className="executive-meta-label">Escopo / Secretaria:</span>
                <span className="executive-meta-val">{secretariatFilterLabel}</span>
              </div>
              <div className="executive-meta-row">
                <span className="executive-meta-label">Responsável:</span>
                <span className="executive-meta-val">
                  {adminSession?.name || 'Coordenação Geral'} ({adminSession?.institution || 'Zela Belém'})
                </span>
              </div>
            </div>
          </header>

          <div className="executive-doc-title-bar">
            <h1>RELATÓRIO TÉCNICO-EXECUTIVO DE ZELADORIA E DEMANDAS URBANAS</h1>
            <p>Dossiê analítico para auditoria, controle social e acompanhamento de obras públicas municipais</p>
          </div>

          {/* KPI Summary Cards */}
          <section className="executive-section">
            <div className="executive-section-header">
              <h2>1. Indicadores Chave de Desempenho (KPIs do Período)</h2>
            </div>
            <div className="executive-kpi-grid">
              <div className="executive-kpi-card">
                <span className="executive-kpi-label">Total de Ocorrências</span>
                <span className="executive-kpi-val text-blue">{kpis.total}</span>
                <span className="executive-kpi-sub">registros catalogados</span>
              </div>
              <div className="executive-kpi-card">
                <span className="executive-kpi-label">Taxa de Resolução</span>
                <span className="executive-kpi-val text-green">{kpis.resolutionRate}%</span>
                <span className="executive-kpi-sub">{kpis.resolved} obras concluídas</span>
              </div>
              <div className="executive-kpi-card">
                <span className="executive-kpi-label">Demandas em Atraso (SLA)</span>
                <span className="executive-kpi-val text-red">{kpis.overdue}</span>
                <span className="executive-kpi-sub">prazo limite excedido</span>
              </div>
              <div className="executive-kpi-card">
                <span className="executive-kpi-label">Em Análise Técnica</span>
                <span className="executive-kpi-val text-amber">{kpis.inAnalysis}</span>
                <span className="executive-kpi-sub">vistorias e projetos</span>
              </div>
              <div className="executive-kpi-card">
                <span className="executive-kpi-label">Tempo Médio</span>
                <span className="executive-kpi-val text-cyan">{kpis.avgDays} dias</span>
                <span className="executive-kpi-sub">resposta até conclusão</span>
              </div>
            </div>
          </section>

          {/* Analytical Charts Grid */}
          <section className="executive-section executive-section--charts">
            <div className="executive-section-header">
              <h2>2. Painel Gráfico Executivo</h2>
              <span className="executive-section-tag">Renderização Vetorial SVG de Alta Resolução</span>
            </div>
            <div className="executive-charts-grid">
              {/* Chart 1: Top Bairros */}
              <div className="executive-chart-box">
                <h3 className="executive-chart-title">Top Bairros com Demandas Pendentes</h3>
                <div className="executive-chart-wrapper">
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={neighborhoodData} layout="vertical" margin={{ left: 10, right: 20, top: 10, bottom: 0 }}>
                      <XAxis type="number" tick={{ fontSize: 10, fill: '#4b5563' }} />
                      <YAxis dataKey="name" type="category" width={85} tick={{ fontSize: 10, fill: '#1f2937' }} />
                      <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
                      <Bar dataKey="count" name="Pendências" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 2: Distribuicao por Categoria */}
              <div className="executive-chart-box">
                <h3 className="executive-chart-title">Distribuição por Categoria de Serviço</h3>
                <div className="executive-chart-wrapper">
                  <ResponsiveContainer width="100%" height={210}>
                    <PieChart margin={{ top: 0, bottom: 0 }}>
                      <Pie
                        data={categoryData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="42%"
                        innerRadius={40}
                        outerRadius={65}
                        paddingAngle={2}
                      >
                        {categoryData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: unknown, name: unknown) => {
                          const totalVal = categoryData.reduce((acc, c) => acc + (c.value || 0), 0)
                          const numVal = Number(val) || 0
                          const pct = totalVal > 0 ? Math.round((numVal / totalVal) * 100) : 0
                          return [`${numVal} ocorrência(s) (${pct}%)`, String(name || '')]
                        }}
                        contentStyle={{ fontSize: 11, borderRadius: 6 }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        align="center"
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: 9, paddingTop: 6 }}
                        formatter={(value: string) => {
                          const item = categoryData.find((c) => c.name === value)
                          const totalVal = categoryData.reduce((acc, c) => acc + (c.value || 0), 0)
                          const numVal = item ? item.value : 0
                          const pct = totalVal > 0 ? Math.round((numVal / totalVal) * 100) : 0
                          return `${value} (${pct}%)`
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 3: Tendencia 14 dias */}
              <div className="executive-chart-box">
                <h3 className="executive-chart-title">Evolução Diária (Aberturas vs. Conclusões)</h3>
                <div className="executive-chart-wrapper">
                  <ResponsiveContainer width="100%" height={190}>
                    <LineChart data={monthlyTrend} margin={{ left: 0, right: 15, top: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="day" tick={{ fontSize: 9, fill: '#4b5563' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#4b5563' }} />
                      <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
                      <Line type="monotone" dataKey="criadas" name="Criadas" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2 }} />
                      <Line type="monotone" dataKey="resolvidas" name="Concluídas" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 4: Carga por Secretaria */}
              <div className="executive-chart-box">
                <h3 className="executive-chart-title">Carga e Resoluções por Secretaria</h3>
                <div className="executive-chart-wrapper">
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={secretariatData} margin={{ left: 0, right: 15, top: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#1f2937' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#4b5563' }} />
                      <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
                      <Bar dataKey="pendentes" name="Em aberto" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="resolvidas" name="Concluídas" stackId="a" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

          {/* Table of Occurrences */}
          <section className="executive-section">
            <div className="executive-section-header">
              <h2>3. Quadro Analítico das Ocorrências ({occurrences.length} registros)</h2>
            </div>
            <div className="executive-table-container">
              <table className="executive-table">
                <thead>
                  <tr>
                    <th style={{ width: '13%' }}>Protocolo</th>
                    <th style={{ width: '10%' }}>Secretaria</th>
                    <th style={{ width: '15%' }}>Categoria</th>
                    <th style={{ width: '18%' }}>Bairro / Local</th>
                    <th style={{ width: '9%' }}>Status</th>
                    <th style={{ width: '10%' }}>Prazo SLA</th>
                    <th style={{ width: '25%' }}>Parecer Técnico Oficial</th>
                  </tr>
                </thead>
                <tbody>
                  {occurrences.map((item, idx) => {
                    const slaSt = computeSlaStatus(item.slaDeadline, item.status, referenceNow)
                    return (
                      <tr key={item.id} className={idx % 2 === 0 ? 'row-even' : 'row-odd'}>
                        <td>
                          <strong className="executive-protocol-badge">{item.protocol || item.id.slice(0, 8)}</strong>
                          <div className="executive-date-sub">
                            {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                          </div>
                        </td>
                        <td>
                          <span className="executive-sec-badge">{item.secretariat || 'Outros'}</span>
                        </td>
                        <td>
                          <div className="executive-cat-title">{item.category}</div>
                          <div className="executive-issue-title">{item.title}</div>
                        </td>
                        <td>
                          <strong>{item.neighborhood}</strong>
                          <div className="executive-address-sub">{item.address}</div>
                        </td>
                        <td>
                          <span className={`executive-status-pill status-${item.status}`}>
                            {item.status}
                          </span>
                        </td>
                        <td>
                          <span className={`executive-sla-pill sla-${slaSt}`}>
                            {item.status === 'resolvida' ? 'Concluído' : SLA_STATUS_LABELS[slaSt]}
                          </span>
                          {item.slaDeadline && (
                            <div className="executive-date-sub">
                              Limite: {new Date(item.slaDeadline).toLocaleDateString('pt-BR')}
                            </div>
                          )}
                        </td>
                        <td>
                          {item.technicalReport ? (
                            <div className="executive-report-text">
                              <p>{item.technicalReport}</p>
                              {item.technicalReportBy && (
                                <span className="executive-tech-by">Resp.: {item.technicalReportBy}</span>
                              )}
                            </div>
                          ) : (
                            <span className="executive-empty-report">Aguardando laudo técnico</span>
                          )}
                          {item.citizenFeedback && (
                            <div className="executive-feedback-tag">
                              Feedback: {CITIZEN_FEEDBACK_LABELS[item.citizenFeedback]}
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Official Sign-off Footer */}
          <footer className="executive-doc-footer">
            <div className="executive-doc-auth-clause">
              <ShieldCheck size={16} />
              <p>
                Documento emitido eletronicamente pela plataforma municipal <strong>Zela Belém</strong> em {emissionDate}.
                As informações técnicas, métricas de SLA e laudos aqui consolidados possuem fé pública para fins de controle social, prestação de contas governamentais e fiscalização orçamentária.
              </p>
            </div>
            <div className="executive-signatures-row">
              <div className="executive-signature-box">
                <div className="signature-line"></div>
                <strong>{adminSession?.name || 'Fiscal Técnico / Engenheiro'}</strong>
                <span>{adminSession?.roleTitle || 'Fiscalização Municipal de Belém'}</span>
                <span>{adminSession?.institution || 'Secretaria Competente'}</span>
              </div>
              <div className="executive-signature-box">
                <div className="signature-line"></div>
                <strong>Coordenação Geral Zela Belém</strong>
                <span>Gabinete de Governança Digital e Transparência</span>
                <span>Prefeitura Municipal de Belém</span>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  )
}
