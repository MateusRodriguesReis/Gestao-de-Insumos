/**
 * Página: Aquisicao.
 */
import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import type { AquisicaoDireta, Produto } from '../types'
import { Button, Card, CardHeader, Input, Select, Textarea, Modal, EmptyState, LoadingSpinner, Alert } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export default function Aquisicao() {
  const { canWrite } = useAuth()
  const [aquisicoes, setAquisicoes] = useState<AquisicaoDireta[]>([])
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const today = new Date().toISOString().split('T')[0]
  const [form, setForm] = useState({
    produto_id: '', quantidade: '', valor_total: '',
    estabelecimento: '', comprovante_url: '',
    data_aquisicao: today, data_validade: '', observacao: '',
  })

  function load() {
    setLoading(true)
    Promise.all([api.get('/aquisicoes'), api.get('/produtos')])
      .then(([a, p]) => { setAquisicoes(a.data); setProdutos(p.data) })
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  async function salvar() {
    if (!form.produto_id || !form.quantidade || !form.valor_total || !form.data_aquisicao)
      return setError('Produto, quantidade, valor e data são obrigatórios')
    setSaving(true); setError('')
    try {
      await api.post('/aquisicoes', {
        ...form,
        quantidade: Number(form.quantidade),
        valor_total: Number(form.valor_total),
        estabelecimento: form.estabelecimento || undefined,
        comprovante_url: form.comprovante_url || undefined,
        data_validade: form.data_validade || undefined,
        observacao: form.observacao || undefined,
      })
      setModal(false)
      load()
    } catch (e) { setError(getErrorMessage(e)) }
    finally { setSaving(false) }
  }

  function openModal() {
    setForm({ produto_id:'', quantidade:'', valor_total:'', estabelecimento:'', comprovante_url:'', data_aquisicao:today, data_validade:'', observacao:'' })
    setError('')
    setModal(true)
  }

  const totalGeral = aquisicoes.reduce((acc, a) => acc + Number(a.valor_total), 0)

  return (
    <div className="flex flex-col gap-4">
      {/* Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { label: 'Total de aquisições', value: aquisicoes.length, sub: 'registros' },
          { label: 'Valor total gasto', value: `R$ ${totalGeral.toFixed(2).replace('.', ',')}`, sub: 'em compras diretas' },
        ].map((c, i) => (
          <div key={i} className="bg-white border border-stone-200 rounded-xl p-5 shadow-sm">
            <p className="text-2xl font-bold text-stone-900">{c.value}</p>
            <p className="text-xs text-stone-500 mt-0.5">{c.label}</p>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader
          title="Aquisições diretas"
          actions={canWrite ? <Button icon={<Plus size={16}/>} onClick={openModal}>Registrar compra</Button> : undefined}
        />
        {loading ? <LoadingSpinner /> : aquisicoes.length === 0 ? <EmptyState message="Nenhuma aquisição registrada" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                    <tr className="border-b border-stone-100 text-left bg-stone-50">
                  {['Data','Produto','Qtd','Valor total','Estabelecimento','Obs'].map((h, i) => (
                    <th key={i} className="px-4 py-1.5 text-xs font-semibold text-stone-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {aquisicoes.map(a => (
                  <tr key={a.id} className="hover:bg-stone-50">
                    <td className="px-4 py-1 text-stone-600 whitespace-nowrap">{a.data_aquisicao}</td>
                    <td className="px-4 py-1 font-medium text-stone-900">{a.produto?.nome || '—'}</td>
                    <td className="px-4 py-1 text-stone-700">{Number(a.quantidade)} {a.produto?.unidade_medida}</td>
                    <td className="px-4 py-1 text-emerald-700 font-semibold">
                      R$ {Number(a.valor_total).toFixed(2).replace('.', ',')}
                    </td>
                    <td className="px-4 py-1 text-stone-500">{a.estabelecimento || '—'}</td>
                    <td className="px-4 py-1 text-stone-400 text-xs max-w-[160px] truncate">{a.observacao || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modal} onClose={() => setModal(false)}
        title="Registrar aquisição direta" size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(false)}>Cancelar</Button>
            <Button onClick={salvar} loading={saving}>Registrar</Button>
          </>
        }
      >
    <div className="flex flex-col gap-5">
          {error && <Alert type="error" message={error} />}

          <Select label="Produto *" value={form.produto_id} onChange={e => setForm({ ...form, produto_id: e.target.value })}>
            <option value="">Selecione o produto</option>
            {produtos.map(p => (
              <option key={p.id} value={p.id}>
                {p.nome}{p.apresentacao ? ` (${p.apresentacao})` : ''} — {p.unidade_medida}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Quantidade *" type="number" min="0.001" step="0.001"
              value={form.quantidade} onChange={e => setForm({ ...form, quantidade: e.target.value })}
            />
            <Input
              label="Valor total (R$) *" type="number" min="0.01" step="0.01"
              value={form.valor_total} onChange={e => setForm({ ...form, valor_total: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Data da compra *" type="date"
              value={form.data_aquisicao} onChange={e => setForm({ ...form, data_aquisicao: e.target.value })}
            />
            <Input
              label="Data de validade" type="date"
              value={form.data_validade} onChange={e => setForm({ ...form, data_validade: e.target.value })}
            />
            <Input
              label="Estabelecimento"
              value={form.estabelecimento} onChange={e => setForm({ ...form, estabelecimento: e.target.value })}
              placeholder="Ex: Supermercado X"
            />
          </div>

          <Input
            label="URL do comprovante"
            value={form.comprovante_url} onChange={e => setForm({ ...form, comprovante_url: e.target.value })}
            placeholder="https://... (link da foto ou nota fiscal)"
          />

          <Textarea
            label="Observação"
            value={form.observacao} onChange={e => setForm({ ...form, observacao: e.target.value })}
            placeholder="Informações adicionais sobre a compra"
          />
        </div>
      </Modal>
    </div>
  )
}
