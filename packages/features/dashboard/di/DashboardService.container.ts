import { createContainer } from "@rondevu/features/di/di";
import { type DashboardService, moduleLoader as dashboardServiceModuleLoader } from "./DashboardService.module";

const dashboardServiceContainer = createContainer();

export function getDashboardService(): DashboardService {
  dashboardServiceModuleLoader.loadModule(dashboardServiceContainer);
  return dashboardServiceContainer.get<DashboardService>(dashboardServiceModuleLoader.token);
}
