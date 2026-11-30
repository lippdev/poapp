'use client'

import type { CSSProperties } from 'react'
import { Maximize, Minus, Plus, Lock, LockOpen } from 'lucide-react'
import { ControlButton, Panel, useReactFlow, useStore, useStoreApi, type FitViewOptions } from '@xyflow/react'

export function GraphControls({ className, style, fitViewOptions, showInteractive = true }: {
  className?: string
  style?: CSSProperties
  fitViewOptions?: FitViewOptions
  showInteractive?: boolean
}) {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const store = useStoreApi()
  const minZoomReached = useStore(s => s.transform[2] <= s.minZoom)
  const maxZoomReached = useStore(s => s.transform[2] >= s.maxZoom)
  const interactive = useStore(s => s.nodesDraggable || s.nodesConnectable || s.elementsSelectable)
  const toggle = interactive ? 'Bloquear interações' : 'Desbloquear interações'
  return (
    <Panel position="bottom-left" role="group" aria-label="Controles do grafo" className={`react-flow__controls ${className ?? ''}`} style={style}>
      <ControlButton aria-label="Ampliar" title="Ampliar" disabled={maxZoomReached} onClick={() => zoomIn()}><Plus aria-hidden /></ControlButton>
      <ControlButton aria-label="Reduzir" title="Reduzir" disabled={minZoomReached} onClick={() => zoomOut()}><Minus aria-hidden /></ControlButton>
      <ControlButton aria-label="Ajustar à tela" title="Ajustar à tela" onClick={() => fitView(fitViewOptions)}><Maximize aria-hidden /></ControlButton>
      {showInteractive && (
        <ControlButton aria-label={toggle} title={toggle} onClick={() => store.setState({
          nodesDraggable: !interactive,
          nodesConnectable: !interactive,
          elementsSelectable: !interactive,
        })}>
          {interactive ? <LockOpen aria-hidden /> : <Lock aria-hidden />}
        </ControlButton>
      )}
    </Panel>
  )
}
