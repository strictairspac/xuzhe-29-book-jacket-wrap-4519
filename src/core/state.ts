import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { cloneSource, readRole, readState, sourceOf, staleReason, stateKey, writeRole, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Handoff, Item, Parameters, Proof, Role, State, TabState } from './types'

const writerId = crypto.randomUUID()

function seedState(): State {
  return {
    items: structuredClone(seedRecords),
    proofs: [],
    handoffs: [],
    spec: {},
    rev: 1,
    writer: '',
  }
}

type Outcome = { state: State; error?: undefined } | { error: string }
type Build = (latest: State) => Outcome | string

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * 同一站点的多个标签页共用一个稿库。Web Locks 可让读-改-写落在同一把锁里，
 * 两边同时提交时，后到的一方在对方已存的改动上重放自己的改动，两边都不丢。
 */
async function withLock<T>(task: () => Promise<T> | T): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(stateKey, () => task())
  }
  // 不支持 Web Locks 的浏览器改用存储占位锁，尽力避免覆盖。
  const lockKey = stateKey + ':lock'
  const token = crypto.randomUUID()
  for (let attempt = 0; attempt < 400; attempt++) {
    try {
      const held = localStorage.getItem(lockKey)
      if (!held) {
        localStorage.setItem(lockKey, token)
        if (localStorage.getItem(lockKey) === token) {
          try {
            return await task()
          } finally {
            if (localStorage.getItem(lockKey) === token) localStorage.removeItem(lockKey)
          }
        }
      }
    } catch {
      return task()
    }
    await sleep(5)
  }
  return task()
}

export function createWorkspace() {
  let shared: State = readState() ?? seedState()
  let role: Role = readRole()
  const observers = new Set<() => void>()

  function notify() {
    for (const refresh of observers) refresh()
  }

  /**
   * 每次保存都在同一把跨标签页的锁里读取对方刚写下的最新状态，
   * 把本次改动重放在其上，再写入并确认落盘；被并行写入覆盖时重新合并。
   */
  async function transact(build: Build): Promise<string> {
    return withLock(() => {
      let latest = readState() ?? shared
      for (let attempt = 0; attempt < 4; attempt++) {
        let outcome: Outcome | string
        try {
          outcome = build(latest)
        } catch {
          return '操作未完成，请检查当前输入和参数。'
        }
        if (typeof outcome === 'string') return outcome
        if (outcome.error !== undefined) return outcome.error
        const candidate: State = { ...outcome.state, rev: latest.rev + 1, writer: writerId }
        const error = writeState(candidate)
        if (error) return error
        const after = readState()
        if (after && after.rev === candidate.rev && after.writer === writerId) {
          shared = after
          notify()
          return ''
        }
        // 被其他标签页覆盖：保留对方已存的改动，重新应用本次改动。
        latest = after ?? latest
      }
      shared = latest
      notify()
      return '另一个标签页同时保存了更改，请重试。'
    })
  }

  function subscribe(refresh: () => void) {
    observers.add(refresh)
    return () => { observers.delete(refresh) }
  }

  /** 其他标签页写入存储时同步到本页。 */
  function follow() {
    const next = readState()
    if (next) {
      shared = next
      notify()
    }
  }

  return {
    state: (): TabState => ({ ...shared, role }),
    subscribe,
    follow,
    role(next: Role) {
      role = next
      writeRole(next)
      notify()
      return ''
    },
    save(source: Item) {
      if (role !== 'operator') return Promise.resolve('当前身份仅可查看原始记录。')
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return Promise.resolve('请填写记录名称和分组。')
      const error = validateFields(fields, item.values)
      if (error) return Promise.resolve(error)
      const freshId = item.id || crypto.randomUUID()
      return transact(latest => {
        const target = { ...item, id: freshId }
        const exists = latest.items.some(existing => existing.id === target.id)
        const items = exists
          ? latest.items.map(existing => existing.id === target.id ? target : existing)
          : [...latest.items, target]
        return { state: { ...latest, items } }
      })
    },
    remove(id: string) {
      if (role !== 'operator') return Promise.resolve('当前身份仅可查看原始记录。')
      return transact(latest => ({
        state: { ...latest, items: latest.items.filter(item => item.id !== id) },
      }))
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (role === 'reader') return Promise.resolve('访客仅可查看已有结论。')
      const error = validateFields(controls, parameters)
      if (error) return Promise.resolve(error)
      return transact(latest => {
        const items = latest.items.filter(item => selected.includes(item.id))
        if (!items.length) return '请至少选择一条记录。'
        let result
        try {
          result = evaluate(items, parameters)
        } catch {
          return '演算未完成，请检查当前输入和参数。'
        }
        const proof: Proof = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          source: sourceOf(items, parameters),
          result,
        }
        // 演算即改存本次印刷的纸样规格，参检文字框取演算当时已存的坐标。
        return { state: { ...latest, proofs: [proof, ...latest.proofs], spec: { ...parameters } } }
      })
    },
    sign(proofId: string, note: string) {
      if (role !== 'reviewer') return Promise.resolve('请切换到复核员后签发。')
      if (!note.trim()) return Promise.resolve('请填写交接说明。')
      return transact(latest => {
        const proof = latest.proofs.find(row => row.id === proofId)
        if (!proof) return '这份演算记录已经不存在。'
        // 重试时按同一凭证编号认领，已有凭证不再重复签发。
        const existing = latest.handoffs.find(handoff => handoff.runId === proofId)
        if (existing) return { state: latest }
        // 提交瞬间读到别人刚改存的稿也可能失效，这里再核对一次。
        const stale = staleReason(proof.source, latest.items, latest.spec)
        if (stale) return stale
        // 按签发当时已存的稿核对：取已存规格与参检文字框当前的坐标重新演算并锁存。
        const ids = proof.source.items.map(item => item.id)
        const items = latest.items.filter(item => ids.includes(item.id))
        let result
        try {
          result = evaluate(items, latest.spec)
        } catch {
          return '签发失败，请检查当前输入和参数后重试。'
        }
        const handoff: Handoff = {
          id: 'handoff-' + proofId,
          runId: proofId,
          at: new Date().toISOString(),
          note: note.trim(),
          source: cloneSource(sourceOf(items, latest.spec)),
          result,
        }
        return { state: { ...latest, handoffs: [handoff, ...latest.handoffs] } }
      })
    },
  }
}

export const workspace = createWorkspace()

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === stateKey || event.key === null) workspace.follow()
  })
}
