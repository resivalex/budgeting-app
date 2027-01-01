import { useEffect, useState } from 'react'
import Login from './Login'
import { DbService, BackendService, ServiceProvider, StorageService } from '@/services'
import AuthorizedAppContainer from './AuthorizedAppContainer'

type ConfigType = {
  backendUrl: string
  backendToken: string
  dbUrl: string
}

const readConfig = () => new StorageService().get('config')

export default function AppContainer() {
  const [config, setConfig] = useState<ConfigType | null>(readConfig)
  const [backendService, setBackendService] = useState<BackendService | null>(null)
  const [dbService, setDbService] = useState<DbService | null>(null)

  useEffect(() => {
    if (!config) {
      return
    }
    const service = new BackendService(config.backendUrl, config.backendToken)
    setBackendService(service)
  }, [config])

  useEffect(() => {
    if (!config) {
      return
    }
    const service = new DbService({
      dbUrl: config.dbUrl,
    })
    setDbService(service)
  }, [config])

  if (!config) {
    return <Login onSuccessfulLogin={() => setConfig(readConfig())} />
  }

  if (!backendService) {
    return null
  }
  if (!dbService) {
    return null
  }
  return (
    <ServiceProvider backendService={backendService} dbService={dbService}>
      <AuthorizedAppContainer />
    </ServiceProvider>
  )
}
