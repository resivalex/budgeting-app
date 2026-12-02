import { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faClipboardList,
  faPencilAlt,
  faReceipt,
  faTags,
  faWallet,
  IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { formatFinancialAmount, convertCurrencyCodeToSymbol } from '@/utils'
import { TransactionsContainer } from '@/components/Transactions'
import { BudgetDTO } from './BudgetDTO'

type Section = 'transactions' | 'money' | 'categories' | 'plan'

interface Props {
  budget: BudgetDTO
  onClose: () => void
  onTransactionRemove: (id: string) => Promise<void>
  onBudgetChange: (amount: number, currency: string) => void
  availableCurrencies: { value: string; label: string }[]
}

export default function BudgetInfoModal({
  budget,
  onClose,
  onTransactionRemove,
  onBudgetChange,
  availableCurrencies,
}: Props) {
  const [isEditing, setIsEditing] = useState(false)
  const [openSection, setOpenSection] = useState<Section>('transactions')
  const [newAmount, setNewAmount] = useState(budget.amount)
  const [newCurrency, setNewCurrency] = useState(budget.currency)

  if (!budget) return null

  const { name, currency, amount, breakdown, categories, transactions, spentAmount, isEditable } =
    budget

  const sections: { id: Section; icon: IconDefinition; title: string; isShown: boolean }[] = [
    { id: 'transactions', icon: faReceipt, title: 'Транзакции', isShown: true },
    { id: 'money', icon: faWallet, title: 'Потрачено и осталось', isShown: true },
    { id: 'categories', icon: faTags, title: 'Категории', isShown: categories.length > 0 },
    { id: 'plan', icon: faClipboardList, title: 'Разбивка по плану', isShown: !!breakdown.trim() },
  ]
  const symbol = convertCurrencyCodeToSymbol(currency)

  const handleAmountChange = () => {
    onBudgetChange(newAmount, newCurrency)
    setIsEditing(false)
  }

  const handleCancelEdit = () => {
    setNewAmount(budget.amount)
    setNewCurrency(budget.currency)
    setIsEditing(false)
  }

  return (
    <div className="modal is-active">
      <div className="modal-background" onClick={onClose}></div>
      <div className="modal-card p-2">
        <header className="modal-card-head">
          <p className="modal-card-title">{name}</p>
          <button className="delete" onClick={onClose} aria-label="close"></button>
        </header>
        <section className="modal-card-body">
          <div
            className="is-flex is-flex-wrap-wrap is-justify-content-space-between is-align-items-center mb-2"
            style={{ gap: '0.5rem' }}
          >
            <span>
              Всего:{' '}
              {isEditing ? (
                <span>
                  <input
                    type="number"
                    value={newAmount}
                    onChange={(e) => setNewAmount(Number(e.target.value))}
                    style={{ width: '100px', marginRight: '5px' }}
                  />
                  <select
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value)}
                    style={{ marginRight: '5px' }}
                  >
                    {availableCurrencies.map((currencyOption) => (
                      <option key={currencyOption.value} value={currencyOption.value}>
                        {currencyOption.label}
                      </option>
                    ))}
                  </select>
                  <button onClick={handleAmountChange} style={{ marginRight: '5px' }}>
                    ✓
                  </button>
                  <button onClick={handleCancelEdit}>✕</button>
                </span>
              ) : (
                <strong>
                  {formatFinancialAmount(amount, 2)} {symbol}{' '}
                  {isEditable && (
                    <button
                      onClick={() => setIsEditing(true)}
                      aria-label="Изменить сумму"
                      title="Изменить сумму"
                    >
                      {/* @ts-ignore */}
                      <FontAwesomeIcon icon={faPencilAlt} />
                    </button>
                  )}
                </strong>
              )}
            </span>
            <div className="buttons has-addons mb-0">
              {sections
                .filter((section) => section.isShown)
                .map((section) => (
                  <button
                    key={section.id}
                    className={`button is-small mb-0 ${openSection === section.id ? 'is-info is-selected' : ''}`}
                    onClick={() => setOpenSection(section.id)}
                    aria-label={section.title}
                    aria-pressed={openSection === section.id}
                    title={section.title}
                  >
                    {/* @ts-ignore */}
                    <FontAwesomeIcon icon={section.icon} />
                  </button>
                ))}
            </div>
          </div>
          {openSection === 'money' && (
            <div className="mb-2">
              <div>
                Потрачено:{' '}
                <strong>
                  {formatFinancialAmount(spentAmount, 2)} {symbol}
                </strong>
              </div>
              <div>
                Осталось:{' '}
                <strong>
                  {formatFinancialAmount(amount - spentAmount, 2)} {symbol}
                </strong>
              </div>
            </div>
          )}
          {openSection === 'categories' && <div className="mb-2">{categories.join(', ')}</div>}
          {openSection === 'plan' && (
            <div className="mb-2" style={{ whiteSpace: 'pre-wrap' }}>
              {breakdown}
            </div>
          )}
          {openSection === 'transactions' &&
            (transactions.length === 0 ? (
              <p className="has-text-grey">Транзакций нет</p>
            ) : (
              <div style={{ height: 300, display: 'flex' }}>
                <TransactionsContainer transactions={transactions} onRemove={onTransactionRemove} />
              </div>
            ))}
        </section>
      </div>
    </div>
  )
}
