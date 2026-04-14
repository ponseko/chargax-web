import React from 'react'
import { Zap, Battery, FolderTree, Activity } from 'lucide-react'

interface StationNodeProps {
  node: any
  onChange?: (newNode: any) => void
}

function parseValue(raw: string, original: unknown): unknown {
  if (typeof original === 'boolean') {
    return raw === 'true'
  }
  if (typeof original === 'number') {
    const n = Number(raw)
    return isNaN(n) ? original : n
  }
  return raw
}

function StationNode({ node, onChange }: StationNodeProps) {
  if (!node || typeof node !== 'object') return null

  const { type, connections, ...properties } = node

  let Icon = FolderTree
  let color = "text-slate-500"
  let bgColor = "bg-slate-100"
  let borderColor = "border-slate-200"
  let headerBg = "bg-white"

  switch (type) {
    case 'ChargingStation':
      Icon = Activity
      color = "text-emerald-600"
      bgColor = "bg-emerald-100"
      borderColor = "border-emerald-200"
      headerBg = "bg-emerald-50/40"
      break
    case 'StationSplitter':
      Icon = FolderTree
      color = "text-indigo-600"
      bgColor = "bg-indigo-100"
      borderColor = "border-indigo-200"
      headerBg = "bg-indigo-50/30"
      break
    case 'EVSE':
      Icon = Zap
      color = "text-amber-500"
      bgColor = "bg-amber-100"
      borderColor = "border-amber-200"
      headerBg = "bg-amber-50/30"
      break
    case 'StationBattery':
      Icon = Battery
      color = "text-rose-500"
      bgColor = "bg-rose-100"
      borderColor = "border-rose-200"
      headerBg = "bg-rose-50/30"
      break
  }

  const handlePropertyChange = (key: string, raw: string) => {
    const newValue = parseValue(raw, node[key])
    onChange?.({ ...node, [key]: newValue })
  }

  const handleChildChange = (idx: number, newChild: any) => {
    const newConnections = [...(connections ?? [])]
    newConnections[idx] = newChild
    onChange?.({ ...node, connections: newConnections })
  }

  const isEditable = !!onChange

  return (
    <div className="flex flex-col gap-2 mt-2">
      <div className={`flex items-start gap-3 p-3 border rounded-lg shadow-sm ${headerBg} ${borderColor}`}>
        <div className={`p-2 rounded-md ${bgColor} shrink-0`}>
          <Icon className={`w-4 h-4 ${color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <span className="font-semibold text-sm text-slate-800">{type || 'Unknown Node'}</span>

          {Object.keys(properties).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
              {Object.entries(properties).map(([key, value]) => (
                <div key={key} className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-400 shrink-0">{key}</span>
                  {isEditable ? (
                    typeof value === 'boolean' ? (
                      <input
                        type="checkbox"
                        checked={value as boolean}
                        onChange={(e) => handlePropertyChange(key, String(e.target.checked))}
                        className="w-3.5 h-3.5 accent-indigo-600 cursor-pointer"
                      />
                    ) : (
                      <input
                        type={typeof value === 'number' ? 'number' : 'text'}
                        value={String(value)}
                        onChange={(e) => handlePropertyChange(key, e.target.value)}
                        className={`
                          font-mono text-[12px] text-slate-700 bg-white border rounded px-1.5 py-0.5
                          focus:outline-none focus:ring-1 focus:ring-indigo-400 focus:border-indigo-400
                          ${borderColor} min-w-0
                        `}
                        style={{ width: `${Math.max(8, String(value).length + 4)}ch` }}
                        step={typeof value === 'number' ? 'any' : undefined}
                      />
                    )
                  ) : (
                    <span className="font-mono text-[11px] text-slate-600 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100">
                      {String(value)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {Array.isArray(connections) && connections.length > 0 && (
        <div className="ml-6 pl-4 border-l-2 border-slate-100 flex flex-col gap-2">
          {connections.map((child, idx) => (
            <StationNode
              key={idx}
              node={child}
              onChange={isEditable ? (newChild) => handleChildChange(idx, newChild) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function StationVisualizer({
  layoutJson,
  onChange,
}: {
  layoutJson: string
  onChange?: (newJson: string) => void
}) {
  let parsed: any = null
  let error: string | null = null

  try {
    parsed = JSON.parse(layoutJson)
  } catch {
    error = 'Invalid JSON architecture. Cannot render visual tree.'
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-48 bg-slate-50 border border-slate-200 rounded-md border-dashed">
        <span className="text-sm font-medium text-red-500">{error}</span>
      </div>
    )
  }

  if (!parsed) return null

  const handleChange = onChange
    ? (newNode: any) => onChange(JSON.stringify(newNode, null, 2))
    : undefined

  return (
    <div className="bg-slate-50/50 rounded-md border border-slate-200 p-4 overflow-y-auto max-h-[400px]">
      {onChange && (
        <p className="text-[11px] text-slate-400 mb-2 font-medium">
          Edit values directly. Switch to JSON mode to add or remove elements.
        </p>
      )}
      <StationNode node={parsed} onChange={handleChange} />
    </div>
  )
}
