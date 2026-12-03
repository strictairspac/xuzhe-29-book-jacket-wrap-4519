import type { Handoff, Item, Parameters, Proof, Role, RunSource, State } from './types'
import { meta } from './workspace'

export const stateKey = meta.slug + ':workspace:v1'
const stateStorageKey = stateKey
const roleStorageKey = meta.slug + ':tab-role'
const geometry = ['panel', 'x', 'y', 'width', 'height'] as const

/** 留存参与核对的纸样规格与文字框坐标。 */
export function sourceOf(items: Item[], parameters: Parameters): RunSource {
  return {
    parameters: { ...parameters },
    items: items.map(item => ({ ...item, values: { ...item.values } })),
  }
}

export function cloneSource(source: RunSource): RunSource {
  return sourceOf(source.items, source.parameters)
}

export function sameParameters(a: Parameters, b: Parameters) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const field of keys) {
    if (String(a[field] ?? '') !== String(b[field] ?? '')) return false
  }
  return true
}

function sameGeometry(a: Item, b: Item) {
  return geometry.every(field => String(a.values[field]) === String(b.values[field]))
}

/**
 * 待签校样是否仍按已存稿有效。
 * 纸样规格改存、参检文字框坐标改存或参检文字框被删除都会使其失效；
 * 只改没参检的文字框时原校样照签。previous 为已存规格，缺省按校样自身规格。
 */
export function staleReason(source: RunSource, items: Item[], parameters: Parameters, previous?: Parameters) {
  const spec = previous ?? source.parameters
  if (!sameParameters(parameters, spec)) return '本次印刷的纸样规格已改存，待签校样失效，需重新演算。'
  for (const saved of source.items) {
    const current = items.find(item => item.id === saved.id)
    if (!current) return '参检文字框「' + saved.name + '」已删除，待签校样失效，需重新演算。'
    if (!sameGeometry(saved, current)) return '参检文字框「' + saved.name + '」的坐标已改存，待签校样失效，需重新演算。'
  }
  return ''
}

export function proofStaleReason(proof: Proof, state: Pick<State, 'items' | 'spec'>) {
  return staleReason(proof.source, state.items, state.spec)
}

function idsFrom(inputs: string[]) {
  return inputs.map(input => input.split(' · ').pop() ?? '')
}

/** 旧版存储没有留存核对来源，按现有记录与输入编号尽量补齐。 */
function fillSource(run: Proof, items: Item[]): RunSource {
  if (run.source && Array.isArray(run.source.items) && run.source.parameters) return run.source
  const ids = new Set(idsFrom(run.inputs ?? []))
  return sourceOf(items.filter(item => ids.has(item.id)), run.parameters)
}

function fillHandoff(handoff: Handoff, proofs: Proof[], items: Item[]): Handoff | undefined {
  if (handoff.source && handoff.result && Array.isArray(handoff.source.items)) return handoff
  const proof = proofs.find(row => row.id === handoff.runId)
  if (!proof) return
  return {
    ...handoff,
    id: handoff.id || 'handoff-' + handoff.runId,
    source: fillSource(proof, items),
    result: proof.result,
  }
}

/** 未带并发标记的旧存储也照常载入。 */
function normalize(data: unknown): State | undefined {
  if (!data || typeof data !== 'object') return
  const raw = data as Partial<State> & { runs?: unknown[] }
  const rawProofs = Array.isArray(raw.proofs) ? raw.proofs : Array.isArray(raw.runs) ? raw.runs : undefined
  if (!Array.isArray(raw.items) || !rawProofs || !Array.isArray(raw.handoffs)) return
  const items = raw.items as Item[]
  const proofs = (rawProofs as Proof[])
    .filter(proof => proof && Array.isArray(proof.inputs) && proof.result)
    .map(proof => ({ ...proof, source: fillSource(proof, items) }))
  const handoffs = (raw.handoffs as Handoff[])
    .map(handoff => fillHandoff(handoff, proofs, items))
    .filter((handoff): handoff is Handoff => Boolean(handoff))
  return {
    items,
    proofs,
    handoffs,
    spec: raw.spec && typeof raw.spec === 'object' ? raw.spec : (proofs[0]?.source.parameters ?? {}),
    rev: typeof raw.rev === 'number' && raw.rev > 0 ? raw.rev : 1,
    writer: typeof raw.writer === 'string' ? raw.writer : '',
  }
}

export function readState(): State | undefined {
  try {
    return normalize(JSON.parse(localStorage.getItem(stateStorageKey) ?? 'null'))
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(stateStorageKey, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

const roles: Role[] = ['operator', 'reviewer', 'reader']
const draftKey = (proofId: string) => meta.slug + ':draft-note:' + proofId

/** 交接说明按标签页留存，签发失败或刷新后可带着原说明重试。 */
export function readDraft(proofId: string) {
  try {
    return sessionStorage.getItem(draftKey(proofId)) ?? ''
  } catch {
    return ''
  }
}

export function writeDraft(proofId: string, note: string) {
  try {
    if (note) sessionStorage.setItem(draftKey(proofId), note)
    else sessionStorage.removeItem(draftKey(proofId))
  } catch { /* 无法写入时仅保留在页面内 */ }
}

export function clearDraft(proofId: string) {
  try {
    sessionStorage.removeItem(draftKey(proofId))
  } catch { /* 无会话存储时跳过 */ }
}

/** 演示身份只在本标签页有效，改稿与签发可同时进行。 */
export function readRole(): Role {
  try {
    const role = sessionStorage.getItem(roleStorageKey)
    if (role && roles.includes(role as Role)) return role as Role
  } catch { /* 私密模式可能禁用会话存储，按访客外观继续 */ }
  return 'operator'
}

export function writeRole(role: Role) {
  try {
    sessionStorage.setItem(roleStorageKey, role)
  } catch { /* 角色仅影响本页演示，无法写入时按内存状态继续 */ }
}
