import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@rondevu/features/di/di";
import { DashboardService } from "../services/DashboardService";
import { moduleLoader as dashboardRepositoryModuleLoader } from "./DashboardRepository.module";
import { DASHBOARD_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = DASHBOARD_DI_TOKENS.DASHBOARD_SERVICE;
const moduleToken = DASHBOARD_DI_TOKENS.DASHBOARD_SERVICE_MODULE;

const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: DashboardService,
  depsMap: {
    dashboardRepository: dashboardRepositoryModuleLoader,
  },
});

export const moduleLoader: ModuleLoader = {
  token,
  loadModule,
};

export type { DashboardService };
