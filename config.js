(function(){
"use strict";

window.TerraOmegaConfig = window.TerraOmegaConfig || window.TerraZConfig || {};
window.TerraZConfig = window.TerraOmegaConfig;
// Canonical share target; legacy aliases remain usable and are not redirected.
window.TerraOmegaConfig.publicSiteUrl = "https://terra-omega-rpg.vercel.app/";

window.TerraOmegaConfig.publishing = {
  enabled: true,
  deploymentStrategy: "controlled-vercel-checkpoint",
  apiBase: "https://terra-omega-rpg.vercel.app",
  repository: "Nierusen34/terra-omega",
  branch: "main"
};
})();