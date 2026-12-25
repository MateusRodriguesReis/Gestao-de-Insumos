/**
 * Ponto de entrada do frontend: monta a aplicação React no DOM.
 */
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Seleção global de linha de tabela
document.addEventListener('click', (e) => {
  const tr = (e.target as HTMLElement).closest('tbody tr')
  if (!tr) return
  const isSelected = tr.getAttribute('data-selected') === 'true'
  // Desmarca todas as linhas da mesma tabela
  const tbody = tr.closest('tbody')
  tbody?.querySelectorAll('tr[data-selected]').forEach(r => r.removeAttribute('data-selected'))
  // Marca a linha clicada (toggle)
  if (!isSelected) tr.setAttribute('data-selected', 'true')
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
