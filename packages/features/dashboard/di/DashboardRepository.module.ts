import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@rondevu/features/di/di";
import { moduleLoader as prismaModuleLoader } from "@rondevu/features/di/modules/Prisma";
import { DashboardRepository } from "../repositories/DashboardRepository";
import { DASHBOARD_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = DASHBOARD_DI_TOKENS.DASHBOARD_REPOSITORY;
const moduleToken = DASHBOARD_DI_TOKENS.DASHBOARD_REPOSITORY_MODULE;

const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: DashboardRepository,
  dep: prismaModuleLoader,
});

export const moduleLoader: ModuleLoader = {
  token,
  loadModule,
};
