import styled from 'styled-components'

interface Props {
  totalAmount: number
  spentAmount: number
  externalRatio: number | null
  jarAmount?: number // the part of the spending that came from the leftover of a piggy bank
}

const ProgressBarWrapper = styled.div`
  position: relative;
`

const ProgressBarContainer = styled.div`
  display: flex;
  height: 4px;
  border-radius: 2px;
  overflow: hidden;
`

const ProfitBar = styled.div<{ width: number }>`
  width: ${({ width }) => width * 100}%;
  background-color: #4ec56d;
`

export const PLAN_COLOR = '#6097d9'
export const JAR_COLOR = '#8f7fd6'
export const OVER_COLOR = '#ff6741'

const SpentBar = styled.div<{ width: number }>`
  width: ${({ width }) => width * 100}%;
  background-color: ${PLAN_COLOR};
`

const JarBar = styled.div<{ width: number }>`
  width: ${({ width }) => width * 100}%;
  background-color: ${JAR_COLOR};
`

const RemainingBar = styled.div<{ width: number }>`
  width: ${({ width }) => width * 100}%;
  background-color: #edf4ff;
`

const OverdraftBar = styled.div<{ width: number }>`
  width: ${({ width }) => width * 100}%;
  background-color: ${OVER_COLOR};
`

const ExternalRatioBar = styled.div<{ $left: number }>`
  position: absolute;
  top: -4px;
  bottom: -4px;
  width: 1px;
  left: ${({ $left }) => $left * 100}%;
  background-color: #000000;
  opacity: 0.3;
`

export default function BudgetProgressBar({
  totalAmount,
  spentAmount,
  externalRatio,
  jarAmount = 0,
}: Props) {
  let profitRatio = 0
  let remainingRatio = 0
  let spentRatio = 0
  let jarRatio = 0
  let overdraftRatio = 0

  // zero, or a leftover overspent by more than was added
  if (totalAmount <= 0) {
    if (spentAmount === totalAmount) {
      remainingRatio = 1
    } else if (spentAmount < totalAmount) {
      profitRatio = 1
    } else {
      overdraftRatio = 1
    }
  } else {
    const maxAmount = Math.max(totalAmount, spentAmount, totalAmount - spentAmount)
    profitRatio = Math.max(-spentAmount / maxAmount, 0)
    jarRatio = jarAmount / maxAmount
    spentRatio = Math.min(spentAmount, totalAmount) / maxAmount - jarRatio
    remainingRatio = Math.max((totalAmount - spentAmount) / maxAmount, 0)
    overdraftRatio = Math.max((spentAmount - totalAmount) / maxAmount, 0)
  }

  return (
    <ProgressBarWrapper>
      <ProgressBarContainer>
        {profitRatio > 0 && <ProfitBar width={profitRatio} />}
        {spentRatio > 0 && <SpentBar width={spentRatio} />}
        {jarRatio > 0 && <JarBar width={jarRatio} />}
        {remainingRatio > 0 && <RemainingBar width={remainingRatio} />}
        {overdraftRatio > 0 && <OverdraftBar width={overdraftRatio} />}
      </ProgressBarContainer>
      {externalRatio !== null && <ExternalRatioBar $left={externalRatio} />}
    </ProgressBarWrapper>
  )
}
