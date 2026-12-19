import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Flame, Share2, Sparkles, Trophy } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useSupabase } from '@/contexts/SupabaseContext'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useAsyncData } from '@/hooks/useAsyncData'
import { githubLogin, loadOwnWrapped, loadPublicWrapped, validWrappedYear, wrappedYearStats, type WrappedData } from '@/lib/data'
import { formatCurrencyPrecise, getMockMonthlyData } from '@/lib/utils'
import { demoTokenTotals, formatTokenCount, tokenValue } from '@/lib/tokens'
import './Wrapped.css'

function demoWrappedData(username: string, year: number): WrappedData {
  const monthly = getMockMonthlyData().map(row => ({ ...row, month: row.month.slice(0, 7) }))
  const usage = monthly.map((row, index) => ({
    user_id: 'demo', month: `${row.month}-01T00:00:00Z`, tool: ['claude-code', 'cursor', 'opencode', 'codex'][index % 4],
    total_tokens: row.tokens, total_tokens_exact: String(row.tokens), input_tokens: String(demoTokenTotals(row.tokens).input),
    output_tokens: String(demoTokenTotals(row.tokens).output), reasoning_tokens: String(demoTokenTotals(row.tokens).reasoning),
    cache_read_tokens: String(demoTokenTotals(row.tokens).cacheRead), cache_write_tokens: String(demoTokenTotals(row.tokens).cacheWrite),
    real_cost_usd: row.spent, total_estimated_cost: row.estimated, unknown_cost_events: 0,
  }))
  return {
    profile: { id: 'demo', github_login: username, display_name: 'Demo User', avatar_url: '', stats_public: true, created_at: null },
    stats: wrappedYearStats(usage, year),
    comparison: { userTokens: '47800000', worldwideAverageTokens: '62300000', worldwideTotalTokens: '4984000000', publicUsers: 80, rank: 34, percentile: 58, hasPublicUsage: true },
  }
}

