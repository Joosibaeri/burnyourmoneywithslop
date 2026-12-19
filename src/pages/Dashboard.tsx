import { useAuth } from '@/contexts/AuthContext'
import { Link, useNavigate } from 'react-router-dom'
import { useSupabase } from '@/contexts/SupabaseContext'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { TokenStats, TokenDefinitions } from '@/components/TokenStats'
import { TokenFilter } from '@/components/UsageControls'
import { TokenHistoryChart } from '@/components/TokenHistoryChart'
import { GlobalRankingPanel } from '@/components/GlobalRankingPanel'
import { Plus, TrendingUp, DollarSign, Activity, ArrowUpRight, User, Globe, Sparkles } from 'lucide-react'
import { useCallback, useState } from 'react'
import { formatCurrencyPrecise as formatCurrency, getMockStats, getMockMonthlyData } from '@/lib/utils'
import { aggregateUsage, dashboardStats, emptyStats, githubLogin, loadCustomSubscriptions, loadSubscriptions, loadUsage, recentUsageMonths, wrappedYearForDate, type DisplaySubscription, type ToolUsage } from '@/lib/data'
import { DEFAULT_TOKEN_METRIC, emptyTokenTotals, formatTokenCount, TOKEN_METRICS, tokenMetricInfo, tokenRatio, tokenValue, type TokenMetric } from '@/lib/tokens'
import { useAsyncData } from '@/hooks/useAsyncData'

