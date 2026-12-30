import styled from 'styled-components'

interface Props {
  totalAmount: number
  spentAmount: number
  externalRatio: number | null // how much of the month has passed; null: no mark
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

// the gap is the end of the plan
const OverdraftBar = styled.div<{ width: number; $hasGap: boolean }>`
  margin-left: ${({ $hasGap }) => ($hasGap ? 3 : 0)}px;
  width: ${({ width }) => width * 100}%;
  background-color: ${OVER_COLOR};
`

export const TodayMark = styled.div<{ $left: number }>`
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
  const total = Math.max(totalAmount, 0)
  const spent = Math.max(spentAmount, 0) // more refunds than spending: an empty bar
  const over = Math.max(spent - total, 0)
  // an old debt with nothing spent is overspending too
  const whole = Math.max(total, spent) || 1
  const isOver = over > 0 || totalAmount < 0
  const jarRatio = Math.max(jarAmount, 0) / whole
  const spentRatio = Math.min(spent, total) / whole - jarRatio
  const overRatio = isOver ? 1 - total / whole : 0

  return (
    <ProgressBarWrapper>
      <ProgressBarContainer>
        {spentRatio > 0 && <SpentBar width={spentRatio} />}
        {jarRatio > 0 && <JarBar width={jarRatio} />}
        {overRatio > 0 && <OverdraftBar width={overRatio} $hasGap={total > 0} />}
        {!isOver && <RemainingBar width={1 - spent / whole} />}
      </ProgressBarContainer>
      {externalRatio !== null && !isOver && <TodayMark $left={externalRatio} />}
    </ProgressBarWrapper>
  )
}