export function Wrapped({ publicView = false }: { publicView?: boolean }) {
  const { year: yearParam, handle: handleParam } = useParams<{ year: string; handle?: string }>()
  const { user, loading: authLoading } = useAuth()
  const { supabase, isDemoMode } = useSupabase()
  const navigate = useNavigate()
  const year = Number(yearParam)
  const username = handleParam?.replace(/^@/, '') ?? ''
  const userId = user?.id
  const [slide, setSlide] = useState(0)
  const [shareMessage, setShareMessage] = useState('')
  const load = useCallback(async () => {
    if (!validWrappedYear(year)) throw new Error('Choose a valid Wrapped year.')
    if (isDemoMode) return demoWrappedData(publicView ? username || 'joosibaeri' : githubLogin(user) || 'joosibaeri', year)
    if (publicView) return username ? loadPublicWrapped(supabase, username, year) : null
    if (!userId) throw new Error('Sign in to view your Wrapped.')
    return loadOwnWrapped(supabase, userId, year)
  }, [year, isDemoMode, publicView, username, supabase, user, userId])
  const { data, loading, error } = useAsyncData(authLoading && !publicView ? null : `wrapped:${publicView ? username.toLowerCase() : userId}:${year}:${publicView}`, load)

  const slides = useMemo(() => data ? makeSlides(data, year) : [], [data, year])
  useEffect(() => {
    if (data && !publicView && userId) window.localStorage.setItem(`wrapped-seen-${userId}-${year}`, 'true')
  }, [data, publicView, userId, year])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') setSlide(current => Math.min(current + 1, slides.length - 1))
      if (event.key === 'ArrowLeft') setSlide(current => Math.max(current - 1, 0))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [slides.length])

  if (loading || (authLoading && !publicView)) return <p role="status">Loading your Wrapped…</p>
  if (error) return <Card><h1>Couldn’t load Wrapped</h1><p role="alert" style={{ marginTop: 8, color: 'var(--fg-muted)' }}>{error}</p><Button style={{ marginTop: 16 }} onClick={() => navigate('/')}>Back to dashboard</Button></Card>
  if (!data) return <div style={{ maxWidth: 620, margin: '8vh auto', textAlign: 'center' }}><h1>Wrapped isn’t public</h1><p style={{ color: 'var(--fg-muted)', margin: '12px 0 24px' }}>This Wrapped link is unavailable. The owner may have made their statistics private or the username may be incorrect.</p><Link to="/">Go home</Link></div>

  const publicProfile = publicView || data.profile.stats_public
  const shareUrl = publicProfile && data.profile.github_login
    ? `${window.location.origin}/wrapped/${year}/${encodeURIComponent(data.profile.github_login)}`
    : ''
  const copyShare = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setShareMessage('Public Wrapped link copied.')
    } catch {
      setShareMessage('Could not copy automatically. Copy the link from your browser address bar.')
    }
  }
  const shareNative = async () => {
    if (!shareUrl) return
    if (navigator.share) {
      try { await navigator.share({ title: `${data.profile.display_name || data.profile.github_login}'s ${year} Slop Wrapped`, url: shareUrl }) }
      catch { /* The user may dismiss the native share sheet. */ }
    } else await copyShare()
  }

  return <main className="wrapped-page" aria-label={`${year} Wrapped`}>
    <div className="wrapped-topline">
      <Button variant="ghost" size="sm" onClick={() => navigate(publicView ? `/@${data.profile.github_login}` : '/')}><ArrowLeft size={17} /> {publicView ? 'Profile' : 'Dashboard'}</Button>
      <span className="wrapped-counter">{String(slide + 1).padStart(2, '0')} <span>/ {String(slides.length).padStart(2, '0')}</span></span>
    </div>
    <div className="wrapped-progress" aria-label={`Slide ${slide + 1} of ${slides.length}`}>
      {slides.map((item, index) => <button key={item.title} aria-label={`Go to slide ${index + 1}`} aria-current={index === slide ? 'step' : undefined} onClick={() => setSlide(index)} style={{ '--progress': index < slide ? '100%' : index === slide ? '50%' : '0%' } as React.CSSProperties} />)}
    </div>
    <section className={`wrapped-story wrapped-theme-${slide % 4}`} key={`${year}-${slide}`} aria-live="polite">
      <div className="wrapped-orbit wrapped-orbit-one" />
      <div className="wrapped-orbit wrapped-orbit-two" />
      <div className="wrapped-story-content">
        <p className="wrapped-kicker"><Sparkles size={15} /> {publicView ? `${year} SLOP WRAPPED` : `YOUR ${year} SLOP WRAPPED`}</p>
        {slides[slide]?.content}
      </div>
      <div className="wrapped-nav">
        <Button variant="secondary" onClick={() => setSlide(current => Math.max(current - 1, 0))} disabled={slide === 0}><ChevronLeft size={18} /> Back</Button>
        {slide < slides.length - 1
          ? <Button onClick={() => setSlide(current => Math.min(current + 1, slides.length - 1))}>Next <ChevronRight size={18} /></Button>
          : <div className="wrapped-share-actions">
            <Button variant="secondary" onClick={copyShare} disabled={!shareUrl}><Share2 size={17} /> Copy public link</Button>
            <Button onClick={shareNative} disabled={!shareUrl}>Share Wrapped <Share2 size={17} /></Button>
          </div>}
      </div>
    </section>
    {!publicProfile && !publicView && <p className="wrapped-privacy-note">Your statistics are private, so this Wrapped is only visible to you. To share a public link, enable public statistics in <Link to="/settings">Settings</Link>.</p>}
    {shareMessage && <p className="wrapped-share-status" role="status">{shareMessage}</p>}
    {isDemoMode && <p className="wrapped-demo-note">Demo Wrapped · sample data only</p>}
  </main>
}

