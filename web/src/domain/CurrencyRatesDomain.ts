import { CurrencyConfigsDTO } from '@/types'

export interface LatestRate {
  currency: string
  rate: number
  date: string
}

class CurrencyRatesDomain {
  static buildLatestRates(currencyConfigs: CurrencyConfigsDTO, mainCurrency: string): LatestRate[] {
    const latestMentionDate = new Map<string, string>()
    for (const { date, config } of currencyConfigs.monthCurrencyConfigs) {
      const currencies = [config.mainCurrency, ...config.conversionRates.map((r) => r.currency)]
      for (const currency of currencies) {
        if (!latestMentionDate.has(currency) || date > latestMentionDate.get(currency)!) {
          latestMentionDate.set(currency, date)
        }
      }
    }

    // Bridge older configs through currencies already seen in newer configs.
    const knownValues = CurrencyRatesDomain.bridgeRates(
      [...currencyConfigs.monthCurrencyConfigs].sort((a, b) => b.date.localeCompare(a.date)),
    )

    const mainValue = knownValues.get(mainCurrency)
    if (!mainValue) return []

    const result: LatestRate[] = []
    knownValues.forEach((value, currency) => {
      if (currency === mainCurrency) return
      result.push({
        currency,
        rate: mainValue / value,
        date: latestMentionDate.get(currency) ?? '',
      })
    })
    result.sort((a, b) => a.currency.localeCompare(b.currency))
    return result
  }

  // Currency values in one arbitrary unit (value(a) / value(b) = how many b one a buys).
  // The first config sets the scale; each next one adds its new currencies through the shared ones.
  private static bridgeRates(
    configs: CurrencyConfigsDTO['monthCurrencyConfigs'],
  ): Map<string, number> {
    const knownValues = new Map<string, number>()
    for (const { config } of configs) {
      const ratesToMain = [
        { currency: config.mainCurrency, rateToMain: 1 },
        ...config.conversionRates.map((cr) => ({
          currency: cr.currency,
          rateToMain: cr.rate,
        })),
      ]

      if (knownValues.size === 0) {
        ratesToMain.forEach(({ currency, rateToMain }) => {
          knownValues.set(currency, 1 / rateToMain)
        })
        continue
      }

      const knownRates = ratesToMain.filter(({ currency }) => knownValues.has(currency))
      const newRates = ratesToMain.filter(({ currency }) => !knownValues.has(currency))

      if (newRates.length === 0 || knownRates.length === 0) continue

      const logImpliedMain =
        knownRates.reduce(
          (sum, { currency, rateToMain }) =>
            sum + Math.log(knownValues.get(currency)!) + Math.log(rateToMain),
          0,
        ) / knownRates.length

      newRates.forEach(({ currency, rateToMain }) => {
        knownValues.set(currency, Math.exp(logImpliedMain) / rateToMain)
      })
    }
    return knownValues
  }

  // Rates of a month ('YYYY-MM-01'): its own config and older ones only, never later ones.
  static buildMonthRates(currencyConfigs: CurrencyConfigsDTO, month: string): Map<string, number> {
    return CurrencyRatesDomain.bridgeRates(
      currencyConfigs.monthCurrencyConfigs
        .filter((c) => c.date <= month)
        .sort((a, b) => b.date.localeCompare(a.date)),
    )
  }
}

export default CurrencyRatesDomain
