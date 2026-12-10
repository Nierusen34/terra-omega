(function(){
"use strict";

window.TerraOmegaConfig = window.TerraOmegaConfig || window.TerraZConfig || {};
window.TerraZConfig = window.TerraOmegaConfig;

window.TerraOmegaConfig.publishing = {
  enabled: true,
  deploymentStrategy: "controlled-vercel-checkpoint",
  apiBase: "https://terra-omega-rpg.vercel.app",
  repository: "Nierusen34/terra-omega",
  branch: "main"
};
})();