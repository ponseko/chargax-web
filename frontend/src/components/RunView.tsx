import { useState, useEffect, useMemo, type ReactElement } from 'react'
import { Button } from './ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './ui/card'
import { Switch } from './ui/switch'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'
import { ArrowLeft } from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts'

interface RunDataResult {
  filename: string;
  repetitions: number;
  timesteps: number;
  metrics: Record<string, number[][]>;
}

interface MetricMeta {
  label: string;
  description: string;
  yLabel: string;
}

const METRIC_META: Record<string, MetricMeta> = {
  profit:                   { label: 'Profit',               description: 'Accumulated profit during simulation.',                     yLabel: 'Profit' },
  uncharged_percentages:    { label: 'Uncharged %',          description: 'Percentage of EVs that left without full charge.',           yLabel: 'Fraction' },
  uncharged_kw:             { label: 'Uncharged kW',         description: 'Total energy (kW) that went uncharged.',                    yLabel: 'kW' },
  charged_overtime:         { label: 'Charged Overtime',     description: 'Number of sessions that charged past desired departure.',    yLabel: 'Count' },
  charged_undertime:        { label: 'Charged Undertime',    description: 'Number of sessions that left before reaching desired SoC.',  yLabel: 'Count' },
  rejected_customers:       { label: 'Rejected Customers',   description: 'Customers rejected due to station capacity limits.',        yLabel: 'Count' },
  left_customers:           { label: 'Left Customers',       description: 'Customers that left before charging completed.',            yLabel: 'Count' },
  exceeded_capacity:        { label: 'Exceeded Capacity',    description: 'Amount by which station capacity was exceeded.',            yLabel: 'kW' },
  total_charged_kw:         { label: 'Total Charged kW',     description: 'Total energy delivered to vehicles.',                      yLabel: 'kW' },
  total_discharged_kw:      { label: 'Total Discharged kW',  description: 'Total energy discharged from vehicles (V2G).',             yLabel: 'kW' },
  episode_returns:          { label: 'Episode Returns',      description: 'Cumulative episode return across timesteps.',               yLabel: 'Return' },
  returned_episode_returns: { label: 'Returned Ep. Returns', description: 'Episode returns for completed episodes.',                  yLabel: 'Return' },
}

const LINE_COLORS = ['#4F46E5', '#E11D48', '#10B981', '#F59E0B', '#8B5CF6', '#2dd4bf', '#0ea5e9']
const DASH_PATTERNS = [undefined, '5 5', '3 3', '8 4 2 4', '10 5']

