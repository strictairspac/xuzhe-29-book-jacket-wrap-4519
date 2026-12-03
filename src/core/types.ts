export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'

/** 签发需要核对的纸样规格与参检文字框，随校样一并留存。 */
export type RunSource = { parameters: Parameters; items: Item[] }
export type Proof = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  inputs: string[]
  /** 演算时核对的纸样规格与文字框坐标。 */
  source: RunSource
  result: Result
}
export type Handoff = {
  id: string
  runId: string
  at: string
  note: string
  /** 签发当时核对并锁存的规格与文字框坐标。 */
  source: RunSource
  /** 签发当时锁存的演算结果，导出与展示不再受后续改稿影响。 */
  result: Result
}

/** 跨标签页共享的稿件、演算记录与已存纸样规格。rev / writer 用于合并并发提交。 */
export type State = { items: Item[]; proofs: Proof[]; handoffs: Handoff[]; spec: Parameters; rev: number; writer: string }

/** 页面读取的状态：共享内容叠加当前标签页的演示身份。身份只在本标签页生效。 */
export type TabState = State & { role: Role }
