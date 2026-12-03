import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'pages', label: '内页数', type: 'number', min: 16, max: 1200 },
  { key: 'caliper', label: '单张纸厚', type: 'number', unit: 'mm', min: 0.04, max: 0.4 },
  { key: 'binding', label: '订装余量', type: 'number', unit: 'mm', min: 0, max: 12 },
  { key: 'cover', label: '单面成品宽', type: 'number', unit: 'mm', min: 80, max: 360 },
  { key: 'height', label: '成品高', type: 'number', unit: 'mm', min: 100, max: 420 },
  { key: 'flap', label: '单侧勒口宽', type: 'number', unit: 'mm', min: 24, max: 160 },
  { key: 'bleed', label: '四边出血', type: 'number', unit: 'mm', min: 1, max: 15 },
  { key: 'safe', label: '内缩安全线', type: 'number', unit: 'mm', min: 1, max: 20 },
]

const standard = { pages: 224, caliper: 0.23, binding: 3.24, cover: 154, height: 228, flap: 80, bleed: 3, safe: 5 }
export const scenarios: Scenario[] = [
  { name: '常规 224 页样书', description: '沿用首印方案的实测纸厚。', values: standard },
  { name: '轻型纸改版', description: '缩窄书脊后检查现有文字能否沿用。', values: { ...standard, caliper: 0.09, binding: 2.4 } },
  { name: '加宽勒口', description: '勒口放宽，保留原始文字框坐标进行复核。', values: { ...standard, flap: 95, safe: 7, bleed: 5 } },
]
