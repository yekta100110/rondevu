import { bindModuleToClassOnToken, createModule, type ModuleLoader } from "@rondevu/features/di/di";
import { moduleLoader as prismaModuleLoader } from "@rondevu/features/di/modules/Prisma";
import { TeamRepository } from "../repositories/TeamRepository";
import { TEAMS_DI_TOKENS } from "./tokens";

const thisModule = createModule();
const token = TEAMS_DI_TOKENS.TEAM_REPOSITORY;
const moduleToken = TEAMS_DI_TOKENS.TEAM_REPOSITORY_MODULE;
const loadModule = bindModuleToClassOnToken({
  module: thisModule,
  moduleToken,
  token,
  classs: TeamRepository,
  dep: prismaModuleLoader,
});

export const moduleLoader: ModuleLoader = { token, loadModule };
