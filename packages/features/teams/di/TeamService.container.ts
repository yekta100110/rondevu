import { createContainer } from "@rondevu/features/di/di";
import { type TeamService, moduleLoader as teamServiceModuleLoader } from "./TeamService.module";

const container = createContainer();

export function getTeamService(): TeamService {
  teamServiceModuleLoader.loadModule(container);
  return container.get<TeamService>(teamServiceModuleLoader.token);
}
