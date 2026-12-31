import { convertCurrencyCodeToSymbol, formatFinancialAmount, TransactionType } from '@/utils'
import Amount from './Amount'
import BudgetName from './BudgetName'
import Category from './Category'
import Comment from './Comment'

// '' on the main side stands for the transaction's main budget (expense: to, income: from).
export interface PartDraft {
  from: string
  to: string
  amount: string
  category: string
  comment: string
}

interface SelectOption {
  value: string
  label: string
}

export interface PartsStepProps {
  currentStep: string
  setCurrentStep: (step: string) => void
  collapse: () => void
  nextStep: string
}

interface Props extends PartsStepProps {
  type: TransactionType
  parts: PartDraft[]
  mainPartAmount: number | null
  currency: string
  allBucketOptions: SelectOption[]
  orderBucketOptions: (category: string) => SelectOption[]
  orderCategoryOptions: (bucketId: string) => SelectOption[]
  getComments: (category: string) => string[]
  onChange: (parts: PartDraft[]) => void
}

export default function Parts({
  type,
  parts,
  mainPartAmount,
  currency,
  allBucketOptions,
  orderBucketOptions,
  orderCategoryOptions,
  getComments,
  onChange,
  currentStep,
  setCurrentStep,
  collapse,
  nextStep,
}: Props) {
  const hasMain = type === 'expense' || type === 'income'
  // An expense part pays its share to the main envelope; an income part gets its share from it.
  const partSide = type === 'income' ? 'to' : 'from'
  const mainSide = type === 'income' ? 'from' : 'to'
  const insteadOptions = [{ value: '', label: 'нет' }, ...allBucketOptions]

  const update = (index: number, patch: Partial<PartDraft>) =>
    onChange(parts.map((p, i) => (i === index ? { ...p, ...patch } : p)))

  const addPart = () => {
    onChange([...parts, { from: '', to: '', amount: '', category: '', comment: '' }])
    setCurrentStep(`part-${parts.length}-amount`)
  }

  return (
    <div className="field">
      <div className="is-size-7 has-text-grey">Части</div>
      {hasMain && parts.length > 0 && mainPartAmount !== null && (
        <div className="is-size-7 mb-1">
          Основная часть: {formatFinancialAmount(mainPartAmount, 2)}{' '}
          {convertCurrencyCodeToSymbol(currency)}
        </div>
      )}
      {parts.map((part, index) => {
        const step = (name: string) => `part-${index}-${name}`
        const field = (name: string, next: string) => ({
          isExpanded: currentStep === step(name),
          onExpand: () => setCurrentStep(step(name)),
          onComplete: () => setCurrentStep(next),
          onCollapse: collapse,
        })
        const partBucket = hasMain ? part[partSide] : part.to
        return (
          <div key={index} className="box p-2 mb-2">
            <div className="is-flex is-align-items-start">
              <div className="is-flex-grow-1">
                <Amount
                  amount={part.amount}
                  onAmountChange={(amount) => update(index, { amount: amount.replace(',', '.') })}
                  {...field('amount', step(hasMain ? 'bucket' : 'from'))}
                />
              </div>
              <button
                type="button"
                className="delete ml-2 mt-2"
                aria-label="Удалить часть"
                onClick={() => {
                  onChange(parts.filter((_, i) => i !== index))
                  collapse()
                }}
              />
            </div>
            {hasMain ? (
              <>
                <BudgetName
                  label="Бюджет части"
                  budgetName={part[partSide]}
                  budgetNameOptions={orderBucketOptions(part.category)}
                  onBudgetNameChange={(value) => update(index, { [partSide]: value })}
                  {...field('bucket', step('category'))}
                />
                <BudgetName
                  label="Вместо основного"
                  budgetName={part[mainSide]}
                  budgetNameOptions={insteadOptions}
                  onBudgetNameChange={(value) => update(index, { [mainSide]: value })}
                  {...field('instead', step('category'))}
                />
              </>
            ) : (
              <>
                <BudgetName
                  label="Откуда"
                  budgetName={part.from}
                  budgetNameOptions={allBucketOptions}
                  onBudgetNameChange={(from) => update(index, { from })}
                  {...field('from', step('to'))}
                />
                <BudgetName
                  label="Куда"
                  budgetName={part.to}
                  budgetNameOptions={allBucketOptions}
                  onBudgetNameChange={(to) => update(index, { to })}
                  {...field('to', step('category'))}
                />
              </>
            )}
            <Category
              category={part.category}
              categoryOptions={orderCategoryOptions(partBucket)}
              onCategoryChange={(category) => update(index, { category })}
              {...field('category', step('comment'))}
            />
            <Comment
              comment={part.comment}
              comments={getComments(part.category)}
              onCommentChange={(comment) => update(index, { comment })}
              {...field('comment', nextStep)}
            />
          </div>
        )
      })}
      <button type="button" className="button is-small" onClick={addPart}>
        + часть
      </button>
    </div>
  )
}