export function RunView({ filenames, onBack }: { filenames: string[], onBack: () => void }) {
  const [dataSets, setDataSets] = useState<RunDataResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [averageMode, setAverageMode] = useState(false)
  const [averageAcrossRuns, setAverageAcrossRuns] = useState(false)
  const [activeMetric, setActiveMetric] = useState<string>('profit')

  useEffect(() => {
    const fetchAllRuns = async () => {
      setLoading(true)
      setError(null)
      try {
        const results = await Promise.all(
          filenames.map(async (f) => {
            const res = await fetch(`/api/runs/${encodeURIComponent(f)}`)
            const info = await res.json()
            if (!res.ok) throw new Error(`[${f}]: ` + (info.detail || 'Failed.'))
            return info as RunDataResult
          })
        )
        setDataSets(results)
        // Default to first available metric
        const available = Object.keys(results[0]?.metrics ?? {})
        if (available.length > 0 && !available.includes('profit')) {
          setActiveMetric(available[0])
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setLoading(false)
      }
    }

    fetchAllRuns()
  }, [filenames])

  // All metric keys present in the loaded data (union across all runs)
  const availableMetrics = useMemo(() => {
    const keys = new Set<string>()
    for (const ds of dataSets) {
      for (const k of Object.keys(ds.metrics ?? {})) keys.add(k)
    }
    // Return in declared order, then any extras
    const ordered = Object.keys(METRIC_META).filter(k => keys.has(k))
    const extras = [...keys].filter(k => !METRIC_META[k])
    return [...ordered, ...extras]
  }, [dataSets])

  const buildChartData = (metricKey: string) => {
    if (!dataSets.length) return []
    const maxTimesteps = Math.max(...dataSets.map(d => d.timesteps || 0))
    if (maxTimesteps === 0) return []

    const result: Record<string, string | number>[] = []

    for (let t = 0; t < maxTimesteps; t++) {
      const dataPoint: Record<string, string | number> = { time: t }

      if (averageAcrossRuns && averageMode) {
        let grandSum = 0
        let totalCount = 0
        for (const data of dataSets) {
          const series = data.metrics?.[metricKey]
          if (!series) continue
          for (let r = 0; r < data.repetitions; r++) {
            if (series[r]?.[t] !== undefined) {
              grandSum += series[r][t]
              totalCount++
            }
          }
        }
        dataPoint[`Grand Average`] = totalCount > 0 ? grandSum / totalCount : 0
      } else {
        for (let dIdx = 0; dIdx < dataSets.length; dIdx++) {
          const data = dataSets[dIdx]
          const series = data.metrics?.[metricKey]
          if (!series) continue

          if (averageMode) {
            let sum = 0
            let count = 0
            for (let r = 0; r < data.repetitions; r++) {
              if (series[r]?.[t] !== undefined) {
                sum += series[r][t]
                count++
              }
            }
            dataPoint[`${data.filename} (Avg)`] = count > 0 ? sum / count : 0
          } else {
            for (let r = 0; r < data.repetitions; r++) {
              if (series[r]?.[t] !== undefined) {
                dataPoint[`${data.filename} [R${r + 1}]`] = series[r][t]
              }
            }
          }
        }
      }

      result.push(dataPoint)
    }

    return result
  }

  const chartData = useMemo(
    () => buildChartData(activeMetric),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dataSets, averageMode, averageAcrossRuns, activeMetric]
  )

  const finalValues = useMemo(() => {
    if (!chartData.length) return []
    const last = chartData[chartData.length - 1]
    return Object.entries(last)
      .filter(([key]) => key !== 'time')
      .map(([key, value]) => ({ label: key, value: value as number }))
  }, [chartData])

  const getLineComponents = () => {
    if (!dataSets.length) return null

    if (averageAcrossRuns && averageMode) {
      return (
        <Line
          type="monotone"
          dataKey="Grand Average"
          stroke="#111827"
          strokeWidth={4}
          dot={false}
          activeDot={{ r: 6, fill: '#111827', stroke: '#fff', strokeWidth: 2 }}
        />
      )
    }

    const lines: ReactElement[] = []

    dataSets.forEach((data, dIdx) => {
      const color = LINE_COLORS[dIdx % LINE_COLORS.length]
      const dash = DASH_PATTERNS[dIdx % DASH_PATTERNS.length]

      if (averageMode) {
        lines.push(
          <Line
            key={`${data.filename}-avg`}
            type="monotone"
            dataKey={`${data.filename} (Avg)`}
            stroke={color}
            strokeWidth={3}
            strokeDasharray={dash}
            dot={false}
            activeDot={{ r: 6, fill: color, stroke: '#fff', strokeWidth: 2 }}
          />
        )
      } else {
        for (let r = 0; r < data.repetitions; r++) {
          lines.push(
            <Line
              key={`${data.filename}-R${r}`}
              type="monotone"
              dataKey={`${data.filename} [R${r + 1}]`}
              stroke={color}
              strokeWidth={1.5}
              strokeDasharray={dash}
              dot={false}
              strokeOpacity={0.7}
            />
          )
        }
      }
    })

    return lines
  }

  const meta = METRIC_META[activeMetric] ?? { label: activeMetric, description: '', yLabel: activeMetric }

  return (
    <div className="w-full max-w-6xl fade-in flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={onBack} className="hover:bg-slate-100 hover:text-slate-900 border-slate-200">
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </Button>
        <div className="flex flex-col">
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
            {filenames.length === 1 ? filenames[0] : `${filenames.length} Selected Runs`}
          </h2>
          <p className="text-slate-500 font-medium">Run Visualization generated from Pickle state</p>
        </div>
      </div>

      <Card className="shadow-sm border-slate-200 bg-white">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
            <div>
              <CardTitle className="text-xl text-slate-800 tracking-tight">{meta.label}</CardTitle>
              <CardDescription className="text-slate-500 mt-1">{meta.description}</CardDescription>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex items-center space-x-3 bg-slate-50 p-2 px-4 rounded-full border border-slate-200 shadow-sm">
                <span className="text-sm font-medium text-slate-600">All reps</span>
                <Switch
                  checked={averageMode}
                  onCheckedChange={(val) => {
                    setAverageMode(val)
                    if (!val) setAverageAcrossRuns(false)
                  }}
                  className="data-[state=checked]:bg-indigo-600"
                />
                <span className="text-sm font-medium text-slate-600">Avg reps</span>
              </div>

              {filenames.length > 1 && (
                <div className={`flex items-center space-x-3 p-2 px-4 rounded-full border shadow-sm transition-all ${averageMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'}`}>
                  <span className="text-sm font-medium text-slate-600">Separate runs</span>
                  <Switch
                    disabled={!averageMode}
                    checked={averageAcrossRuns}
                    onCheckedChange={setAverageAcrossRuns}
                    className="data-[state=checked]:bg-emerald-600"
                  />
                  <span className="text-sm font-medium text-slate-600">Global avg</span>
                </div>
              )}
            </div>
          </div>

          {/* Metric tabs */}
          {!loading && !error && availableMetrics.length > 1 && (
            <Tabs value={activeMetric} onValueChange={setActiveMetric}>
              <TabsList className="flex-wrap h-auto gap-1 bg-slate-100 p-1 rounded-lg w-full justify-start">
                {availableMetrics.map(key => (
                  <TabsTrigger
                    key={key}
                    value={key}
                    className="text-xs px-3 py-1.5 rounded-md data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-indigo-700 data-[state=active]:font-semibold"
                  >
                    {METRIC_META[key]?.label ?? key}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
        </CardHeader>

        <CardContent className="p-6">
          {loading ? (
            <div className="h-[500px] flex items-center justify-center text-slate-400">
              Loading array data...
            </div>
          ) : error ? (
            <div className="h-[500px] flex items-center justify-center text-red-500 font-medium">
              {error}
            </div>
          ) : (
            <>
              {finalValues.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-5">
                  {finalValues.map(({ label, value }) => (
                    <div key={label} className="flex flex-col bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 min-w-[120px]">
                      <span className="text-[11px] font-medium text-slate-400 truncate max-w-[200px]" title={label}>{label}</span>
                      <span className="text-lg font-bold text-slate-800 tabular-nums">
                        {Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 3 })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            <div className="h-[500px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="time"
                    tick={{ fill: '#64748B' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    label={{ value: 'Timesteps', position: 'insideBottom', offset: -10, fill: '#64748B' }}
                  />
                  <YAxis
                    tick={{ fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    label={{ value: meta.yLabel, angle: -90, position: 'insideLeft', fill: '#64748B' }}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} />

                  {getLineComponents()}
                </LineChart>
              </ResponsiveContainer>
            </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
