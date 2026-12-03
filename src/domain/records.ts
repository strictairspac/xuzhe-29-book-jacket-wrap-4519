import type { Field, Item } from '../core/types'

export const panels = ['后勒口', '封底', '书脊', '封面', '前勒口']

export const fields: Field[] = [
  { key: 'panel', label: '归属区域', type: 'select', options: panels },
  { key: 'x', label: '横坐标', type: 'number', min: 0, max: 1000, unit: 'mm' },
  { key: 'y', label: '纵坐标', type: 'number', min: 0, max: 500, unit: 'mm' },
  { key: 'width', label: '文字宽度', type: 'number', min: 1, max: 500, unit: 'mm' },
  { key: 'height', label: '文字高度', type: 'number', min: 1, max: 300, unit: 'mm' },
]

function box(id: string, name: string, group: string, panel: string, x: number, y: number, width: number, height: number, note: string): Item {
  return { id, name, group, values: { panel, x, y, width, height }, note }
}

export const seedRecords = [
  box('front-title', '《潮线志》书名', '封面文案', '封面', 287, 55, 100, 28, '竖版首行'),
  box('front-author', '作者署名', '封面文案', '封面', 292, 125, 64, 12, '与主标题同左线'),
  box('spine-vol', '书脊卷次标记', '书脊印字', '书脊', 245, 67, 13, 69, '换纸后优先复核'),
  box('back-isbn', '封底条码', '封底文案', '封底', 167, 183, 35, 20, '实样条码占位'),
  box('left-summary', '后勒口简介', '勒口文案', '后勒口', 10, 44, 59, 94, '尾行保留作者信息'),
  box('right-editor', '前勒口编校名单', '勒口文案', '前勒口', 442, 48, 64, 78, '二次印刷核对译校名单'),
]
