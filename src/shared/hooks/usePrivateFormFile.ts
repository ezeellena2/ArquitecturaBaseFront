import { useContext, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { readFormFile } from "@/shared/api/formFiles";

import { clearPrivateFormFiles, PrivateFormFilesScopeContext } from "./privateFormFilesScopeContext";

// Only mounted under an authorized record; the response scope owns retained thumbnail bytes.
export function usePrivateFormFile(actor:string,recordId:string,fileId:string,thumbnail:boolean,onForbidden:()=>void,onError:(error:unknown)=>void,enabled=true) {
  const {i18n}=useTranslation();
  const scope=useContext(PrivateFormFilesScopeContext);
  const client=useQueryClient();
  const query=useQuery({queryKey:["form-files",scope ?? actor,actor,i18n.resolvedLanguage,recordId,fileId,thumbnail],
    meta:{errorOwner:"local"},queryFn:({signal})=>readFormFile(recordId,fileId,thumbnail,signal),enabled,gcTime:scope && thumbnail ? Infinity : 0,staleTime:Infinity,refetchOnMount:false,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const denied=query.error instanceof ApiError && (query.error.status===403||query.error.status===401);
  useEffect(()=>{
    if(denied){
      if(scope)clearPrivateFormFiles(client,scope);
      onForbidden();
    }else if(query.error)onError(query.error);
  },[client,scope,denied,query.error,onForbidden,onError]);
  return {...query,data:denied?undefined:query.data};
}
export function savePrivateBlob(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob);const link=document.createElement("a");
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  // Keep the URL alive through the browser's download dispatch, then release it.
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
