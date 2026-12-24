import { CategoryExpansionsDTO, AccountPropertiesDTO, PlanListDTO } from '@/types'
import { DbService } from '@/services'

class SettingsDomain {
  private readonly dbService: DbService

  constructor(dbService: DbService) {
    this.dbService = dbService
  }

  async loadCategoryExpansions(): Promise<CategoryExpansionsDTO> {
    return this.dbService.getCategoryExpansions()
  }

  async loadAccountProperties(): Promise<AccountPropertiesDTO> {
    return this.dbService.getAccountProperties()
  }

  async loadPlanList(): Promise<PlanListDTO> {
    return this.dbService.getPlanList()
  }
}

export default SettingsDomain
