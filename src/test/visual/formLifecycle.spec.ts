import { expect, test, type Locator, type Page } from "@playwright/test";
import { appliedFilter, leaveFilters, openFilter } from "./filters";
import { fixtureFormId } from "./formFixtures";

// Approved BA scenes use synthetic configuration only; confirmations never submit a mutation.
async function openMenu(page: Page, es: boolean) {
 const trigger=page.getByRole("button",{name:es?"Acciones del formulario":"Form actions"});
 await trigger.focus();await trigger.press("Enter");
 return {trigger,menu:page.getByRole("menu")};
}
async function assertContained(page:Page,width:number) {
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}
async function assertMobileDialog(dialog:Locator,width:number,height:number) {
 const bounds=(await dialog.boundingBox())!;
 expect(bounds.x).toBe(0);expect(bounds.y).toBe(0);expect(bounds.width).toBe(width);expect(bounds.height).toBe(height);
 const footer=dialog.locator('[data-slot="dialog-footer"]');
 const before=(await footer.boundingBox())!;
 const body=dialog.locator(".overflow-y-auto").first();
 await body.evaluate(node=>{node.scrollTop=node.scrollHeight;});
 const after=(await footer.boundingBox())!;
 expect(after.y).toBe(before.y);expect(after.y+after.height).toBeLessThanOrEqual(height);
 expect(await dialog.evaluate(node=>node.scrollWidth)).toBeLessThanOrEqual(width);
}
for(const language of ["es","en"] as const) for(const width of [390,320]) {
 const es=language==="es";
 test("BA1 lifecycle table and contained scrolling "+language+" "+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto("/src/test/visual/index.html?screen=/formularios&scenario=forms-lifecycle-table&lang="+language);
  const table=page.getByRole("table");await expect(table).toBeVisible();
  // On the phone the filters go behind one button (FV2-A); «Activos» is the usual state, not an applied filter.
  await expect(page.getByRole("button",{name:es?"Filtros y orden":"Filters and order",exact:true})).toBeVisible();
  const area=page.locator('[data-slot="table-container"]');
  expect(await area.evaluate(node=>node.scrollWidth)).toBeGreaterThan(await area.evaluate(node=>node.clientWidth));
  await assertContained(page,width);
  await page.screenshot({path:"test-results/form-lifecycle-ba1-active-"+language+"-"+width+".png",fullPage:true});
  await area.evaluate(node=>{node.scrollLeft=node.scrollWidth;});
  const draftDelete=page.getByRole("button",{name:es?"Eliminar Registrar entrega":"Delete Register delivery",exact:true});
  await expect(draftDelete).toBeVisible();await draftDelete.click();
  const draftDialog=page.getByRole("dialog");await expect(draftDialog.getByText(es?"No se deshace: deja de aparecer en los listados, no se puede volver a usar y el prefijo ENT queda reservado.":"This cannot be undone: it will no longer appear in lists, it cannot be used again and the ENT prefix remains reserved.",{exact:true})).toBeVisible();
  await expect(draftDialog.getByText(es?/En WhatsApp tampoco/:/Not on WhatsApp either/)).toHaveCount(0);
  await assertMobileDialog(draftDialog,width,900);await draftDialog.locator(".overflow-y-auto").first().evaluate(node=>{node.scrollTop=0;});
  await page.screenshot({path:"test-results/form-lifecycle-delete-draft-"+language+"-"+width+".png",fullPage:true});
  await draftDialog.press("Escape");await expect(draftDelete).toBeFocused();
  const states=await openFilter(page,es?"Estado":"Status");await expect(states.getByRole("option")).toHaveCount(4);
  await states.getByRole("option",{name:es?"Dados de baja":"Deactivated",exact:true}).click();await leaveFilters(page);
  await expect(appliedFilter(page,es?"Estado":"Status")).toHaveText(es?"Dados de baja×":"Deactivated×");
  await expect(table.getByRole("link",{name:es?"Control anterior":"Previous inspection",exact:true})).toBeVisible();
  // How the withdrawal goes in WhatsApp and its date, each in its own column (UD2).
  await expect(table.getByText(es?"Pendiente":"Pending",{exact:true})).toBeVisible();
  await expect(table.getByRole("columnheader",{name:es?"Deprecación":"Deprecation",exact:true})).toBeVisible();
  await assertContained(page,width);
  await page.screenshot({path:"test-results/form-lifecycle-ba1-deactivated-"+language+"-"+width+".png",fullPage:true});
 });
 for(const state of ["editor","deactivate","reactivate","delete"] as const) {
  test("BA lifecycle "+state+" "+language+" "+width,async({page})=>{
   await page.setViewportSize({width,height:900});
   const scenario=state==="editor"||state==="reactivate"?"forms-lifecycle-deactivated":state==="delete"?"forms-lifecycle-deletable":"forms-lifecycle-open";
   await page.goto("/src/test/visual/index.html?screen=/formularios/"+fixtureFormId+"&scenario="+scenario+"&lang="+language);
   await expect(page.getByRole("heading",{level:1,name:es?"Registrar visita":"Register visit",exact:true})).toBeVisible();
   if(state==="editor") {
    await expect(page.getByText(es?/Lo dio de baja /:/ deactivated it on /)).toBeVisible();
    await expect(page.getByText(es?/se deprecan cuando venzan los envíos abiertos/:/they will be deprecated when open sends expire/)).toBeVisible();
    const {menu}=await openMenu(page,es);
    await expect(menu.getByRole("menuitem",{name:es?/Eliminar/:/Delete/})).toHaveCount(0);
    await expect(menu.getByText(es?"Tiene respuestas y no se puede eliminar.":"It has responses and cannot be deleted.",{exact:true})).toBeVisible();
   } else {
    if(state==="reactivate") await page.getByRole("button",{name:es?"Reactivar":"Reactivate",exact:true}).click();
    else {const {menu}=await openMenu(page,es);await menu.getByRole("menuitem",{name:state==="delete"?(es?/Eliminar/:/Delete/):(es?/Dar de baja/:/Deactivate/)}).click();}
    const dialog=page.getByRole("dialog");await expect(dialog).toBeVisible();
    if(state==="delete") {await expect(dialog.getByText(es?"No se deshace: deja de aparecer en los listados, no se puede volver a usar y el prefijo VIS queda reservado.":"This cannot be undone: it will no longer appear in lists, it cannot be used again and the VIS prefix remains reserved.",{exact:true})).toBeVisible();await expect(dialog.getByText(es?"En WhatsApp tampoco: sus Flows se deprecan cuando no quedan envíos abiertos.":"Not on WhatsApp either: its Flows are deprecated once no open sends remain.",{exact:true})).toBeVisible();}
    const confirm=dialog.getByRole("button",{name:state==="reactivate"?(es?"Reactivar con la versión 2":"Reactivate with version 2"):state==="delete"?(es?"Eliminar formulario":"Delete form"):(es?"Dar de baja":"Deactivate"),exact:true});
    await expect(confirm).toBeEnabled();
    await assertMobileDialog(dialog,width,900);
    await page.screenshot({path:"test-results/form-lifecycle-"+state+"-end-"+language+"-"+width+".png",fullPage:true});
    await dialog.locator(".overflow-y-auto").first().evaluate(node=>{node.scrollTop=0;});
    await dialog.getByRole("button",{name:es?"Cancelar":"Cancel",exact:true}).focus();
   }
   await page.evaluate(()=>document.fonts.ready);await assertContained(page,width);
   await page.screenshot({path:"test-results/form-lifecycle-"+state+"-"+language+"-"+width+".png",fullPage:true});
   if(state!=="editor") {await page.getByRole("dialog").press("Escape");await expect(page.getByRole("dialog")).toHaveCount(0);await expect(page.getByRole("button",{name:state==="reactivate"?(es?"Reactivar":"Reactivate"):(es?"Acciones del formulario":"Form actions"),exact:true})).toBeFocused();}
   expect(await page.evaluate(()=>(window as typeof window & {formsFixture:{calls:{method:string;path:string}[]}}).formsFixture.calls.filter(call=>["POST","PUT","DELETE"].includes(call.method)&&!call.path.endsWith("/publication-checks")))).toEqual([]);
  });
 }
 test("BA6 unavailable suggestion can only be removed "+language+" "+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto("/src/test/visual/index.html?screen=/formularios/"+fixtureFormId+"&scenario=forms-lifecycle-suggestions&lang="+language);
  const row=page.getByRole("region",{name:es?"Sugerencia 2":"Suggestion 2",exact:true});await row.scrollIntoViewIfNeeded();await expect(page.getByRole("region",{name:es?"Sugerencia 1":"Suggestion 1",exact:true}).locator("ol > li")).toHaveCount(4);
  await expect(row.getByRole("button")).toHaveCount(1);
  await expect(row.getByText(es?"Dado de baja":"Deactivated",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:es?"Guardar sugerencias":"Save suggestions",exact:true})).toBeDisabled();
  await expect(page.getByRole("button",{name:es?"Guardar sugerencias":"Save suggestions",exact:true})).toHaveAccessibleDescription(es?"Este formulario está dado de baja. Quitá la sugerencia para guardar.":"This form is deactivated. Remove the suggestion to save.");
  await assertContained(page,width);await page.screenshot({path:"test-results/form-lifecycle-ba6-"+language+"-"+width+".png",fullPage:true});
  await row.getByRole("button",{name:es?"Quitar sugerencia 2":"Remove suggestion 2",exact:true}).click();
  await expect(page.getByRole("button",{name:es?"Editar sugerencia 1":"Edit suggestion 1",exact:true})).toBeFocused();
  await expect(page.getByRole("button",{name:es?"Guardar sugerencias":"Save suggestions",exact:true})).toBeEnabled();
  expect(await page.evaluate(()=>(window as typeof window & {formsFixture:{calls:{method:string}[]}}).formsFixture.calls.some(call=>["POST","PUT","DELETE"].includes(call.method)))).toBe(false);
 });
}

