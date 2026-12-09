export async function mockJluEditor(page){
 await page.addInitScript(()=>{
  const app=window.TerraOmegaApp=window.TerraOmegaApp||{};
  let backend=app.backend;
  Object.defineProperty(app,"backend",{configurable:true,get(){return backend;},set(value){backend=value;if(value)value.isAuthenticated=()=>sessionStorage.getItem("jlu-test-role")!=="public";}});
  if(backend)backend.isAuthenticated=()=>sessionStorage.getItem("jlu-test-role")!=="public";
 });
}
