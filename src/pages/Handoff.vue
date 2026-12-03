<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { exportHandoff } from '../core/exports'
import { clearDraft, proofStaleReason, readDraft, writeDraft } from '../core/storage'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const notice = ref('')
const proof = computed(() => app.state.proofs.find(row => row.id === selected.value) ?? app.state.proofs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === proof.value?.id))
const stale = computed(() => proof.value ? proofStaleReason(proof.value, app.state) : '')
/** 已签凭证按签发时的快照展示，之后的改稿不改动它。 */
const shown = computed(() => signed.value ? signed.value.result : proof.value?.result)
watch(() => proof.value?.id, id => {
  note.value = id ? readDraft(id) : ''
  error.value = ''
  notice.value = ''
}, { immediate: true })
watch(note, value => {
  if (proof.value && !signed.value) writeDraft(proof.value.id, value)
})
function choose(id: string) {
  selected.value = id
}
async function retrySign() {
  if (!proof.value) return
  error.value = ''
  notice.value = ''
  // 重试时带上原先写好的交接说明；已有凭证时签发只认领一次，不重复出具。
  const wasSigned = Boolean(app.state.handoffs.some(item => item.runId === proof.value!.id))
  error.value = await workspace.sign(proof.value.id, note.value)
  if (!error.value) {
    if (wasSigned) notice.value = '本份记录已签发，沿用原凭证，未重复出具。'
    else clearDraft(proof.value.id)
  }
}
async function retryRun() {
  if (!proof.value) return
  error.value = ''
  notice.value = ''
  const carried = note.value
  error.value = await workspace.run(app.state.spec, proof.value.scenario, proof.value.source.items.map(item => item.id))
  // 重新演算生成的新校样成为当前待签校样，原交接说明随同带过去。
  const fresh = app.state.proofs[0]
  if (!error.value && fresh) {
    selected.value = fresh.id
    note.value = carried
    if (carried) writeDraft(fresh.id, carried)
  }
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <div v-if="proof" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.proofs" :key="row.id" class="run-choice" :aria-pressed="proof.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : stale ? 'warn' : 'neutral'">{{ signed ? '已签发' : stale ? '待重算' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <p v-if="!signed && stale" class="feedback" role="alert">{{ stale }}</p>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer' || Boolean(stale)" @click="retrySign">{{ meta.handoff }}</AppButton>
            <AppButton v-if="!signed && stale" :disabled="app.state.role === 'reader'" @click="retryRun">按已存稿重新演算</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(proof, signed)">导出凭证</AppButton>
          </div>
          <p v-if="notice" role="status">{{ notice }}</p>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel v-if="shown" :result="shown" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