export function Dashboard() {
  const { user, loading: authLoading } = useAuth()
  const { isDemoMode, supabase } = useSupabase()
  const navigate = useNavigate()
  const userId = user?.id
  const [selectedPeriod, setSelectedPeriod] = useState<'month' | 'quarter' | 'year'>('month')
  const [tokenMetric, setTokenMetric] = useState<TokenMetric>(DEFAULT_TOKEN_METRIC)
  const wrappedYear = wrappedYearForDate()

  const load = useCallback(async () => {
    if (!userId) throw new Error('Sign in to load usage.')
    const [usage, subscriptions, customSubscriptions] = await Promise.all([
      loadUsage(supabase, [userId]), loadSubscriptions(supabase, userId),
      loadCustomSubscriptions(supabase, userId),
    ])
    return { stats: dashboardStats(usage, subscriptions, new Date(), customSubscriptions), monthlyData: aggregateUsage(usage).monthlyData }
  }, [supabase, userId])
  const { data, loading, error } = useAsyncData(authLoading || isDemoMode || !userId ? null : `dashboard:${userId}`, load)
  const stats = isDemoMode ? { ...getMockStats(), totalEstimated: 202, totalSpent: 247, unknownCostEvents: 0 } : data?.stats ?? emptyStats()
  const monthlyData = isDemoMode ? getMockMonthlyData() : data?.monthlyData ?? []

  if (loading || authLoading) return <p role="status">Loading your usage…</p>
  if (error) return <Card><CardTitle>Could not load dashboard</CardTitle><p role="alert">{error}</p><Button onClick={() => window.location.reload()}>Retry</Button></Card>

  const periodData = isDemoMode ? monthlyData.slice(- (selectedPeriod === 'month' ? 1 : selectedPeriod === 'quarter' ? 3 : 12)) : recentUsageMonths(monthlyData, selectedPeriod === 'month' ? 1 : selectedPeriod === 'quarter' ? 3 : 12)
  const tokenInfo = tokenMetricInfo(tokenMetric)
  const selectedTokens = tokenValue(stats.tokenTotals, tokenMetric)
  const now = new Date()
  const previousMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7)
  const previousTokens = tokenValue(monthlyData.find(month => month.month === previousMonth)?.tokenTotals ?? emptyTokenTotals(), tokenMetric)
  const tokensChange = previousTokens > 0n ? { value: tokenRatio(selectedTokens - previousTokens, previousTokens) * 100, positive: selectedTokens >= previousTokens } : null

  return (
    <div>
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: 8 }}>
          Welcome back, {githubLogin(user) || 'friend'} 👋
        </h1>
        <p style={{ color: 'var(--fg-muted)' }}>
          Here's your AI coding cost overview
        </p>
      </div>

      {wrappedYear !== null && (
        <Card style={{ marginBottom: 24, borderColor: 'var(--accent)', background: 'linear-gradient(120deg, var(--accent-bg), var(--bg-card))' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <CardTitle><Sparkles size={20} style={{ verticalAlign: 'middle', marginRight: 8, color: 'var(--accent)' }} />Your {wrappedYear} is ready</CardTitle>
              <CardDescription>Take a quick animated look back at your year in tokens, tools and spending.</CardDescription>
            </div>
            <Button onClick={() => navigate(`/wrapped/${wrappedYear}`)}>Open your Wrapped</Button>
          </div>
        </Card>
      )}

      {!isDemoMode && stats.totalTokens === 0 && <p style={{ marginBottom: 24, color: 'var(--fg-muted)' }}>No usage recorded this month. <Link to="/settings?tab=subscriptions">Choose your subscriptions</Link> and <Link to="/settings?tab=plugins">install a tool collector</Link> to get started.</p>}
      {!!stats.unknownCostEvents && <p style={{ marginBottom: 24, color: 'var(--fg-muted)' }}>Cost data is incomplete: {stats.unknownCostEvents} requests have missing or hidden pricing. Unavailable pricing is not free usage.</p>}

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: 20,
        marginBottom: 32,
      }}>
        <StatCard
          title="Cost"
          value={formatCurrency(stats.totalSpent + stats.totalEstimated)}
          change={stats.spentChange}
          icon={DollarSign}
          iconColor="var(--accent)"
          subtitle="Usage and subscription costs · UTC month"
        />
        <StatCard
          title="Tokens"
          value={formatTokenCount(selectedTokens)}
          change={tokensChange}
          icon={Activity}
          iconColor="#60a5fa"
          subtitle={`${tokenInfo.label} · UTC month · exact count`}
        />

      </div>

      <Card style={{ marginBottom: 24 }}>
        <CardHeader>
          <div className="card-heading">
            <div><CardTitle>Exact Token Statistics</CardTitle><CardDescription>Every reported category for the current UTC month—no abbreviated or rounded token totals</CardDescription></div>
            <TokenFilter metric={tokenMetric} onChange={setTokenMetric} />
          </div>
        </CardHeader>
        <CardContent><TokenStats tokens={stats.tokenTotals} selectedMetric={tokenMetric} /><TokenDefinitions /></CardContent>
      </Card>

      <div className="usage-layout">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Card>
            <CardHeader>
              <div className="card-heading">
                <div>
                  <CardTitle>Monthly Cost</CardTitle>
                  <CardDescription>Combined usage and subscription cost by month</CardDescription>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['month', 'quarter', 'year'] as const).map((period) => (
                    <button
                      key={period}
                      onClick={() => setSelectedPeriod(period)}
                      aria-pressed={selectedPeriod === period}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.8125rem',
                        fontWeight: 500,
                        color: selectedPeriod === period ? 'var(--bg)' : 'var(--fg-muted)',
                        background: selectedPeriod === period ? 'var(--accent)' : 'transparent',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {period.charAt(0).toUpperCase() + period.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <CostChart data={periodData} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Monthly Tokens</CardTitle><CardDescription>{tokenInfo.description} · Same history window as Monthly Cost</CardDescription></CardHeader>
            <CardContent><TokenHistoryChart data={periodData} metric={tokenMetric} /></CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <CardTitle>Tools</CardTitle>
                  <CardDescription>Exact token counts and cost by tool; subscription cost is split evenly across tools · Selected category: {tokenInfo.label}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ToolBreakdown tools={stats.toolBreakdown} metric={tokenMetric} />
            </CardContent>
          </Card>
          <GlobalRankingPanel metric={tokenMetric} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Card>
            <CardHeader>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <CardTitle>Subscriptions</CardTitle>
                  <CardDescription>Selected prices included in cost for months with relevant usage</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <SubscriptionList subscriptions={stats.subscriptions} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Button variant="outline" onClick={() => navigate('/groups?create=1')} style={{ justifyContent: 'flex-start' }}>
                <Plus size={18} /> Create a Group
              </Button>
              <Button variant="ghost" onClick={() => navigate('/groups')} style={{ justifyContent: 'flex-start' }}>
                <ArrowUpRight size={18} /> Invite Friends
              </Button>
              <Button variant="ghost" onClick={() => navigate('/settings?tab=plugins')} style={{ justifyContent: 'flex-start' }}>
                <Activity size={18} /> Connect a Tool
              </Button>
              <Button variant="ghost" onClick={() => navigate('/ranking')} style={{ justifyContent: 'flex-start' }}><Globe size={18} /> Global Ranking</Button>
              <Link to={`/@${githubLogin(user) || 'joosibaeri'}`} style={{ textDecoration: 'none' }}>
                <Button variant="ghost" style={{ justifyContent: 'flex-start' }}>
                  <User size={18} /> View Your Profile
                </Button>
              </Link>
            </CardContent>
          </Card>

          {isDemoMode && (
            <Card style={{ background: 'var(--accent-bg)', borderColor: 'var(--accent)' }}>
              <CardHeader>
                <CardTitle>Demo Mode</CardTitle>
                <CardDescription>
                  <span style={{ color: 'var(--accent)' }}>
                    Connect Supabase to start tracking real usage.{' '}
                    <a href="https://github.com/Joosibaeri/burnyourmoneywithslop#development" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', fontWeight: 600 }}>Configuration guide →</a>
                  </span>
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({
  title,
  value,
  change,
  icon: Icon,
  iconColor,
  subtitle,
}: {
  title: string
  value: string
  change: { value: number; positive: boolean } | null
  icon: React.ComponentType<{ size?: number; color?: string }>
  iconColor: string
  subtitle: string
}) {
  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <div>
          <p style={{ color: 'var(--fg-muted)', fontSize: '0.8125rem', fontWeight: 500, marginBottom: 4 }}>
            {title}
          </p>
          <p style={{ fontSize: 'clamp(1.25rem, 2vw, 2rem)', fontWeight: 700, color: 'var(--fg)', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{value}</p>
          {subtitle && (
            <p style={{ color: 'var(--fg-subtle)', fontSize: '0.8125rem', marginTop: 4 }}>{subtitle}</p>
          )}
        </div>
        <div style={{
          width: 48, height: 48,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `${iconColor}15`,
          borderRadius: 'var(--radius-sm)',
        }}>
          <Icon size={24} color={iconColor} />
        </div>
      </div>
      {change && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <TrendingUp
            size={14}
            color={change.positive ? 'var(--success)' : 'var(--danger)'}
          />
          <span style={{
            color: change.positive ? 'var(--success)' : 'var(--danger)',
            fontSize: '0.8125rem',
            fontWeight: 600,
          }}>
            {change.positive ? '+' : ''}{change.value.toFixed(1)}%
          </span>
          <span style={{ color: 'var(--fg-subtle)', fontSize: '0.8125rem' }}>vs last period</span>
        </div>
      )}
    </Card>
  )
}

function CostChart({ data }: { data: Array<{ month: string; spent: number; tokens: number; estimated: number }> }) {
  if (!data.length) return <p style={{ color: 'var(--fg-muted)' }}>No usage recorded yet.</p>
  const maxSpent = Math.max(...data.map(d => d.spent + d.estimated), 1)
  const height = 200
  const paddingTop = 20
  const paddingBottom = 30
  const chartHeight = height - paddingTop - paddingBottom
  const barWidth = 40
  const gap = (data.length > 1) ? (500 - barWidth * data.length) / (data.length - 1) : 0

  return (
    <div>
      <svg width="100%" height={height} viewBox="0 0 580 200" style={{ display: 'block' }} aria-label="Cost by month">
        <defs>
          <linearGradient id="spentGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.8} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.2} />
          </linearGradient>
        </defs>
        {data.map((d, i) => {
          const x = i * (barWidth + gap) + 40
          const totalCost = d.spent + d.estimated
          const costHeight = (totalCost / maxSpent) * chartHeight
          const y = height - paddingBottom - costHeight

          return (
            <g key={d.month}>
              <rect
                x={x + barWidth / 4}
                y={y}
                width={barWidth / 2}
                height={costHeight}
                fill="url(#spentGradient)"
                rx={4}
              />
              <text
                x={x + barWidth / 2}
                y={height - 8}
                textAnchor="middle"
                fill="var(--fg-subtle)"
                fontSize="11"
                fontFamily="Space Grotesk"
              >
                {d.month}
              </text>
            </g>
          )
        })}
      </svg>
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        gap: 24,
        paddingTop: 8,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--fg-muted)' }}>
          <div style={{ width: 12, height: 12, background: 'var(--accent)', borderRadius: 2 }} />
          <span>Cost</span>
        </div>
      </div>
    </div>
  )
}

function ToolBreakdown({ tools, metric }: { tools: ToolUsage[]; metric: TokenMetric }) {
  if (!tools.length) return <p style={{ color: 'var(--fg-muted)' }}>No tool usage recorded yet.</p>
  const columns = [tokenMetricInfo(metric), ...TOKEN_METRICS.filter(option => option.id !== metric)]
  return (
    <div className="table-scroll" role="region" aria-label="Exact tool token counts" tabIndex={0}>
      <table className="stats-table">
        <thead><tr><th scope="col">Tool</th>{columns.map(column => <th key={column.id} scope="col" className={column.id === metric ? 'selected-metric' : ''}>{column.label} tokens</th>)}<th scope="col">Cost</th></tr></thead>
        <tbody>{tools.map(tool => <tr key={tool.name}>
          <th scope="row" style={{ color: tool.color, whiteSpace: 'nowrap' }}>{tool.name}</th>
          {columns.map(column => <td key={column.id} className={column.id === metric ? 'selected-metric' : ''}>{formatTokenCount(tokenValue(tool.tokenTotals, column.id))}</td>)}
          <td>{formatCurrency(tool.cost)}{tool.unknownCostEvents ? ' (partial)' : ''}</td>
        </tr>)}</tbody>
      </table>
    </div>
  )
}

function SubscriptionList({ subscriptions }: { subscriptions: DisplaySubscription[] }) {
  if (!subscriptions.length) return <Link to="/settings?tab=subscriptions">Select your subscriptions</Link>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {subscriptions.map((sub) => (
        <div key={sub.id ?? sub.name} style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '12px',
          background: 'var(--bg)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)',
        }}>
          <div style={{
            width: 40, height: 40,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: sub.active ? 'var(--success-bg)' : 'var(--bg-elevated)',
            border: `1px solid ${sub.active ? 'var(--success)' : 'var(--border)'}`,
            borderRadius: 'var(--radius-sm)',
          }}>
            <span style={{
              fontSize: '1.25rem',
              color: sub.active ? 'var(--success)' : 'var(--fg-subtle)',
            }}>{sub.active ? '✓' : '○'}</span>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 600 }}>{sub.name}</span>
              <Badge variant="subscription" size="sm">{sub.tier}</Badge>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--fg-subtle)', marginTop: 2 }}>
              {sub.tools.join(', ')}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 600, fontSize: '1rem' }}>{formatCurrency(sub.cost)}/mo</div>
            <div style={{ fontSize: '0.75rem', color: sub.active ? 'var(--success)' : 'var(--fg-subtle)' }}>
              {sub.active ? 'Active' : 'Inactive'}
            </div>
          </div>
        </div>
      ))}
      <div style={{
        marginTop: 8,
        paddingTop: 12,
        borderTop: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        fontWeight: 700,
        fontSize: '1rem',
      }}>
        <span>Selected Monthly Total</span>
        <span>{formatCurrency(subscriptions.filter(s => s.active).reduce((sum, s) => sum + s.cost, 0))}</span>
      </div>
    </div>
  )
}