function makeSlides(data: WrappedData, year: number) {
  const { stats, profile } = data
  const name = profile.display_name || profile.github_login || 'friend'
  const tokenTotal = tokenValue(stats.tokenTotals, 'total')
  const uncachedTotal = tokenValue(stats.tokenTotals, 'input_output')
  const months = stats.monthlyData
  const busiestMonth = months.reduce<(typeof months)[number] | undefined>((best, month) => !best || tokenValue(month.tokenTotals, 'total') > tokenValue(best.tokenTotals, 'total') ? month : best, undefined)
  const tool = stats.toolBreakdown.reduce<(typeof stats.toolBreakdown)[number] | undefined>((best, current) => !best || tokenValue(current.tokenTotals, 'total') > tokenValue(best.tokenTotals, 'total') ? current : best, undefined)
  const comparison = data.comparison
  const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })
  const recordedDays = months.filter(month => tokenValue(month.tokenTotals, 'total') > 0n).length
  const hasUsage = tokenTotal > 0n
  const monthlyMax = months.reduce((max, month) => tokenValue(month.tokenTotals, 'total') > max ? tokenValue(month.tokenTotals, 'total') : max, 0n)
  return [
    { title: 'Hello', content: <><h1 className="wrapped-title">Hey, {name}.</h1><p className="wrapped-copy">Your {year} in AI coding had a little… <em>token activity.</em></p><div className="wrapped-icon-bubble"><Flame size={44} /></div><p className="wrapped-footnote">A year of prompts, context, cache, and ambitious autocomplete.</p></> },
    { title: 'Tokens', content: <><p className="wrapped-eyebrow">THE BIG NUMBER</p><p className="wrapped-big-number">{formatTokenCount(tokenTotal)}</p><h2 className="wrapped-heading">tokens burned.</h2><p className="wrapped-copy">{hasUsage ? `${formatTokenCount(uncachedTotal)} uncached input + output tokens, with cache counted separately.` : 'No usage was recorded for this year. Get a collector running and come back next time.'}</p><TokenSparkline months={months} max={monthlyMax} /></> },
    { title: 'Peak month', content: <><p className="wrapped-eyebrow"><CalendarDays size={16} /> YOUR PEAK MONTH</p><h2 className="wrapped-title wrapped-title-compact">{busiestMonth && hasUsage ? monthName(busiestMonth.month) : 'A fresh start'}</h2><p className="wrapped-big-number">{formatTokenCount(busiestMonth ? tokenValue(busiestMonth.tokenTotals, 'total') : 0n)}</p><p className="wrapped-copy">tokens in your biggest month{busiestMonth && hasUsage ? `, out of ${recordedDays} active ${recordedDays === 1 ? 'month' : 'months'}.` : '.'}</p><MonthBars months={months} max={monthlyMax} /></> },
    { title: 'Your tools', content: <><p className="wrapped-eyebrow"><Trophy size={16} /> YOUR GO-TO TOOL</p><h2 className="wrapped-title wrapped-title-compact">{tool?.name ?? 'No tool yet'}</h2><p className="wrapped-big-number">{formatTokenCount(tool ? tokenValue(tool.tokenTotals, 'total') : 0n)}</p><p className="wrapped-copy">tokens through {tool?.name ?? 'your coding tools'}.</p><div className="wrapped-tool-list">{stats.toolBreakdown.slice().sort((a, b) => tokenValue(b.tokenTotals, 'total') > tokenValue(a.tokenTotals, 'total') ? 1 : -1).map(item => <div className="wrapped-tool-row" key={item.name}><span><i style={{ background: item.color }} />{item.name}</span><strong>{formatTokenCount(tokenValue(item.tokenTotals, 'total'))}</strong></div>)}</div></> },
    { title: 'The bill', content: <><p className="wrapped-eyebrow">THE MONEY SIDE</p><h2 className="wrapped-title wrapped-title-compact">You showed up.</h2><div className="wrapped-money-grid"><div><span>Recorded subscriptions</span><strong>{formatCurrencyPrecise(stats.totalSpent)}</strong></div><div><span>Estimated model cost</span><strong>{formatCurrencyPrecise(stats.totalEstimated)}</strong></div></div><p className="wrapped-copy">Subscription spending is based on your recorded plans. Model cost is an estimate—not an extra invoice.</p>{stats.unknownCostEvents > 0 && <p className="wrapped-footnote">{stats.unknownCostEvents.toLocaleString()} requests had unavailable model pricing, so estimates are partial.</p>}</> },
    { title: 'Worldwide', content: <WorldwideComparison comparison={comparison} userTokens={tokenTotal} /> },
    { title: 'Finale', content: <><p className="wrapped-eyebrow">THAT’S A WRAP</p><h2 className="wrapped-title">Same time next year?</h2><p className="wrapped-copy">Your {year} recap: <strong>{formatTokenCount(tokenTotal)} tokens</strong>, {recordedDays} active {recordedDays === 1 ? 'month' : 'months'}, and {formatCurrencyPrecise(stats.totalSpent)} in recorded subscriptions.</p><div className="wrapped-finale-stamp"><Flame size={28} /> {year} · TOKEN ROASTER</div><p className="wrapped-footnote">Only aggregate usage is shown. No prompts, code, or session details.</p></> },
  ]
}

