import React, { useState } from 'react'
import { TransactionType } from '@/utils'
import type { PartsStepProps } from '../FormInputs/Parts'

export interface AmountStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
}

export interface CurrencyStepProps {
  alwaysShowOptionsIfEmpty: boolean
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
}

export interface TypeStepProps {
  alwaysShowOptionsIfEmpty: boolean
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
}

export interface AccountStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface CategoryStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface BudgetNameStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface IncomeKindStepProps {
  onComplete: () => void
}

export interface PayeeStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface AccountToStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface BucketFromStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface BucketToStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface CommentStepProps {
  isExpanded: boolean
  onExpand: () => void
  onComplete: () => void
  onCollapse: () => void
}

export interface DatetimeStepProps {
  isExpanded: boolean
  onExpand: () => void
}

export interface SaveButtonProps {}

const typeStep = 'type'
const currencyStep = 'currency'
const amountStep = 'amount'
const accountStep = 'account'
const categoryStep = 'category'
const incomeKindStep = 'incomeKind'
const budgetNameStep = 'budgetName'
const payeeStep = 'payee'
const accountToStep = 'accountTo'
const bucketFromStep = 'bucketFrom'
const bucketToStep = 'bucketTo'
const commentStep = 'comment'
const datetimeStep = 'datetime'

