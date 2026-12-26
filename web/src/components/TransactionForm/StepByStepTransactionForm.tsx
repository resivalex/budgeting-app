import { FC, useState, Ref, useCallback } from 'react'
import { convertCurrencyCodeToSymbol, formatFinancialAmount, TransactionType } from '@/utils'
import { ColoredAccountDetailsDTO } from '@/types'
import { DEFAULT_BUCKET_ID, type IncomeKind as Kind } from '@/domain'
import {
  Type,
  Currency,
  Amount,
  Account,
  Category,
  BudgetName,
  IncomeKind,
  Payee,
  Comment,
  Datetime,
  SaveButton,
  Parts,
  PartDraft,
} from './FormInputs'
import FormLayout, {
  AmountStepProps,
  CurrencyStepProps,
  TypeStepProps,
  AccountStepProps,
  CategoryStepProps,
  BudgetNameStepProps,
  IncomeKindStepProps,
  PayeeStepProps,
  AccountToStepProps,
  BucketFromStepProps,
  BucketToStepProps,
  CommentStepProps,
  DatetimeStepProps,
} from './StepByStepTransactionForm/FormLayout'

// Types

interface SelectOption {
  value: string
  label: string
}

function StepByStepTransactionForm({
  AccountSelect,
  type,
  onTypeChange,
  amount,
  onAmountChange,
  currency,
  category,
  onCategoryChange,
  budgetNameOptions,
  payee,
  onPayeeChange,
  comment,
  onCommentChange,
  datetime,
  onDatetimeChange,
  onSave,
  accounts,
  categoryOptions,
  currencies,
  onCurrencyChange,
  isValid,
  payees,
  comments,
  accountFrom,
  accountTo,
  bucketFrom,
  bucketTo,
  incomeKind,
  onIncomeKindChange,
  onAccountFromChange,
  onAccountToChange,
  onBucketFromChange,
  onBucketToChange,
  allBucketOptions,
  partBucketOptions,
  sourceBucketOptions,
  canChooseSource,
  datetimeNote,
  parts,
  mainPartAmount,
  onPartsChange,
  orderBucketOptions,
  orderCategoryOptions,
  getComments,
}: {
  // Functional components
  AccountSelect: FC<{
    value: string
    onChange: (value: string) => void
    ref?: Ref<{ focus: () => void }>
  }>
  type: TransactionType | ''
  currency: string
  amount: string
  category: string
  payee: string
  comment: string
  datetime: Date
  accountFrom: string
  accountTo: string
  bucketFrom: string
  bucketTo: string
  incomeKind: Kind | ''

  accounts: ColoredAccountDetailsDTO[]
  categoryOptions: SelectOption[]
  budgetNameOptions: SelectOption[]
  currencies: string[]
  payees: string[]
  comments: string[]
  allBucketOptions: SelectOption[]
  partBucketOptions: SelectOption[]
  sourceBucketOptions: SelectOption[] // envelopes that can pay for an expense
  canChooseSource: boolean
  datetimeNote: string
  parts: PartDraft[]
  mainPartAmount: number | null

  onTypeChange: (type: TransactionType) => void
  onIncomeKindChange: (kind: Kind) => void
  onCurrencyChange: (currency: string) => void
  onAmountChange: (amount: string) => void
  onCategoryChange: (category: string) => void
  onPayeeChange: (payee: string) => void
  onCommentChange: (comment: string) => void
  onDatetimeChange: (datetime: Date | null) => void
  onAccountFromChange: (accountFrom: string) => void
  onAccountToChange: (accountTo: string) => void
  onBucketFromChange: (bucketFrom: string) => void
  onBucketToChange: (bucketTo: string) => void
  onPartsChange: (parts: PartDraft[]) => void
  orderBucketOptions: (category: string) => SelectOption[]
  orderCategoryOptions: (bucketId: string) => SelectOption[]
  getComments: (category: string) => string[]

  // Save event
  isValid: boolean
  onSave: () => Promise<void>
}) {
  const [isLoading, setIsLoading] = useState(false)

  const currencyOptions = currencies.map((currency) => ({
    value: currency,
    label: currency,
  }))

  const accountOptions = accounts.map((a) => ({
    value: a.account,
    label: `${formatFinancialAmount(a.balance, 2)} ${convertCurrencyCodeToSymbol(a.currency)} | ${a.name}`,
    color: a.color,
  }))

  function AmountStep({ isExpanded, onExpand, onComplete }: AmountStepProps) {
    return (
      <Amount
        amount={amount}
        onAmountChange={onAmountChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
      />
    )
  }

  function CurrencyStep({
    alwaysShowOptionsIfEmpty,
    isExpanded,
    onExpand,
    onComplete,
  }: CurrencyStepProps) {
    return (
      <Currency
        value={currency}
        options={currencyOptions}
        onChange={onCurrencyChange}
        alwaysShowOptionsIfEmpty={alwaysShowOptionsIfEmpty}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
      />
    )
  }

  function TypeStep({ alwaysShowOptionsIfEmpty, isExpanded, onExpand, onComplete }: TypeStepProps) {
    return (
      <Type
        value={type}
        onChange={onTypeChange}
        alwaysShowOptionsIfEmpty={alwaysShowOptionsIfEmpty}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
      />
    )
  }

  function AccountStep({ isExpanded, onExpand, onComplete, onCollapse }: AccountStepProps) {
    return (
      <Account
        AccountSelect={AccountSelect}
        account={type === 'income' ? accountTo : accountFrom}
        accountOptions={accountOptions}
        onAccountChange={type === 'income' ? onAccountToChange : onAccountFromChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
        onCollapse={onCollapse}
      />
    )
  }

  function CategoryStep({ isExpanded, onExpand, onComplete, onCollapse }: CategoryStepProps) {
    return (
      <Category
        category={category}
        categoryOptions={categoryOptions}
        onCategoryChange={onCategoryChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
        onCollapse={onCollapse}
      />
    )
  }

  function IncomeKindStep({ onComplete }: IncomeKindStepProps) {
    return <IncomeKind value={incomeKind} onChange={onIncomeKindChange} onComplete={onComplete} />
  }

  function BudgetNameStep({ isExpanded, onExpand, onComplete, onCollapse }: BudgetNameStepProps) {
    const isRefund = type === 'income' && incomeKind === 'refund'
    const isNewMoney = type === 'income' && incomeKind === 'new'
    return (
      <>
        <BudgetName
          // a refund without a budget yet
          budgetName={!isRefund ? bucketTo : bucketFrom === DEFAULT_BUCKET_ID ? '' : bucketFrom}
          budgetNameOptions={budgetNameOptions}
          onBudgetNameChange={isRefund ? onBucketFromChange : onBucketToChange}
          isExpanded={isExpanded}
          onExpand={onExpand}
          onComplete={onComplete}
          onCollapse={onCollapse}
          label={isNewMoney ? 'Куда положить' : undefined}
        />
        {isNewMoney && bucketTo === DEFAULT_BUCKET_ID && (
          <p className="is-size-7 has-text-grey mb-3">
            Чтобы потратить в этом месяце, увеличьте план бюджета
          </p>
        )}
      </>
    )
  }

  function PayeeStep({ isExpanded, onExpand, onComplete, onCollapse }: PayeeStepProps) {
    return (
      <Payee
        type={type}
        payee={payee}
        payees={payees}
        onPayeeChange={onPayeeChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
        onCollapse={onCollapse}
      />
    )
  }

  function AccountToStep({ isExpanded, onExpand, onComplete, onCollapse }: AccountToStepProps) {
    return (
      <Account
        AccountSelect={AccountSelect}
        account={accountTo}
        accountOptions={accountOptions}
        onAccountChange={onAccountToChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
        onCollapse={onCollapse}
        label="На счёт"
      />
    )
  }

  function BucketFromStep({ isExpanded, onExpand, onComplete, onCollapse }: BucketFromStepProps) {
    return (
      <BudgetName
        budgetName={bucketFrom}
        budgetNameOptions={type === 'expense' ? sourceBucketOptions : allBucketOptions}
        onBudgetNameChange={onBucketFromChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
        onCollapse={onCollapse}
        label="Из конверта"
      />
    )
  }

  function BucketToStep({ isExpanded, onExpand, onComplete, onCollapse }: BucketToStepProps) {
    return (
      <BudgetName
        budgetName={bucketTo}
        budgetNameOptions={allBucketOptions}
        onBudgetNameChange={onBucketToChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
        onComplete={onComplete}
        onCollapse={onCollapse}
        label="В конверт"
      />
    )
  }

  function CommentStep({ isExpanded, onExpand, onComplete, onCollapse }: CommentStepProps) {
    return (
      <Comment
        comment={comment}
        comments={comments}
        isExpanded={isExpanded}
        onCommentChange={onCommentChange}
        onExpand={onExpand}
        onComplete={onComplete}
        onCollapse={onCollapse}
      />
    )
  }

  function DatetimeStep({ isExpanded, onExpand }: DatetimeStepProps) {
    return (
      <Datetime
        datetime={datetime}
        note={datetimeNote}
        onDatetimeChange={onDatetimeChange}
        isExpanded={isExpanded}
        onExpand={onExpand}
      />
    )
  }

  const handleSave = useCallback(async () => {
    setIsLoading(true)
    await onSave()
    setIsLoading(false)
  }, [onSave])

  const SaveButtonWrapper = () => (
    <SaveButton isValid={isValid} isLoading={isLoading} onSave={handleSave} />
  )

  return (
    <FormLayout
      type={type}
      incomeKind={incomeKind}
      bucketFrom={bucketFrom}
      bucketTo={bucketTo}
      canChooseSource={canChooseSource}
      AmountStep={AmountStep}
      CurrencyStep={CurrencyStep}
      TypeStep={TypeStep}
      AccountStep={AccountStep}
      CategoryStep={CategoryStep}
      IncomeKindStep={IncomeKindStep}
      BudgetNameStep={BudgetNameStep}
      PayeeStep={PayeeStep}
      AccountToStep={AccountToStep}
      BucketFromStep={BucketFromStep}
      BucketToStep={BucketToStep}
      CommentStep={CommentStep}
      DatetimeStep={DatetimeStep}
      PartsStep={(stepProps) =>
        type !== '' && (
          <Parts
            type={type}
            parts={parts}
            mainPartAmount={mainPartAmount}
            currency={currency}
            allBucketOptions={partBucketOptions}
            orderBucketOptions={orderBucketOptions}
            orderCategoryOptions={orderCategoryOptions}
            getComments={getComments}
            onChange={onPartsChange}
            {...stepProps}
          />
        )
      }
      SaveButton={SaveButtonWrapper}
    />
  )
}

export default StepByStepTransactionForm
