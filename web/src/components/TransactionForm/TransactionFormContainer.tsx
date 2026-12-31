import {
  useState,
  useMemo,
  useCallback,
  FC,
  Ref,
  forwardRef,
  useImperativeHandle,
  useRef,
  useEffect,
} from 'react'
import { v4 as uuidv4 } from 'uuid'
import _ from 'lodash'
import dayjs from 'dayjs'
import ruLocale from 'dayjs/locale/ru'
import { useAtomValue } from 'jotai'
import { monthCalendarAtom } from '@/state'
import { TransactionDTO } from '@/types'
import {
  convertToLocaleTime,
  convertToUtcTime,
  deriveBucketId,
  deriveTransactionType,
  getMainBucketId,
  getMainPartAmount,
  isNewMoney,
  TransactionType,
} from '@/utils'
import { DEFAULT_BUCKET_ID, getBoundBuckets, IncomeKind, isPiggyBank } from '@/domain'
import StepByStepTransactionForm from './StepByStepTransactionForm'
import { PartDraft } from './FormInputs'
import { useNavigate, useParams } from 'react-router-dom'
import { useTransactionFormDomain } from '@/hooks'

dayjs.locale(ruLocale)

export default function TransactionFormContainer({
  LimitedAccountSelect,
  onApply,
}: {
  LimitedAccountSelect: FC<{
    value: string
    onChange: (value: string) => void
    availableNames: string[]
    ref?: Ref<{ focus: () => void }>
  }>
  onApply: (t: TransactionDTO) => Promise<void>
}) {
  const [type, setType] = useState<TransactionType | ''>('expense')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState('')
  const [category, setCategory] = useState('')
  const [payee, setPayee] = useState('')
  const [comment, setComment] = useState('')
  const [datetime, setDatetime] = useState(new Date().toISOString())
  const [accountFrom, setAccountFrom] = useState('')
  const [accountTo, setAccountTo] = useState('')
  // 'default' also on the outside side, where they are not used
  const [chosenBucketFrom, setBucketFrom] = useState('default')
  const [chosenBucketTo, setBucketTo] = useState('default')
  const [incomeKind, setIncomeKind] = useState<IncomeKind | ''>('') // chosen by hand in a new record
  const [parts, setParts] = useState<PartDraft[]>([])

  const {
    categoryOptions,
    bucketOptions,
    coloredAccounts,
    transactions,
    allCurrencies,
    allPayees,
    allComments,
    buckets,
    spendingLimits,
    domain,
  } = useTransactionFormDomain()

  const calendar = useAtomValue(monthCalendarAtom)

  // A bound account always works with its envelope, any other account never does.
  const boundBuckets = useMemo(() => getBoundBuckets(buckets), [buckets])
  const isBound = (bucketId: string) => [...boundBuckets.values()].includes(bucketId)
  const bucketOf = (accountId: string, chosen: string) =>
    boundBuckets.get(accountId) ?? (isBound(chosen) ? DEFAULT_BUCKET_ID : chosen)
  const bucketFrom = bucketOf(accountFrom, chosenBucketFrom)
  const bucketTo = bucketOf(accountTo, chosenBucketTo)

  const navigate = useNavigate()
  const { transactionId } = useParams()
  const curTransaction = useMemo(
    () => transactions.find((t: TransactionDTO) => t._id === transactionId),
    [transactions, transactionId],
  )
  const lastSerializedTransactionRef = useRef('')

  const initializeFormFromTransaction = (t: TransactionDTO) => {
    const txType = deriveTransactionType(t)
    setType(txType)
    setAmount(`${parseFloat(t.amount)}`.replace(',', '.'))
    setCurrency(t.currency)
    setCategory(t.category)
    setComment(t.comment)
    setDatetime(convertToLocaleTime(t.datetime))

    setAccountFrom(t.account_from)
    setAccountTo(t.account_to)
    setBucketFrom(t.bucket_from || 'default')
    setBucketTo(t.bucket_to || 'default')
    setIncomeKind(txType !== 'income' ? '' : isNewMoney(t) ? 'new' : 'refund')
    setPayee(t.counterparty)

    // The main budget side of a part is kept as '' so it follows a later change of the main budget.
    const main = txType === 'transfer' ? null : deriveBucketId(t)
    setParts(
      (t.reallocations ?? []).map((r) => ({
        from: txType === 'income' && r.bucket_from === main ? '' : r.bucket_from,
        to: txType === 'expense' && r.bucket_to === main ? '' : r.bucket_to,
        amount: `${parseFloat(r.amount)}`,
        category: r.category,
        comment: r.comment,
      })),
    )
  }

  useEffect(() => {
    if (!transactionId) {
      return
    }

    if (!curTransaction) {
      navigate('/', { replace: true })
      return
    }

    const serializedTransaction = JSON.stringify(curTransaction)

    if (serializedTransaction !== lastSerializedTransactionRef.current) {
      initializeFormFromTransaction(curTransaction)
      lastSerializedTransactionRef.current = serializedTransaction
    }
  }, [navigate, curTransaction, transactionId])

  const resetForm = () => {
    setType('')
    setAmount('')
    setCurrency('')
    setCategory('')
    setPayee('')
    setComment('')
    setDatetime(new Date().toISOString())
    setAccountFrom('')
    setAccountTo('')
    setBucketFrom('default')
    setBucketTo('default')
    setIncomeKind('')
    setParts([])
  }

  useEffect(() => {
    if (!transactionId) {
      resetForm()
    }
  }, [transactionId])

  const { availableCurrencies, availableColoredAccounts } = useMemo(
    () => domain.getAvailableCurrenciesAndAccounts(currency, allCurrencies, coloredAccounts),
    [domain, currency, allCurrencies, coloredAccounts],
  )

  const availableAccountNames = useMemo(
    () => availableColoredAccounts.map((a) => a.account),
    [availableColoredAccounts],
  )

  const AccountSelect: FC<{
    value: string
    onChange: (value: string) => void
    ref?: Ref<{ focus: () => void }>
  }> = useMemo(
    () =>
      forwardRef(({ value, onChange }: { value: string; onChange: (v: string) => void }, ref) => {
        const limitedAccountSelectRef = useRef<any>(null)

        useImperativeHandle(ref, () => ({
          focus: () => {
            if (limitedAccountSelectRef.current && limitedAccountSelectRef.current.focus) {
              limitedAccountSelectRef.current.focus()
            }
          },
        }))

        return (
          <LimitedAccountSelect
            ref={limitedAccountSelectRef}
            value={value}
            onChange={onChange}
            availableNames={availableAccountNames}
          />
        )
      }),
    [LimitedAccountSelect, availableAccountNames],
  )

  const payees = useMemo(
    () => domain.getPayeesByCategory(category, transactions, allPayees),
    [domain, category, transactions, allPayees],
  )

  const comments = useMemo(
    () => domain.getCommentsByCategory(category, transactions, allComments),
    [domain, category, transactions, allComments],
  )

  const handleDatetimeChange = (value: Date | null) => {
    if (value) {
      setDatetime(value.toISOString())
    } else {
      setDatetime(new Date().toISOString())
    }
  }

  const isValid = domain.validateTransaction({
    datetime,
    amount,
    category,
    type,
    currency,
    accountFrom,
    accountTo,
    incomeKind,
    bucketTo,
    parts,
  })

  const handleSave = async () => {
    if (type === '') {
      return
    }
    if (!isValid) {
      return
    }
    const transaction = domain.buildTransactionDTO({
      id: transactionId || 'tx:' + uuidv4(),
      datetime: convertToUtcTime(datetime),
      category,
      type,
      amount,
      currency,
      payee,
      comment,
      accountFrom,
      accountTo,
      bucketFrom,
      bucketTo,
      isRefund: incomeKind === 'refund',
      parts,
    })
    await onApply(transaction)
  }

  const adjustCurrencyAndAccounts = (newType: string, newCurrency: string) => {
    if (domain.shouldResetCurrency(newCurrency, allCurrencies, coloredAccounts)) {
      setCurrency('')
    }
    if (domain.shouldResetAccount(accountFrom, newCurrency, coloredAccounts)) {
      setAccountFrom('')
    }
    if (domain.shouldResetAccount(accountTo, newCurrency, coloredAccounts)) {
      setAccountTo('')
    }
  }

  const handleTypeChange = (newType: TransactionType) => {
    const oldType = type

    let newAccountFrom = accountFrom
    let newAccountTo = accountTo
    let newBucketFrom = bucketFrom
    let newBucketTo = bucketTo

    // Map main account between accountFrom/accountTo when the "visible" field changes
    if (oldType === 'income' && (newType === 'expense' || newType === 'transfer')) {
      if (!newAccountFrom && newAccountTo) {
        newAccountFrom = newAccountTo
        if (newType === 'expense') newAccountTo = ''
      }
    } else if ((oldType === 'expense' || oldType === 'transfer') && newType === 'income') {
      if (!newAccountTo && newAccountFrom) {
        newAccountTo = newAccountFrom
        newAccountFrom = ''
      }
    }

    // The budget follows the own account; a transfer has none.
    if (newType === 'transfer' || oldType === 'transfer') {
      newBucketFrom = DEFAULT_BUCKET_ID
      newBucketTo = DEFAULT_BUCKET_ID
    } else if (newType !== oldType) {
      newBucketFrom = bucketTo
      newBucketTo = bucketFrom
    }

    // Validate currency and accounts for the new type
    let newCurrency = currency
    if (domain.shouldResetCurrency(newCurrency, allCurrencies, coloredAccounts)) {
      newCurrency = ''
    }
    if (domain.shouldResetAccount(newAccountFrom, newCurrency, coloredAccounts)) {
      newAccountFrom = ''
    }
    if (domain.shouldResetAccount(newAccountTo, newCurrency, coloredAccounts)) {
      newAccountTo = ''
    }

    setType(newType)
    setCurrency(newCurrency)
    setAccountFrom(newAccountFrom)
    setAccountTo(newAccountTo)
    setBucketFrom(newBucketFrom)
    setBucketTo(newBucketTo)
    if (newType !== oldType) setIncomeKind('')
    setParts((current) =>
      current.map((p) => {
        // A part's own budget and its main-budget side swap places between expense and income.
        if (
          (oldType === 'expense' && newType === 'income') ||
          (oldType === 'income' && newType === 'expense')
        ) {
          return { ...p, from: p.to, to: p.from }
        }
        // A transfer has no main budget.
        if (newType === 'transfer') {
          return { ...p, from: p.from || 'default', to: p.to || 'default' }
        }
        return p
      }),
    )
  }

  // Refunds and new money go to different buckets, so all of them are chosen again.
  const handleIncomeKindChange = (kind: IncomeKind) => {
    if (kind === incomeKind) return
    setIncomeKind(kind)
    if (kind === 'refund' && incomeKind === '') return // an expense turned into its refund keeps the budget
    setBucketFrom(DEFAULT_BUCKET_ID)
    setBucketTo(DEFAULT_BUCKET_ID)
    setParts((current) => current.map((p) => ({ ...p, from: '', to: '' })))
  }

  const handleAmountChange = (amount: string) => setAmount(amount)

  const handlePayeeChange = (payee: string) => setPayee(payee)

  const handleCommentChange = (comment: string) => setComment(comment)

  const handleCurrencyChange = (currency: string) => {
    setCurrency(currency)
    adjustCurrencyAndAccounts(type, currency)
  }

  const handleCategoryChange = (category: string) => setCategory(category)

  const isNewMoneyForm = type === 'income' && incomeKind === 'new'
  const activeBucket =
    type === ''
      ? DEFAULT_BUCKET_ID
      : getMainBucketId({ bucket_from: bucketFrom, bucket_to: bucketTo }, type)

  // Categories of the bucket's spending limit first.
  const orderCategoryOptions = useCallback(
    (bucketId: string) => {
      const spendingLimit =
        bucketId && bucketId !== 'default'
          ? spendingLimits.limits.find((l) => l.bucketId === bucketId)
          : undefined
      if (!spendingLimit) {
        return categoryOptions
      }
      const budgetCategories = categoryOptions.filter((o) =>
        spendingLimit.categories.includes(o.value),
      )
      const otherCategories = categoryOptions.filter(
        (o) => !spendingLimit.categories.includes(o.value),
      )
      return [...budgetCategories, ...otherCategories]
    },
    [categoryOptions, spendingLimits],
  )

  // Buckets whose spending limit includes the category first, the default bucket last.
  const orderBucketOptions = useCallback(
    (forCategory: string) => {
      const matchingIds = domain.getBucketIdsForCategory(forCategory, spendingLimits)
      const matching = bucketOptions.filter(
        (o) => o.value !== 'default' && matchingIds.includes(o.value),
      )
      const nonMatching = bucketOptions.filter(
        (o) => o.value !== 'default' && !matchingIds.includes(o.value),
      )
      const defaultOption = bucketOptions.find((o) => o.value === 'default')
      return [...matching, ...nonMatching, ...(defaultOption ? [defaultOption] : [])]
    },
    [domain, bucketOptions, spendingLimits],
  )

  const getComments = useCallback(
    (forCategory: string) => domain.getCommentsByCategory(forCategory, transactions, allComments),
    [domain, transactions, allComments],
  )

  const orderedCategoryOptions = useMemo(
    () => orderCategoryOptions(activeBucket),
    [orderCategoryOptions, activeBucket],
  )

  const orderedBucketOptions = useMemo(
    () => orderBucketOptions(category),
    [orderBucketOptions, category],
  )

  const handleAccountFromChange = (value: string) => setAccountFrom(value)
  const handleAccountToChange = (value: string) => setAccountTo(value)
  const handleBucketFromChange = (value: string) => setBucketFrom(value)
  const handleBucketToChange = (value: string) => setBucketTo(value)

  const mainPartAmount =
    type === 'expense' || type === 'income'
      ? getMainPartAmount(
          domain.buildTransactionDTO({
            id: '',
            datetime: '',
            category,
            type,
            amount: amount || '0',
            currency,
            payee,
            comment,
            accountFrom,
            accountTo,
            bucketFrom,
            bucketTo,
            isRefund: false,
            parts,
          }),
          type,
        )
      : null

  const viewDatetime = new Date(datetime)

  // The phone and the place where the family lives can disagree on the month.
  const budgetMonth = _.isNaN(viewDatetime.getTime())
    ? ''
    : calendar.monthOf(convertToUtcTime(viewDatetime))
  const datetimeNote =
    budgetMonth && budgetMonth !== dayjs(viewDatetime).format('YYYY-MM-01')
      ? `Учитывается в ${dayjs(budgetMonth).format('D MMMM').slice(2, -1)}е`
      : ''

  type Option = { value: string }
  const isFree = (o: Option) => !isBound(o.value)
  // envelopes the side of this account can name
  const ofAccount = (accountId: string) => (o: Option) =>
    boundBuckets.has(accountId) ? o.value === boundBuckets.get(accountId) : isFree(o)

  // New money is put aside, not spent: into the wallet or a piggy bank. A bound account puts it into its envelope.
  const newMoneyBucketOptions = buckets.buckets
    .filter(
      (b) =>
        b.id === DEFAULT_BUCKET_ID ||
        b.id === bucketTo ||
        parts.some((p) => p.from === b.id || p.to === b.id) ||
        boundBuckets.get(accountTo) === b.id ||
        isPiggyBank(spendingLimits, b.id, budgetMonth || calendar.currentMonth()),
    )
    .map((b) => ({ value: b.id, label: b.name }))
  const budgetNameOptions = (
    isNewMoneyForm
      ? newMoneyBucketOptions
      : type === 'income'
        ? orderedBucketOptions.filter((o) => o.value !== DEFAULT_BUCKET_ID)
        : orderedBucketOptions
  ).filter(ofAccount(type === 'income' ? accountTo : accountFrom))

  if (coloredAccounts.length === 0) {
    return null
  }

  return (
    <StepByStepTransactionForm
      // Functional components
      AccountSelect={AccountSelect}
      // Basic transaction details
      type={type}
      amount={amount}
      currency={currency}
      category={category}
      payee={payee}
      comment={comment}
      datetime={viewDatetime}
      accountFrom={accountFrom}
      accountTo={accountTo}
      bucketFrom={bucketFrom}
      bucketTo={bucketTo}
      incomeKind={incomeKind}
      onIncomeKindChange={handleIncomeKindChange}
      bucketFromOptions={bucketOptions.filter(ofAccount(accountFrom))}
      bucketToOptions={bucketOptions.filter(ofAccount(accountTo))}
      partBucketOptions={(isNewMoneyForm ? newMoneyBucketOptions : bucketOptions).filter(isFree)}
      datetimeNote={datetimeNote}
      onAccountFromChange={handleAccountFromChange}
      onAccountToChange={handleAccountToChange}
      onBucketFromChange={handleBucketFromChange}
      onBucketToChange={handleBucketToChange}
      parts={parts}
      mainPartAmount={mainPartAmount}
      onPartsChange={setParts}
      orderBucketOptions={(forCategory) =>
        (isNewMoneyForm ? newMoneyBucketOptions : orderBucketOptions(forCategory)).filter(isFree)
      }
      orderCategoryOptions={orderCategoryOptions}
      getComments={getComments}
      // Event handlers for basic transaction details
      onTypeChange={handleTypeChange}
      onAmountChange={handleAmountChange}
      onCategoryChange={handleCategoryChange}
      onPayeeChange={handlePayeeChange}
      onCommentChange={handleCommentChange}
      onDatetimeChange={handleDatetimeChange}
      // Dropdown options
      accounts={availableColoredAccounts}
      categoryOptions={orderedCategoryOptions}
      budgetNameOptions={budgetNameOptions}
      currencies={availableCurrencies}
      payees={payees}
      comments={comments}
      // Event handlers for dropdown options
      onCurrencyChange={handleCurrencyChange}
      // Validation and Save event
      isValid={isValid}
      onSave={handleSave}
    />
  )
}