function FormLayout({
  type,
  incomeKind,
  bucketFrom,
  bucketTo,
  canChooseSource,
  AmountStep,
  CurrencyStep,
  TypeStep,
  AccountStep,
  CategoryStep,
  IncomeKindStep,
  BudgetNameStep,
  PayeeStep,
  AccountToStep,
  BucketFromStep,
  BucketToStep,
  CommentStep,
  DatetimeStep,
  PartsStep,
  SaveButton,
}: {
  type: TransactionType | ''
  incomeKind: string
  bucketFrom: string
  bucketTo: string
  canChooseSource: boolean
  AmountStep: (props: AmountStepProps) => React.ReactNode
  CurrencyStep: (props: CurrencyStepProps) => React.ReactNode
  TypeStep: (props: TypeStepProps) => React.ReactNode
  AccountStep: (props: AccountStepProps) => React.ReactNode
  CategoryStep: (props: CategoryStepProps) => React.ReactNode
  IncomeKindStep: (props: IncomeKindStepProps) => React.ReactNode
  BudgetNameStep: (props: BudgetNameStepProps) => React.ReactNode
  PayeeStep: (props: PayeeStepProps) => React.ReactNode
  AccountToStep: (props: AccountToStepProps) => React.ReactNode
  BucketFromStep: (props: BucketFromStepProps) => React.ReactNode
  BucketToStep: (props: BucketToStepProps) => React.ReactNode
  CommentStep: (props: CommentStepProps) => React.ReactNode
  DatetimeStep: (props: DatetimeStepProps) => React.ReactNode
  PartsStep: (props: PartsStepProps) => React.ReactNode
  SaveButton: (props: SaveButtonProps) => React.ReactNode
}) {
  const [currentStep, setCurrentStep] = useState(amountStep)
  const collapseStep = () => setCurrentStep('')
  const combineAmountAndCurrency = currentStep !== amountStep && currentStep !== currencyStep

  // The envelope a transfer takes from or puts into: a link while it is the wallet.
  // An expense is paid by the envelope of its budget unless another one is chosen here.
  // A refund goes where its budget says; old records that have an envelope still show it.
  const storageBucket = (
    step: string,
    value: string,
    label: string,
    hasLink: boolean,
    Step: (props: BucketFromStepProps) => React.ReactNode,
  ) =>
    value !== 'default' || currentStep === step ? (
      Step({
        isExpanded: currentStep === step,
        onExpand: () => setCurrentStep(step),
        onComplete: collapseStep,
        onCollapse: collapseStep,
      })
    ) : hasLink ? (
      <button
        type="button"
        className="button is-ghost is-small px-0"
        onClick={() => setCurrentStep(step)}
      >
        + {label}
      </button>
    ) : null
  const fromStorage = () =>
    storageBucket(
      bucketFromStep,
      bucketFrom,
      'из конверта',
      type === 'transfer' || canChooseSource,
      BucketFromStep,
    )
  const toStorage = () =>
    storageBucket(bucketToStep, bucketTo, 'в конверт', type === 'transfer', BucketToStep)

  return (
    <div className="field p-2">
      {combineAmountAndCurrency ? (
        <div className="field is-flex is-flex-direction-row">
          <div>
            {CurrencyStep({
              alwaysShowOptionsIfEmpty: true,
              isExpanded: currentStep === currencyStep,
              onExpand: () => setCurrentStep(currencyStep),
              onComplete: () => setCurrentStep(typeStep),
            })}
          </div>
          <div className="is-flex-grow-1">
            {AmountStep({
              isExpanded: currentStep === amountStep,
              onExpand: () => setCurrentStep(amountStep),
              onComplete: () => setCurrentStep(currencyStep),
            })}
          </div>
        </div>
      ) : (
        <>
          {AmountStep({
            isExpanded: currentStep === amountStep,
            onExpand: () => setCurrentStep(amountStep),
            onComplete: () => setCurrentStep(currencyStep),
          })}
          {CurrencyStep({
            alwaysShowOptionsIfEmpty: true,
            isExpanded: currentStep === currencyStep,
            onExpand: () => setCurrentStep(currencyStep),
            onComplete: () => setCurrentStep(typeStep),
          })}
        </>
      )}
      {TypeStep({
        alwaysShowOptionsIfEmpty: true,
        isExpanded: currentStep === typeStep,
        onExpand: () => setCurrentStep(typeStep),
        onComplete: () => setCurrentStep(accountStep),
      })}
      {AccountStep({
        isExpanded: currentStep === accountStep,
        onExpand: () => setCurrentStep(accountStep),
        onComplete: () =>
          setCurrentStep(
            type === 'transfer'
              ? accountToStep
              : type === 'income'
                ? incomeKindStep
                : budgetNameStep,
          ),
        onCollapse: collapseStep,
      })}
      {type === 'transfer' ? (
        <>
          {fromStorage()}
          {AccountToStep({
            isExpanded: currentStep === accountToStep,
            onExpand: () => setCurrentStep(accountToStep),
            onComplete: () => setCurrentStep(commentStep),
            onCollapse: collapseStep,
          })}
          {toStorage()}
        </>
      ) : (
        <>
          {type === 'expense' && fromStorage()}
          {type === 'income' && incomeKind === 'refund' && toStorage()}
          {type === 'income' &&
            IncomeKindStep({ onComplete: () => setCurrentStep(budgetNameStep) })}
          {(type !== 'income' || incomeKind !== '') &&
            BudgetNameStep({
              isExpanded: currentStep === budgetNameStep,
              onExpand: () => setCurrentStep(budgetNameStep),
              onComplete: () => setCurrentStep(categoryStep),
              onCollapse: collapseStep,
            })}
          {CategoryStep({
            isExpanded: currentStep === categoryStep,
            onExpand: () => setCurrentStep(categoryStep),
            onComplete: () => setCurrentStep(payeeStep),
            onCollapse: collapseStep,
          })}
          {PayeeStep({
            isExpanded: currentStep === payeeStep,
            onExpand: () => setCurrentStep(payeeStep),
            onComplete: () => setCurrentStep(commentStep),
            onCollapse: collapseStep,
          })}
        </>
      )}
      {CommentStep({
        isExpanded: currentStep === commentStep,
        onExpand: () => setCurrentStep(commentStep),
        onComplete: () => setCurrentStep(datetimeStep),
        onCollapse: collapseStep,
      })}
      {type !== '' &&
        PartsStep({
          currentStep,
          setCurrentStep,
          collapse: collapseStep,
          nextStep: datetimeStep,
        })}
      {DatetimeStep({
        isExpanded: currentStep === datetimeStep,
        onExpand: () => setCurrentStep(datetimeStep),
      })}
      {SaveButton({})}
    </div>
  )
}

export default FormLayout
