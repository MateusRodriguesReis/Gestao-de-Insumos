/**
 * Linha do tempo visual do status de envio/cotação.
 */
import type { SolicitacaoFornecedor } from '../types'
import { buildEnvioTimeline } from '../utils/envioFlow'
import { Check } from 'lucide-react'

export default function EnvioTimeline({ envio }: { envio: SolicitacaoFornecedor }) {
  const steps = buildEnvioTimeline(envio)

  return (
    <ol className="flex flex-col gap-0">
      {steps.map((step, i) => (
        <li key={step.key} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold ${
                step.done
                  ? step.key === 'rejeitada'
                    ? 'border-red-500 bg-red-500 text-white'
                    : 'border-emerald-500 bg-emerald-500 text-white'
                  : step.active
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-stone-200 bg-stone-50 text-stone-400'
              }`}
            >
              {step.done && step.key !== 'rejeitada' ? <Check size={14}/> : i + 1}
            </span>
            {i < steps.length - 1 && (
              <span className={`w-0.5 flex-1 min-h-[1.25rem] ${step.done ? 'bg-emerald-300' : 'bg-stone-200'}`}/>
            )}
          </div>
          <div className={`pb-4 ${i === steps.length - 1 ? 'pb-0' : ''}`}>
            <p className={`text-sm font-medium ${step.done || step.active ? 'text-stone-800' : 'text-stone-400'}`}>
              {step.label}
            </p>
            {step.date && <p className="text-xs text-stone-500 mt-0.5">{step.date}</p>}
            {step.detail && (
              <p className="text-xs text-red-600 mt-1 bg-red-50 border border-red-100 rounded-lg px-2 py-1">
                {step.detail}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
