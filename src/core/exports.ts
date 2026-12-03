import type { Handoff, Proof } from './types'
import { meta } from './workspace'

/** 导出采用签发时锁存的规格与坐标，之后改稿不影响已签凭证。 */
export function exportHandoff(proof: Proof, handoff?: Handoff) {
  const evidence = {
    workspace: meta.title,
    proof: { id: proof.id, at: proof.at, scenario: proof.scenario },
    specification: handoff?.source.parameters ?? proof.source.parameters,
    boxes: handoff?.source.items ?? proof.source.items,
    handoff: handoff ?? null,
  }
  const text = JSON.stringify(evidence, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-' + proof.id.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