// Pending is covered by BA1/BA2 above; these add the other authoritative states.
for(const language of ["es","en"] as const) for(const width of [390,320]) for(const state of ["uncertain","deprecated","needsattention"] as const) for(const surface of ["list","editor"] as const) {
 test("BA WhatsApp "+state+" "+surface+" "+language+" "+width,async({page})=>{
  const es=language==="es";
  await page.setViewportSize({width,height:900});
  const screen=surface==="list"?"/formularios?publicationFilter=Deactivated":"/formularios/"+fixtureFormId;
  await page.goto("/src/test/visual/index.html?screen="+encodeURIComponent(screen)+"&scenario=forms-lifecycle-deactivated-"+state+"&lang="+language);
  // The editor keeps its notice; the list says how the withdrawal goes in one column and its date in another (UD2).
  const message=surface==="list"
   ?page.getByRole("table").getByText(state==="uncertain"?(es?"Sin confirmar":"Unconfirmed"):state==="needsattention"?(es?"Requiere atención":"Needs attention"):(es?"Deprecado":"Deprecated"),{exact:true})
   :page.getByText(state==="uncertain"?(es?/Sin confirmar en WhatsApp/:/Unconfirmed on WhatsApp/):state==="needsattention"?(es?/No se pudo deprecar en WhatsApp. Requiere atención./:/Could not deprecate on WhatsApp. Needs attention./):(es?/Deprecados el 21\/10\/2026, 15:00/:/Deprecated on 10\/21\/2026, 3:00 PM/));
  await expect(message).toBeVisible();await message.scrollIntoViewIfNeeded();
  if(surface==="editor") await expect(page.getByRole("button",{name:es?"Reactivar":"Reactivate",exact:true})).toBeEnabled();
  else {
   await expect(page.getByRole("table").getByRole("columnheader",{name:es?"Deprecación":"Deprecation",exact:true})).toBeVisible();
   if(state==="deprecated") await expect(page.getByRole("table").getByText(es?"21/10/2026, 15:00":"10/21/2026, 3:00 PM",{exact:true})).toBeVisible();
  }
  await page.evaluate(()=>document.fonts.ready);
  await assertContained(page,width);
  await page.screenshot({path:"test-results/form-lifecycle-status-"+state+"-"+surface+"-"+language+"-"+width+".png",fullPage:true});
 });
}

