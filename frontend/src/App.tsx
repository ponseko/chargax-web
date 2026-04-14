import { useState, useEffect } from 'react'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Textarea } from './components/ui/textarea'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './components/ui/card'
import { ScrollArea } from './components/ui/scroll-area'
import { Checkbox } from './components/ui/checkbox'
import { Zap, Server, Activity, Database, Clock, RefreshCw, BarChart2 } from 'lucide-react'
import { RunView } from './components/RunView'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs'
import { StationVisualizer } from './components/StationVisualizer'

interface RunInfo {
  filename: string
  size_bytes: number
  created_at: number
}

const DEFAULT_CONFIG = `{
  "simulation_starting_year": 2024,
  "elec_customer_sell_price": 0.75,
  "capacity_exceeded_alpha": 0.0,
  "charged_satisfaction_alpha": 0.0,
  "time_satisfaction_alpha": 0.0,
  "rejected_customers_alpha": 0.0,
  "battery_degradation_alpha": 0.0,
  "beta": 0.0,
  "num_discretization_levels": 10,
  "minutes_per_timestep": 5,
  "renormalize_currents": true,
  "allow_discharging": true,
  "price_hour_lookahead": 6
}`

const DEFAULT_STATION_LAYOUT = `{
  "type": "ChargingStation",
  "max_kw_throughput": 200.0,
  "efficiency": 1.0,
  "connections": [
    {
      "type": "StationSplitter",
      "max_kw_throughput": 650.0,
      "efficiency": 0.995,
      "connections": [
        {
          "type": "StationSplitter",
          "max_kw_throughput": 600.0,
          "efficiency": 0.995,
          "connections": [
            {
              "type": "EVSE",
              "voltage": 600.0,
              "max_current": 500.0,
              "num_chargers": 2,
              "efficiency": 0.995
            },
            {
              "type": "EVSE",
              "voltage": 600.0,
              "max_current": 500.0,
              "num_chargers": 2,
              "efficiency": 0.995
            }
          ]
        },
        {
          "type": "StationSplitter",
          "max_kw_throughput": 50.0,
          "efficiency": 0.995,
          "connections": [
            {
              "type": "EVSE",
              "voltage": 230.0,
              "max_current": 50.0,
              "num_chargers": 2,
              "efficiency": 0.995
            }
          ]
        },
        {
          "type": "StationBattery",
          "capacity_kw": 2500.0,
          "max_kw_throughput": 500.0,
          "efficiency": 0.995
        }
      ]
    }
  ]
}`

const LS_CONFIG_KEY = 'chargax_config'
const LS_LAYOUT_KEY = 'chargax_station_layout'

