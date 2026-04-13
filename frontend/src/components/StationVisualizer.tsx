import React from 'react'
import { Zap, Battery, FolderTree, Activity } from 'lucide-react'

interface StationNodeProps {
  node: any
}

function StationNode({ node }: StationNodeProps) {
  if (!node || typeof node !== 'object') return null

  const { type, connections, ...properties } = node

  let Icon = FolderTree
  let color = "text-slate-500"
  let bgColor = "bg-slate-100"

  switch (type) {
    case 'ChargingStation':
      Icon = Activity
      color = "text-emerald-600"
      bgColor = "bg-emerald-100"
      break
    case 'StationSplitter':
      Icon = FolderTree
      color = "text-indigo-600"
      bgColor = "bg-indigo-100"
      break
    case 'EVSE':
      Icon = Zap
      color = "text-amber-500"
      bgColor = "bg-amber-100"
      break
    case 'StationBattery':
      Icon = Battery
      color = "text-rose-500"
      bgColor = "bg-rose-100"
      break
  }

  return (
    <div className="flex flex-col gap-2 mt-2">
      <div className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-lg shadow-sm">
        <div className={`p-2 rounded-md ${bgColor}`}>
          <Icon className={`w-4 h-4 ${color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-slate-800">{type || 'Unknown Node'}</span>
          </div>
          {Object.keys(properties).length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] font-mono">
              {Object.entries(properties).map(([key, value]) => (
                <span key={key} className="bg-slate-50 text-slate-600 px-1.5 py-0.5 rounded border border-slate-100">
                  <span className="font-medium text-slate-400">{key}:</span> {String(value)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      
      {Array.isArray(connections) && connections.length > 0 && (
        <div className="ml-6 pl-4 border-l-2 border-slate-100 flex flex-col gap-2">
          {connections.map((child, idx) => (
            <StationNode key={idx} node={child} />
          ))}
        </div>
      )}
    </div>
  )
}

export function StationVisualizer({ layoutJson }: { layoutJson: string }) {
  let parsed = null
  let error = null

  try {
    parsed = JSON.parse(layoutJson)
  } catch (e) {
    error = "Invalid JSON architecture. Cannot render visual tree."
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-48 bg-slate-50 border border-slate-200 rounded-md border-dashed">
        <span className="text-sm font-medium text-red-500">{error}</span>
      </div>
    )
  }

  if (!parsed) return null

  return (
    <div className="bg-slate-50/50 rounded-md border border-slate-200 p-4 overflow-y-auto max-h-[400px]">
      <StationNode node={parsed} />
    </div>
  )
}