for(const language of ["es","en"] as const)for(const width of [390,320]){
 test("BA2 unavailable action reasons stay reachable with the keyboard "+language+" "+width,async({page})=>{
  const es=language==="es";await page.setViewportSize({width,height:900});await page.goto("/src/test/visual/index.html?screen=/formularios/"+fixtureFormId+"&scenario=forms-lifecycle-publishing&lang="+language);await page.getByRole("heading",{name:es?"Registrar visita":"Register visit",level:1,exact:true}).waitFor({state:"visible"});
  const {trigger,menu}=await openMenu(page,es);const action=menu.getByRole("menuitem",{name:es?/Dar de baja/:/Deactivate/});/* «Carpetas…» goes first in ⋮ (AC1-A, CP2-A): «Ícono…» (IW1-B) and «Dar de baja» follow. */await menu.press("Home");for(const index of [0,1]){await expect(menu.getByRole("menuitem").nth(index)).toBeFocused();await page.keyboard.press("ArrowDown");}await expect(action).toBeFocused();await expect(action).toHaveAttribute("aria-disabled","true");await expect(action).toContainText(es?"Hay una publicación en curso.":"A publication is in progress.");await action.press("Enter");await expect(menu).toBeVisible();await expect(page.getByRole("dialog")).toHaveCount(0);await page.evaluate(()=>document.fonts.ready);await assertContained(page,width);await page.screenshot({path:"test-results/form-lifecycle-unavailable-menu-"+language+"-"+width+".png",fullPage:true});await menu.press("Escape");await expect(trigger).toBeFocused();
 });
}
