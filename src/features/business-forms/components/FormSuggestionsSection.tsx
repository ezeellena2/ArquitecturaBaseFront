import { FormConditionsEditor } from "./FormConditionsEditor";
import { useCallback,useEffect,useId,useLayoutEffect,useRef,useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback,operationalErrorMessage,readErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { CheckboxField } from "@/shared/ui/CheckboxField";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { FormField } from "@/shared/ui/FormField";
import { IconButton } from "@/shared/ui/IconButton";
import { InfoTip } from "@/shared/ui/InfoTip";
import { Picker } from "@/shared/ui/Picker";
import { Spinner } from "@/shared/ui/Spinner";
import { StepList } from "@/shared/ui/StepList";
import { Surface } from "@/shared/ui/Surface";
import { Textarea } from "@/shared/ui/textarea";
import { ChatIcon,CopyIcon,FormIcon,PencilIcon,SlidersIcon,TrashIcon } from "@/shared/ui/icons";
import { dismissNotification,notify } from "@/shared/ui/notifications";
import { fetchFormSuggestions,fetchSuggestionHistory,fetchSuggestionOptions,fetchSuggestionRevision,saveFormSuggestions,type FormSuggestionSet } from "../api/suggestions";
import { mergeConditionChoices, type ConditionChoice, type ConditionChoicesByField } from "../api/conditionChoices";
import { administrativeName, localizedValue } from "../editorModel";
import { formScopeKey,usePrivateQueryCleanup,type FormReadScope } from "../hooks/useFormQueries";
import { conditionColumns } from "../rules";
import { mappableSource,mappingTargets,newSuggestion,prepareSuggestions,suggestionFieldErrors,type FormSuggestion,type SuggestionMapping } from "../suggestions";
import { ConditionLines } from "./ConditionLines";
import { DataTag } from "./DataTag";
import { RevisionHistoryButton,RevisionHistoryPanel } from "./RevisionHistory";
export interface FormSuggestionsSectionProps { readonly definitionId:string;readonly definitionRevision:number;readonly publishedVersionId?:string|null;readonly scope:FormReadScope;readonly timeZoneId?:string;readonly onDirtyChange:(dirty:boolean)=>void }
// What an unavailable target says by its state: its badge and, with «Hint», why Save stays off until it is removed (BA6). One
// that moved to «Sólo en la app» is not offered by WhatsApp either (SA4-A).
const unavailableKeys={Deactivated:"suggestions.deactivated",Deleted:"suggestions.deleted",AppOnly:"suggestions.appOnly",ConversationOnly:"suggestions.conversationOnly"} as const;

export function FormSuggestionsSection(props:FormSuggestionsSectionProps) {
  const {t}=useTranslation("forms");
  // The menu language is not part of the owner: changing it keeps the suggestions being edited.
  const owner=JSON.stringify([props.scope.actorId,[...new Set(props.scope.permissions)].sort().join(","),props.definitionId]);
  const [denied,setDenied]=useState<string|null>(null);
  const onDenied=useCallback(()=>setDenied(owner),[owner]);
  if(!props.scope.actorId||!props.scope.permissions.includes("formsuggestions.manage"))return null;
  if(denied===owner)return <Surface title={t("suggestions.title")} padded><p>{t("suggestions.noPermission")}</p></Surface>;
  return <SuggestionsEditor key={owner} {...props} onDenied={onDenied}/>;
}
function SuggestionsEditor({definitionId,publishedVersionId,scope,timeZoneId,onDirtyChange,onDenied}:FormSuggestionsSectionProps&{onDenied:()=>void}) {
  const culture=scope.culture;
  const {t}=useTranslation("forms");
  const root=[...formScopeKey(scope),"suggestions",definitionId];
  usePrivateQueryCleanup(root);
  const editorKey = [...root, "editor", publishedVersionId ?? null];
  const query=useQuery({queryKey:editorKey,queryFn:async({signal})=>{
    const [current,options]=await Promise.all([fetchFormSuggestions(definitionId,signal),fetchSuggestionOptions(definitionId,signal).catch(failure=>{if(failure instanceof ApiError&&failure.code==="Forms.Suggestion.SourceNotPublished")return null;throw failure;})]);
    return {current,options};
  },placeholderData:previous=>previous,gcTime:0});
  const [page,setPage]=useState(1);
  const [baseline,setBaseline]=useState<FormSuggestionSet|null>(null);
  const [suggestions,setSuggestions]=useState<readonly FormSuggestion[]|null>(null);
  const [pickedChoices, setPickedChoices] = useState<Record<string, ConditionChoicesByField>>({});
  const [expanded,setExpanded]=useState<string|null>(null);
  // What is running, so each control shows its own sign: rereading or opening a revision never makes Save say it saves.
  const [running,setRunning]=useState<{kind:"save"|"reread"|"revision";revision?:number}|null>(null);
  const busy=running!==null;
  const [apiErrors,setApiErrors]=useState<Record<string,string[]>>({});
  const [conflict,setConflict]=useState(false);
  const [current,setCurrent]=useState<FormSuggestionSet|null>(null);
  const [revisionView,setRevisionView]=useState<FormSuggestionSet|null>(null);
  const cooldown=useCountdown(0);
  const host=useRef<HTMLDivElement>(null);
  const pendingFocus=useRef<string|null>(null);
  const active=useRef(true);
  const operation=useRef<AbortController|null>(null);
  const notices=useRef(new Set<string>());
  const notificationRoot="forms:suggestions:"+JSON.stringify(root);
  const hintId=useId();
  // Local problems show after the first try to save, and then live while they are corrected; a successful save clears it.
  const [attempted,setAttempted]=useState(false);
  // As in rules, the history opens from «Historial» in a side panel (board HI1-A), and closing it goes back to that button.
  const [historyOpen,setHistoryOpen]=useState(false);
  const history=useQuery({queryKey:[...root,"history",baseline?.revision,page],
    queryFn:({signal})=>fetchSuggestionHistory(definitionId,page,signal),enabled:historyOpen,gcTime:0});
  const historyTrigger=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>()=>{for(const kind of notices.current)dismissNotification(notificationRoot+":"+kind);},[notificationRoot]);
  useEffect(()=>{active.current=true;return()=>{active.current=false;operation.current?.abort();onDirtyChange(false);};},[onDirtyChange]);
  useEffect(()=>{if([query.error,history.error].some(failure=>failure instanceof ApiError&&failure.status===403))onDenied();},[query.error,history.error,onDenied]);
  useLayoutEffect(()=>{if(pendingFocus.current){host.current?.querySelector<HTMLElement>(pendingFocus.current)?.focus();pendingFocus.current=null;}},[suggestions,expanded]);
  if(query.data&&baseline===null){setBaseline(query.data.current);setSuggestions(query.data.current.suggestions);}
  const dirty=!!baseline&&suggestions!==null&&JSON.stringify(baseline.suggestions)!==JSON.stringify(suggestions);
  useEffect(()=>onDirtyChange(dirty),[dirty,onDirtyChange]);
  const options=query.data?.options;
  const columns = options ? conditionColumns(options.source.questions,
    mergeConditionChoices(pickedChoices[culture] ?? {}, options.conditionChoices), culture, options.source.originalCulture) : [];
  const catalogChoices = options?.pagedConditionChoices ? {
    definitionId, kind: "suggestions" as const, scope: editorKey, onDenied,
    fields: new Set(options.source.questions.filter(field => !!field.source?.catalog).map(field => field.fieldId)),
    remember: (fieldId: string, selected: readonly ConditionChoice[]) => {
      setPickedChoices(previous => ({ ...previous,
        [culture]: mergeConditionChoices(previous[culture] ?? {}, { [fieldId]: selected }),
      }));
    },
  } : undefined;
  const ready=options?prepareSuggestions(suggestions??[],options.source,options.destinations,columns):null;
  const blocked=busy||cooldown.isRunning;
  const change=(next:readonly FormSuggestion[])=>{if(!blocked){setSuggestions(next);setApiErrors({});}};
  const changeOne=(index:number,next:FormSuggestion)=>change((suggestions??[]).map((row,position)=>position===index?next:row));
  const run=async(kind:"save"|"reread"|"revision",action:(signal:AbortSignal)=>Promise<void>,revision?:number)=>{
    if(blocked)return;
    const controller=new AbortController();operation.current=controller;
    setRunning({kind,revision});setApiErrors({});notices.current.delete(kind);dismissNotification(notificationRoot+":"+kind);
    try{await action(controller.signal);}catch(failure){
      if(!active.current||errorFeedback(failure).kind==="cancelled")return;
      const binding=kind==="save"&&failure instanceof ApiError?suggestionFieldErrors(failure.errors??{},suggestions??[]):null;
      const normalized=binding&&failure instanceof ApiError&&failure.errors?new ApiError(failure.status,{...failure.problem,errors:binding.errors},failure.isNetworkError):failure;
      if(binding){setApiErrors(binding.errors);if(binding.firstSuggestionId&&binding.firstPath){setExpanded(binding.firstSuggestionId);requestAnimationFrame(()=>{if(!active.current||controller.signal.aborted)return;const target=host.current?.querySelector<HTMLElement>('[data-suggestion-id="'+binding.firstSuggestionId+'"] [data-suggestion-field="'+binding.firstPath+'"]');(target?.querySelector<HTMLElement>("button[aria-haspopup]")??target)?.focus();});}}
      if(failure instanceof ApiError&&failure.status===403){onDenied();return;}
      if(kind==="save"&&failure instanceof ApiError&&failure.code==="Forms.Suggestion.RevisionConflict"){setConflict(true);setCurrent(null);return;}
      if(failure instanceof ApiError&&failure.status===429)cooldown.restart(failure.retryAfterSeconds??60);
      if(!["cancelled","session","forbidden","fields"].includes(errorFeedback(normalized,{fields:binding?.fields}).kind)){notices.current.add(kind);notify({id:notificationRoot+":"+kind,kind:"error",message:kind==="save"?operationalErrorMessage(normalized,t,"save"):readErrorMessage(normalized,t)});}
    }finally{if(active.current)setRunning(null);}
  };
  const fieldError=(path:string)=>{const issue=attempted?ready?.issues.find(issue=>issue.path===path):undefined;return apiErrors[path]?.[0]??(issue?t("suggestions.errors."+issue.key):undefined);};
  if([query.error,history.error].some(failure=>failure instanceof ApiError&&failure.status===403))return <Surface title={t("suggestions.title")} padded><p>{t("suggestions.noPermission")}</p></Surface>;
  if(query.data?.options===null)return <Surface title={t("suggestions.title")} padded><p>{t("suggestions.publishFirst")}</p></Surface>;
  if(query.isPending||!baseline||suggestions===null||!options||!ready)return <Surface title={t("suggestions.title")} padded>{query.isPending?<Spinner/>:<EmptyState embedded title={t("common:states.loadFailed")} action={<Button variant="outline" onClick={()=>void query.refetch()}>{t("common:actions.retry")}</Button>}/>}</Surface>;
  const label=(fieldId:string)=>columns.find(column=>column.fieldId===fieldId)?.label??t("suggestions.missingQuestion");
  const unavailable=(row:FormSuggestion)=>options.unavailableDestinations.find(form=>form.definitionId===row.destinationDefinitionId);
  // A suggestion without a destination yet (just added) has a neutral title, its number: «no disponible» is only for a saved destination.
  const name=(row:FormSuggestion,number?:number)=>{const destination=options.destinations.find(form=>form.definitionId===row.destinationDefinitionId);return !row.destinationDefinitionId&&number!==undefined?t("suggestions.row",{number}):!destination?unavailable(row)?administrativeName(unavailable(row)!.name,culture):t("suggestions.destinationUnavailable"):row.destinationVersionId&&destination.versionId!==row.destinationVersionId?t("suggestions.historicalDestination"):localizedValue(destination.name,culture,destination.originalCulture);};
  // A suggestion reads in steps like a rule (board LR1-A): the form it offers and how, when the AI offers it, if, and the data
  // that pass, as tags. A historical revision counts its conditions and data.
  const summary=(row:FormSuggestion,historical=false,number?:number)=><StepList steps={[
    {key:"form",icon:<FormIcon/>,content:<p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-semibold">{name(row,number)}</span>{unavailable(row)?<Badge variant="outline">{t(unavailableKeys[unavailable(row)!.state])}</Badge>:<Badge variant="outline">{t("suggestions.modes."+row.mode)}</Badge>}{!row.isActive&&!unavailable(row)?<Badge variant="outline">{t("suggestions.inactive")}</Badge>:null}</p>},
    ...row.mode==="Assistant"&&row.when?[{key:"when",icon:<ChatIcon/>,content:<p className="break-words">{row.when}</p>}]:[],
    ...row.conditions.length?[{key:"if",icon:<SlidersIcon/>,content:historical?<p className="text-[var(--color-content-muted)]">{t("suggestions.historyConditions",{count:row.conditions.length})}</p>:<ConditionLines conditions={row.conditions} columns={columns}/>}]:[],
    ...row.mappings.length?[{key:"data",icon:<CopyIcon/>,content:historical?<p className="text-[var(--color-content-muted)]">{t("suggestions.historyMappings",{count:row.mappings.length})}</p>:<p className="flex flex-wrap items-center gap-x-1.5 gap-y-1"><span className="text-[var(--color-content-muted)]">{t("suggestions.mappings")}</span>{row.mappings.map((mapping,index)=>mapping.source.kind==="RecordNumber"?<DataTag key={index}>{t("suggestions.recordNumber")}</DataTag>:<DataTag key={index} missing={!columns.some(column=>column.fieldId===mapping.source.fieldId)}>{label(mapping.source.fieldId??"")}</DataTag>)}</p>}]:[],
  ]}/>;
  // BA6: a suggestion to a deactivated, deleted or app-only form keeps Save off until it is removed, with its row's text as the reason.
  const unavailableRow=suggestions.map(unavailable).find(Boolean);
  const saveDisabledReason=busy?null:cooldown.isRunning?t("responses.wait",{count:cooldown.seconds}):conflict?t("rules.saveConflict"):unavailableRow?t(unavailableKeys[unavailableRow.state]+"Hint"):null;
  const save=()=>{
    const issue=ready.issues[0];
    if(!issue){void run("save",async signal=>{const saved=await saveFormSuggestions(definitionId,{expectedRevision:baseline.revision,suggestions:ready.suggestions},signal);if(!active.current)return;setBaseline(saved);setSuggestions(saved.suggestions);setCurrent(null);setAttempted(false);notify({id:notificationRoot+":save",kind:"success",message:t("suggestions.saved")});});return;}
    // Trying with problems marks them, opens the first suggestion with one and focuses its first marked control. Nothing is sent.
    const rowId=suggestions[Number(/^suggestions\.(\d+)/.exec(issue.path)?.[1])]?.id;
    setAttempted(true);
    if(!rowId)return;
    setExpanded(rowId);
    requestAnimationFrame(()=>{if(active.current)host.current?.querySelector<HTMLElement>('[data-suggestion-id="'+rowId+'"] [aria-invalid="true"]')?.focus();});
  };
  const resolve=(keep:boolean)=>{if(!current||blocked)return;setBaseline(current);if(!keep){setSuggestions(current.suggestions);setExpanded(null);}setCurrent(null);setConflict(false);setApiErrors({});};
  const changes=(revision:{changes:{addedSuggestions:number;updatedSuggestions:number;removedSuggestions:number;orderChanged:boolean}})=>[revision.changes.addedSuggestions?t("suggestions.historyAdded",{count:revision.changes.addedSuggestions}):null,revision.changes.updatedSuggestions?t("suggestions.historyUpdated",{count:revision.changes.updatedSuggestions}):null,revision.changes.removedSuggestions?t("suggestions.historyRemoved",{count:revision.changes.removedSuggestions}):null,revision.changes.orderChanged?t("rules.historyOrderChanged"):null].filter(Boolean).join(" · ")||t("rules.historyUnchanged");
  return <div ref={host} className="flex flex-col gap-4">
    {/* As in rules, a conflict is its own surface above the editor, with rereading and choosing in its header. */}
    {conflict?<div><Surface title={t("suggestions.conflictTitle")} padded actions={<>
      <Button variant="outline" disabled={blocked} pending={running?.kind==="reread"} onClick={()=>void run("reread",async signal=>{const fresh=await fetchFormSuggestions(definitionId,signal);if(active.current)setCurrent(fresh);})}>{t(running?.kind==="reread"?"rereading":"suggestions.reread")}</Button>
      {current?<><Button variant="outline" disabled={blocked} onClick={()=>resolve(false)}>{t("rules.useCurrent")}</Button><Button variant="outline" disabled={blocked} onClick={()=>resolve(true)}>{t("keepMine")}</Button></>:null}
    </>}><p role="alert" className="text-sm">{t("suggestions.conflict")}</p></Surface></div>:null}
    <Surface title={t("suggestions.title")} help={t("suggestions.independent")} actions={<>
      <RevisionHistoryButton count={baseline?.revision} blocked={blocked} waitReason={!busy&&cooldown.isRunning?t("responses.wait",{count:cooldown.seconds}):null} onOpen={trigger=>{historyTrigger.current=trigger;setPage(1);setHistoryOpen(true);}}/>
      <DisabledReason reason={!busy&&suggestions.length>=20?t("suggestions.errors.tooMany"):null}><Button data-add-suggestion variant="outline" disabled={blocked||suggestions.length>=20} onClick={()=>{const row=newSuggestion();change([...suggestions,row]);setExpanded(row.id);}}>{t("suggestions.add")}</Button></DisabledReason>
      <DisabledReason reason={saveDisabledReason}><Button disabled={blocked||conflict||!dirty||!!unavailableRow} pending={running?.kind==="save"} onClick={save}>{t(running?.kind==="save"?"suggestions.saving":"suggestions.save")}</Button></DisabledReason>
    </>}>
      {suggestions.length===0?<p className="p-4 text-sm text-[var(--color-content-muted)]">{t("suggestions.empty")}</p>:null}
      {suggestions.map((row,index)=>{const destination=options.destinations.find(form=>form.definitionId===row.destinationDefinitionId);const deactivated=!!unavailable(row);const path="suggestions."+index;return <section key={row.id} data-suggestion-id={row.id} aria-label={t("suggestions.row",{number:index+1})} className="border-b border-[var(--color-border)] p-4">
        <div className="flex items-start gap-2"><div className="min-w-0 flex-1">{expanded!==row.id||deactivated?summary(row,false,index+1):<p className="font-medium">{name(row,index+1)}</p>}</div>{!deactivated?<IconButton data-edit-suggestion={row.id} label={t("suggestions.edit",{number:index+1})} disabled={blocked} aria-expanded={expanded===row.id} onClick={()=>setExpanded(expanded===row.id?null:row.id)}><PencilIcon className="size-4"/></IconButton>:null}<IconButton data-remove-suggestion={row.id} label={t("suggestions.remove",{number:index+1})} disabled={blocked} onClick={()=>{const neighbor=suggestions[index+1]??suggestions[index-1];pendingFocus.current=neighbor?'[data-'+(unavailable(neighbor)?'remove':'edit')+'-suggestion="'+neighbor.id+'"]':"[data-add-suggestion]";change(suggestions.filter(item=>item.id!==row.id));if(expanded===row.id)setExpanded(null);}}><TrashIcon className="size-4"/></IconButton></div>
        {deactivated?<p className="mt-2 text-sm text-[var(--color-danger)]">{t(unavailableKeys[unavailable(row)!.state]+"Hint")}</p>:null}
        {expanded===row.id&&!deactivated?<div className="mt-3 space-y-4">
          <div className="grid items-start gap-4 sm:grid-cols-2"><div data-suggestion-field={path+".destinationDefinitionId"}><FormField label={t("suggestions.destination")} error={fieldError(path+".destinationDefinitionId")}><Picker label={t("suggestions.destination")} disabled={blocked} value={row.destinationDefinitionId||null} placeholder={t("suggestions.chooseDestination")} onChange={definitionId=>{const target=options.destinations.find(form=>form.definitionId===definitionId);changeOne(index,{...row,destinationDefinitionId:definitionId,destinationVersionId:target?.versionId??null,mappings:[]});}} options={[...row.destinationDefinitionId&&!destination?[{id:row.destinationDefinitionId,label:t("suggestions.destinationUnavailable")}]:[],...options.destinations.map(form=>({id:form.definitionId,label:localizedValue(form.name,culture,form.originalCulture)}))]}/></FormField></div><div data-suggestion-field={path+".mode"}><FormField label={t("suggestions.mode")} help={t("suggestions.modeHelp")} error={fieldError(path+".mode")}><Picker label={t("suggestions.mode")} disabled={blocked} value={row.mode} options={(["Assistant","Always"] as const).map(mode=>({id:mode,label:t("suggestions.modes."+mode)}))} onChange={mode=>{if(mode!==row.mode)changeOne(index,{...row,mode:mode as FormSuggestion["mode"]});}}/></FormField></div></div>
          {row.mode==="Assistant"?<FormField label={t("suggestions.when")} help={t("suggestions.whenHint")} error={fieldError(path+".when")}><Textarea data-suggestion-field={path+".when"} disabled={blocked} maxLength={1000} value={row.when??""} onChange={event=>changeOne(index,{...row,when:event.target.value||null})}/></FormField>:null}
          <CheckboxField label={t("suggestions.active")} checked={row.isActive} disabled={blocked} onCheckedChange={isActive=>changeOne(index,{...row,isActive})}/>
          <FormConditionsEditor heading={t("rules.ifOptional")} help={t("suggestions.always")} missingQuestionLabel={t("suggestions.missingQuestion")} fieldPath={path+".conditions"} conditions={row.conditions} columns={columns} catalogChoices={catalogChoices} blocked={blocked} error={fieldError(path+".conditions")} onChange={conditions=>changeOne(index,{...row,conditions})}/>
          <div className="space-y-2"><div className="flex items-center gap-1"><h3 className="text-sm font-medium">{t("suggestions.mappings")}</h3><span className="-my-1 inline-flex"><InfoTip label={t("common:actions.moreInfo",{label:t("suggestions.mappings")})} text={t("suggestions.mappingHint")}/></span></div>{row.mappings.map((mapping,position)=>{const targets=mappingTargets(mapping.source,options.source.questions,destination?.questions??[]);const sourceValue=mapping.source.kind==="RecordNumber"?"RecordNumber":mapping.source.fieldId??"";const update=(next:SuggestionMapping)=>changeOne(index,{...row,mappings:row.mappings.map((value,p)=>p===position?next:value)});return <div key={position} className="grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><div data-suggestion-field={path+".mappings."+position+".source"} data-mapping-position={position}><FormField label={t("suggestions.sourceData",{number:position+1})} error={fieldError(path+".mappings."+position+".source")}><Picker label={t("suggestions.sourceData",{number:position+1})} disabled={blocked} value={sourceValue} onChange={source=>update({source:source==="RecordNumber"?{kind:"RecordNumber",fieldId:null}:{kind:"Field",fieldId:source},destinationFieldId:""})} options={[...mapping.source.kind==="Field"&&!options.source.questions.some(field=>field.fieldId===mapping.source.fieldId)?[{id:sourceValue,label:t("suggestions.missingQuestion")}]:[],{id:"RecordNumber",label:localizedValue(options.source.name,culture,options.source.originalCulture)+" · "+t("suggestions.recordNumber")},...options.source.questions.filter(mappableSource).map(field=>({id:field.fieldId,label:label(field.fieldId)}))]}/></FormField></div><div data-suggestion-field={path+".mappings."+position+".destinationFieldId"}><FormField label={t("suggestions.destinationQuestion",{number:position+1})} error={fieldError(path+".mappings."+position+".destinationFieldId")}><Picker label={t("suggestions.destinationQuestion",{number:position+1})} disabled={blocked} value={mapping.destinationFieldId||null} placeholder={t("suggestions.chooseQuestion")} onChange={destinationFieldId=>update({...mapping,destinationFieldId})} options={[...mapping.destinationFieldId&&!targets.some(field=>field.fieldId===mapping.destinationFieldId)?[{id:mapping.destinationFieldId,label:t("suggestions.missingQuestion")}]:[],...targets.map(field=>({id:field.fieldId,label:localizedValue(field.label,culture,destination?.originalCulture??options.source.originalCulture)}))]}/></FormField></div><IconButton className="sm:mt-6" label={t("suggestions.removeMapping",{number:position+1})} disabled={blocked} onClick={()=>{pendingFocus.current=row.mappings.length>1?'[data-suggestion-id="'+row.id+'"] [data-mapping-position="'+Math.min(position,row.mappings.length-2)+'"] button[aria-haspopup]':'[data-add-mapping="'+row.id+'"]';changeOne(index,{...row,mappings:row.mappings.filter((_,p)=>p!==position)});}}><TrashIcon className="size-4"/></IconButton></div>;})}{fieldError(path+".mappings")?<p id={hintId+"-mapping-"+row.id} role="alert" className="text-sm text-[var(--color-danger)]">{fieldError(path+".mappings")}</p>:null}<DisabledReason reason={busy?null:!destination?t("suggestions.errors.destinationUnavailable"):row.mappings.length>=40?t("suggestions.errors.tooMany"):null}><Button data-suggestion-field={path+".mappings"} aria-invalid={!!fieldError(path+".mappings")} aria-describedby={fieldError(path+".mappings")?hintId+"-mapping-"+row.id:undefined} data-add-mapping={row.id} variant="outline" disabled={blocked||!destination||row.mappings.length>=40} onClick={()=>changeOne(index,{...row,mappings:[...row.mappings,{source:{kind:"RecordNumber",fieldId:null},destinationFieldId:""}]})}>{t("suggestions.addMapping")}</Button></DisabledReason></div>
          <div className="flex justify-end"><Button variant="outline" disabled={blocked} onClick={()=>{pendingFocus.current='[data-edit-suggestion="'+row.id+'"]';setExpanded(null);}}>{t("done")}</Button></div>
        </div>:null}
      </section>;})}
    </Surface>
    <RevisionHistoryPanel title={t("suggestions.history")} open={historyOpen} onClose={()=>{setHistoryOpen(false);setRevisionView(null);}} history={history} onPageChange={setPage}
      current={baseline.revision} describe={changes} opening={running?.kind==="revision"?running.revision:undefined} blocked={blocked}
      onOpenRevision={revision=>void run("revision",async signal=>{const view=await fetchSuggestionRevision(definitionId,revision,signal);if(active.current)setRevisionView(view);},revision)}
      view={revisionView?{revision:revisionView.revision,content:<ol className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">{revisionView.suggestions.map(row=><li key={row.id} className="py-3">{summary(row,revisionView.sourceVersionId!==options.source.versionId)}</li>)}</ol>}:null}
      onBack={()=>setRevisionView(null)} culture={scope.culture} timeZoneId={timeZoneId} trigger={historyTrigger}/>
  </div>;
}
