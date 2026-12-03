import type { Finding, Item, Parameters, PlotBlock, Result } from '../core/types'
import { panels } from './records'

const label = (value: number) => value.toFixed(1)

export function evaluate(items: Item[], parameters: Parameters): Result {
  const pages = Number(parameters.pages)
  if (!Number.isInteger(pages) || pages % 2) throw new Error('Interior page count must be even')
  const spine = pages / 2 * Number(parameters.caliper) + Number(parameters.binding)
  const cover = Number(parameters.cover)
  const flap = Number(parameters.flap)
  const bleed = Number(parameters.bleed)
  const safe = Number(parameters.safe)
  const height = Number(parameters.height)
  let boundary = 0
  const regions = [flap, cover, spine, cover, flap].map((width, index) => {
    const region = { name: panels[index], left: boundary, right: boundary + width, width }
    boundary = region.right
    return region
  })
  const blocks: PlotBlock[] = regions.map(region => ({
    x: region.left + bleed, y: bleed, width: region.width, height, label: region.name, tone: 'neutral',
  }))
  const marks: Result['plot']['marks'] = []
  const findings: Finding[] = items.map(item => {
    const region = regions.find(candidate => candidate.name === item.values.panel)
    const x = Number(item.values.x)
    const y = Number(item.values.y)
    const width = Number(item.values.width)
    const boxHeight = Number(item.values.height)
    if (!region) throw new Error('Panel is unknown')
    const margin = Math.min(x - region.left, region.right - x - width, y, height - y - boxHeight)
    const tone = margin < safe - 1e-8 ? 'warn' : 'good'
    marks.push({ label: item.name, value: Number(label(margin)), limit: safe, group: region.name })
    blocks.push({ x: x + bleed, y: y + bleed, width, height: boxHeight, tone })
    const detail = margin < 0
      ? region.name + '越界 ' + label(-margin) + ' mm。移动文字并重新量线。'
      : tone === 'warn' ? region.name + '需多留 ' + label(safe - margin) + ' mm。' : region.name + '文字符合当前安全线。'
    return { id: item.id, title: item.name, detail, value: label(margin) + ' mm', tone }
  })
  const warned = findings.filter(finding => finding.tone === 'warn').length
  const printWidth = boundary + bleed * 2
  const printHeight = height + bleed * 2
  return {
    headline: warned ? warned + ' 处折位待修' : findings.length ? '当前文字框均在安全线内' : '待录入版面内容',
    summary: '展开由后勒口起算，宽高均包含出血。文字框的最窄余量同时考虑区域折线和上下裁切。',
    metrics: [
      { label: '完整展开', value: label(printWidth) + ' × ' + label(printHeight) + ' mm', detail: '包含四边出血' },
      { label: '书脊宽度', value: label(spine) + ' mm', detail: '实测单张纸厚 × 张数 + 订装余量' },
      { label: '待移动文字框', value: warned + ' / ' + findings.length, detail: '低于 ' + safe + ' mm 的安全余量' },
    ],
    findings,
    plot: {
      title: '护封展开与文字框', unit: 'mm', variant: 'range', marks,
      layout: { width: printWidth, height: printHeight, blocks },
    },
  }
}