function WorldwideComparison({ comparison, userTokens }: { comparison: WrappedData['comparison']; userTokens: bigint }) {
  if (!comparison) return <><p className="wrapped-eyebrow"><Trophy size={16} /> WORLDWIDE COMPARISON</p><h2 className="wrapped-title wrapped-title-compact">Your global snapshot.</h2><p className="wrapped-copy">Worldwide comparison is temporarily unavailable. Your personal year recap is still complete.</p></>
  const aboveAverage = userTokens >= BigInt(comparison.worldwideAverageTokens)
  const cohortCount = comparison.publicUsers + (comparison.hasPublicUsage ? 0 : 1)
  return <>
    <p className="wrapped-eyebrow"><Trophy size={16} /> WORLDWIDE COMPARISON</p>
    <h2 className="wrapped-title wrapped-title-compact">You’re in the mix.</h2>
    <p className="wrapped-big-number">#{comparison.rank.toLocaleString()}</p>
    <p className="wrapped-copy">of {cohortCount.toLocaleString()} profiles in the yearly comparison cohort.</p>
    <div className="wrapped-world-stats">
      <div><strong>{formatTokenCount(BigInt(comparison.worldwideAverageTokens))}</strong><span>average tokens per public user</span></div>
      <div><strong>{aboveAverage ? 'Above' : 'Below'} average</strong><span>{aboveAverage ? 'You out-tokened the cohort average.' : 'A little below the cohort average.'}</span></div>
    </div>
    <p className="wrapped-footnote">Everyone else counted here has public statistics and recorded usage. Your own usage is included even when your statistics are private; no other private user’s usage is counted.</p>
  </>
}

function TokenSparkline({ months, max }: { months: WrappedData['stats']['monthlyData']; max: bigint }) {
  const points = months.map((month, index) => {
    const x = months.length <= 1 ? 50 : index / (months.length - 1) * 100
    const value = tokenValue(month.tokenTotals, 'total')
    const y = max === 0n ? 86 : 86 - Number(value * 70n / max)
    return `${x},${y}`
  }).join(' ')
  return <svg className="wrapped-sparkline" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Monthly token usage trend"><polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" /><line x1="0" y1="88" x2="100" y2="88" stroke="currentColor" opacity=".25" vectorEffect="non-scaling-stroke" /></svg>
}

function MonthBars({ months, max }: { months: WrappedData['stats']['monthlyData']; max: bigint }) {
  const labels = months.map(month => monthNameShort(month.month))
  return <div className="wrapped-month-bars" aria-label="Monthly tokens">
    {months.map((month, index) => {
      const value = tokenValue(month.tokenTotals, 'total')
      const height = max > 0n ? Math.max(value > 0n ? 6 : 2, Number(value * 100n / max)) : 2
      return <div className="wrapped-month-column" key={month.month} title={`${labels[index]}: ${formatTokenCount(value)} tokens`}><span style={{ height: `${height}%` }} /><small>{labels[index]}</small></div>
    })}
  </div>
}

function monthNameShort(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'narrow', timeZone: 'UTC' })
}