function App() {
  const [identifier, setIdentifier] = useState('')
  const [configText, setConfigText] = useState(
    () => localStorage.getItem(LS_CONFIG_KEY) ?? DEFAULT_CONFIG
  )
  const [stationLayoutText, setStationLayoutText] = useState(
    () => localStorage.getItem(LS_LAYOUT_KEY) ?? DEFAULT_STATION_LAYOUT
  )

  useEffect(() => { localStorage.setItem(LS_CONFIG_KEY, configText) }, [configText])
  useEffect(() => { localStorage.setItem(LS_LAYOUT_KEY, stationLayoutText) }, [stationLayoutText])
  
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  
  const [runs, setRuns] = useState<RunInfo[]>([])
  const [fetchingRuns, setFetchingRuns] = useState(false)
  
  const [selectedRuns, setSelectedRuns] = useState<string[]>([])
  const [isViewing, setIsViewing] = useState(false)

  const fetchRuns = async () => {
    setFetchingRuns(true)
    try {
      const res = await fetch('/api/runs')
      if (res.ok) {
        const data = await res.json()
        setRuns(data.runs || [])
      }
    } catch (err) {
      console.error("Failed to fetch runs", err)
    } finally {
      setFetchingRuns(false)
    }
  }

  useEffect(() => {
    fetchRuns()
    const interval = setInterval(() => {
      fetchRuns()
    }, 5000)
    return () => clearInterval(interval)
  }, [])

  const startRun = async () => {
    setLoading(true)
    setMessage('')
    
    let parsedConfig = {}
    let parsedStationLayout = null
    
    try {
      parsedConfig = JSON.parse(configText)
    } catch (e) {
      setMessage("Error: Invalid JSON in Configuration.")
      setLoading(false)
      return
    }

    if (stationLayoutText.trim()) {
      try {
        parsedStationLayout = JSON.parse(stationLayoutText)
      } catch (e) {
        setMessage("Error: Invalid JSON in Station Layout.")
        setLoading(false)
        return
      }
    }

    try {
      const res = await fetch(`/api/run_maxcharge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          identifier: identifier || undefined,
          config: parsedConfig,
          station_layout: parsedStationLayout
        })
      })
      const data = await res.json()
      
      if (res.ok) {
        setMessage(data.message || 'Run started successfully')
        setIdentifier('')
        fetchRuns()
      } else {
        setMessage(`Error: ${data.detail || 'Failed to start run'}`)
      }
    } catch (err) {
      setMessage(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setLoading(false)
    }
  }

  const toggleRunSelection = (filename: string) => {
    setSelectedRuns(prev => {
      if (prev.includes(filename)) return prev.filter(f => f !== filename)
      return [...prev, filename]
    })
  }

  if (isViewing && selectedRuns.length > 0) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 p-8 flex justify-center font-sans transition-all">
        <RunView 
          filenames={selectedRuns} 
          onBack={() => setIsViewing(false)} 
        />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-8 flex justify-center font-sans fade-in">
      <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Column: Form */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          <div className="flex items-center gap-3 px-1.5 pb-2">
            <div className="p-2.5 bg-indigo-100 rounded-xl">
              <Zap className="w-7 h-7 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-800">Chargax Web</h1>
              <p className="text-slate-500 font-medium text-sm mt-0.5">JAX-accelerated EV orchestrator</p>
            </div>
          </div>

          <Card className="shadow-sm border-slate-200 bg-white">
            <CardHeader className="pb-4 border-b border-slate-50">
              <CardTitle className="flex items-center gap-2 text-xl text-slate-800 tracking-tight">
                <Activity className="w-5 h-5 text-indigo-500" />
                Initialize Run
              </CardTitle>
              <CardDescription className="text-slate-500">Configure parameters and spin up an autonomous simulation runner.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="identifier" className="text-sm font-semibold text-slate-700">
                    Run Identifier
                  </label>
                  <Input 
                    id="identifier"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. experiment_01"
                    className="border-slate-200 focus-visible:ring-indigo-500 bg-slate-50/50"
                  />
                  <p className="text-xs text-slate-400">Optional tag to easily identify output files.</p>
                </div>
                
                <div className="space-y-2 pt-2">
                  <Tabs defaultValue="json" className="w-full">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-semibold text-slate-700">
                        Station Layout
                      </label>
                      <TabsList className="grid w-[160px] grid-cols-2 h-8 bg-slate-100/80">
                        <TabsTrigger value="json" className="text-[11px] data-[state=active]:bg-white data-[state=active]:text-indigo-700">JSON</TabsTrigger>
                        <TabsTrigger value="visual" className="text-[11px] data-[state=active]:bg-white data-[state=active]:text-indigo-700">Visual</TabsTrigger>
                      </TabsList>
                    </div>
                    <TabsContent value="json" className="space-y-2 focus-visible:outline-none">
                      <Textarea 
                        id="stationLayoutText"
                        value={stationLayoutText}
                        onChange={(e) => setStationLayoutText(e.target.value)}
                        className="font-mono text-[13px] h-[300px] border-indigo-200 focus-visible:ring-indigo-500 bg-indigo-50/30"
                      />
                      <p className="text-xs text-slate-400">Define the physical bounds and topology of EVSEs & Batteries.</p>
                    </TabsContent>
                    <TabsContent value="visual" className="focus-visible:outline-none">
                      <StationVisualizer layoutJson={stationLayoutText} onChange={setStationLayoutText} />
                    </TabsContent>
                  </Tabs>
                </div>

                <div className="space-y-2 pt-2">
                  <label htmlFor="configText" className="text-sm font-semibold text-slate-700">
                    Configuration (JSON)
                  </label>
                  <Textarea 
                    id="configText"
                    value={configText}
                    onChange={(e) => setConfigText(e.target.value)}
                    className="font-mono text-[13px] h-48 border-slate-200 focus-visible:ring-indigo-500 bg-slate-50/50"
                  />
                  <p className="text-xs text-slate-400">Override default environment kwargs.</p>
                </div>

              </div>
              
              {message && (
                <div className={`p-4 mt-2 text-sm rounded-lg border font-medium ${message.startsWith('Error') ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                  {message}
                </div>
              )}
            </CardContent>
            <CardFooter className="pt-2 pb-6 px-6 border-t border-slate-50 bg-slate-50/30 rounded-b-xl">
              <Button 
                onClick={startRun} 
                disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-5 shadow-sm transition-all"
              >
                {loading ? 'Initializing Engine...' : 'Queue Simulation Run'}
              </Button>
            </CardFooter>
          </Card>
        </div>

        {/* Right Column: History */}
        <Card className="lg:col-span-6 shadow-sm border-slate-200 bg-white h-full flex flex-col">
          <CardHeader className="border-b border-slate-100 flex flex-row items-center justify-between pb-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl text-slate-800 tracking-tight">
                <Database className="w-5 h-5 text-indigo-500" />
                Execution History
              </CardTitle>
              <CardDescription className="text-slate-500">Pickle state files populated in the ./runs directory</CardDescription>
            </div>
            
            <div className="flex gap-2">
              {selectedRuns.length > 0 && (
                <Button 
                  onClick={() => setIsViewing(true)}
                  className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold shadow-sm border border-indigo-200"
                >
                  <BarChart2 className="w-4 h-4 mr-2" />
                  Compare {selectedRuns.length} Runs
                </Button>
              )}
              <Button variant="outline" size="icon" onClick={fetchRuns} disabled={fetchingRuns} className="text-slate-500 hover:text-slate-800 bg-white border-slate-200 shadow-sm">
                <RefreshCw className={`w-4 h-4 ${fetchingRuns ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-0">
            <ScrollArea className="h-full min-h-[600px] w-full p-4">
              {runs.length === 0 ? (
                <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 py-12 gap-3">
                  <Server className="w-12 h-12 opacity-20" />
                  <p className="font-medium text-slate-500">No telemetry data recorded yet.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {runs.map((run) => (
                    <div 
                      key={run.filename} 
                      className={`flex items-center justify-between p-4 rounded-xl border transition-all ${
                        selectedRuns.includes(run.filename) 
                          ? 'bg-indigo-50/50 border-indigo-200 shadow-[0_2px_10px_-4px_rgba(79,70,229,0.15)] ring-1 ring-inset ring-indigo-500/10' 
                          : 'bg-white border-slate-200 shadow-sm hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer'
                      }`}
                      onClick={() => toggleRunSelection(run.filename)}
                    >
                      <div className="flex items-start gap-4">
                        <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                          <Checkbox 
                            checked={selectedRuns.includes(run.filename)}
                            onCheckedChange={() => toggleRunSelection(run.filename)}
                            className="border-slate-300 data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600"
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800 tracking-tight">{run.filename}</span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                              State Dump
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                            <div className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {new Date(run.created_at * 1000).toLocaleString()}
                            </div>
                            <span className="opacity-50">•</span>
                            <div className="flex items-center gap-1 text-slate-400">
                              <Database className="w-3.5 h-3.5" />
                              {(run.size_bytes / 1024 / 1024).toFixed(2)} MB
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

      </div>
    </div>
  )
}

export default App
