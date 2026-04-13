import { useState, useEffect, useMemo } from 'react'
import { Button } from './ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './ui/card'
import { Switch } from './ui/switch'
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
  profit: number[][]; // [repetitions, timesteps]
  repetitions: number;
  timesteps: number;
}

const LINE_COLORS = ['#4F46E5', '#E11D48', '#10B981', '#F59E0B', '#8B5CF6', '#2dd4bf', '#0ea5e9']
const DASH_PATTERNS = [undefined, '5 5', '3 3', '8 4 2 4', '10 5']

export function RunView({ filenames, onBack }: { filenames: string[], onBack: () => void }) {
  const [dataSets, setDataSets] = useState<RunDataResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // UI states
  const [averageMode, setAverageMode] = useState(false)
  const [averageAcrossRuns, setAverageAcrossRuns] = useState(false) // New toggle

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
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setLoading(false)
      }
    }
    
    fetchAllRuns()
  }, [filenames])

  const chartData = useMemo(() => {
    if (!dataSets.length || !dataSets[0]) return []
    
    // Assume all runs have same timesteps (usually 288)
    const maxTimesteps = Math.max(...dataSets.map(d => d.timesteps || 0))
    if (maxTimesteps === 0) return []
    
    const result: Record<string, string | number>[] = []
    
    for (let t = 0; t < maxTimesteps; t++) {
      const dataPoint: Record<string, string | number> = { time: t }
      
      if (averageAcrossRuns && averageMode) {
        // Grand average across ALL runs and ALL repetitions
        let grandSum = 0
        let totalCount = 0
        
        for (const data of dataSets) {
          for (let r = 0; r < data.repetitions; r++) {
            if (data.profit[r] && data.profit[r][t] !== undefined) {
              grandSum += data.profit[r][t]
              totalCount++
            }
          }
        }
        dataPoint['Grand Average Profit'] = totalCount > 0 ? grandSum / totalCount : 0

      } else {
        // Non-global averaging
        for (let dIdx = 0; dIdx < dataSets.length; dIdx++) {
          const data = dataSets[dIdx]
          
          if (averageMode) {
            // Average per run
            let sum = 0
            let count = 0
            for (let r = 0; r < data.repetitions; r++) {
              if (data.profit[r] && data.profit[r][t] !== undefined) {
                sum += data.profit[r][t]
                count++
              }
            }
            dataPoint[`${data.filename} (Avg)`] = count > 0 ? sum / count : 0
          } else {
            // Every rep plotted
            for (let r = 0; r < data.repetitions; r++) {
              if (data.profit[r] && data.profit[r][t] !== undefined) {
                dataPoint[`${data.filename} [R${r + 1}]`] = data.profit[r][t]
              }
            }
          }
        }
      }
      
      result.push(dataPoint)
    }
    
    return result
  }, [dataSets, averageMode, averageAcrossRuns])

  // Figure out which lines to draw!
  const getLineComponents = () => {
    if (!dataSets.length) return null

    if (averageAcrossRuns && averageMode) {
      // Just one grand line
      return (
        <Line 
          type="monotone" 
          dataKey="Grand Average Profit" 
          stroke="#111827" 
          strokeWidth={4} 
          dot={false}
          activeDot={{ r: 6, fill: '#111827', stroke: '#fff', strokeWidth: 2 }}
        />
      )
    }

    const lines: JSX.Element[] = []
    
    dataSets.forEach((data, dIdx) => {
      const color = LINE_COLORS[dIdx % LINE_COLORS.length]
      const dash = DASH_PATTERNS[dIdx % DASH_PATTERNS.length]

      if (averageMode) {
        // Average per run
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
        // All repetitions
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
        <CardHeader className="border-b border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between pb-4 gap-4">
          <div>
            <CardTitle className="text-xl text-slate-800 tracking-tight">Profit Over Time</CardTitle>
            <CardDescription className="text-slate-500 mt-1">Accumulated profit metrics during simulation.</CardDescription>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Repetitions Toggle */}
            <div className="flex items-center space-x-3 bg-slate-50 p-2 px-4 rounded-full border border-slate-200 shadow-sm">
              <span className="text-sm font-medium text-slate-600">All reps</span>
              <Switch 
                checked={averageMode} 
                onCheckedChange={(val) => {
                  setAverageMode(val)
                  if (!val) setAverageAcrossRuns(false) // Reset global average if reps are shown
                }}
                className="data-[state=checked]:bg-indigo-600"
              />
              <span className="text-sm font-medium text-slate-600">Avg reps</span>
            </div>

            {/* Cross-Run Toggle */}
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
                    label={{ value: 'Profit', angle: -90, position: 'insideLeft', fill: '#64748B' }}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} />
                  
                  {getLineComponents()}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
