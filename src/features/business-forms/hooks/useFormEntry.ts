import { createContext, useCallback, useContext, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { fetchFormEntry, fetchFormEntryCorrection, fetchFormEntryGroups, fetchFormEntryOptions, submitFormEntry, submitFormEntryCorrection, type FormEntry, type FormEntryGroup, type FormEntryQuestion, type FormEntrySubmitted } from "../api/entries";
import { correctionSignature, entrySignature, keptFileIds, toEntrySend, type EntryDraft } from "../entryForm";

/** The response being corrected (CW10-A): its catalog lists are those of whoever answered it. */
export const EntryRecordContext = createContext<string | undefined>(undefined);

/** Who loads: the query keys separate account, language and permissions, so another owner never sees this data. */
export function useFormEntryScope() {
  const { data: user } = useCurrentUser();
  const { i18n } = useTranslation();
  const owner = [user?.id ?? "", i18n.language, [...(user?.permissions ?? [])].sort().join(",")].join(":");
  return { user, owner, canCreate: !!user?.permissions.includes("formrecords.create") };
}

/** The active version to load, read again on each opening: a new version or a deactivation must show at once. */
export function useFormEntry(formId: string) {
  const scope = useFormEntryScope();
  const query = useQuery({
    queryKey: ["form-entry", scope.owner, formId],
    queryFn: ({ signal }) => fetchFormEntry(formId, signal),
    enabled: scope.canCreate && !!formId, gcTime: 0, staleTime: 0, retry: false, meta: { errorOwner: "local" },
  });
  return { scope, query };
}

/**
 * A catalog question's options for the person who loads, twenty at a time (R5), searched in the server; a list that depends on
 * other answers is read for the ones chosen (CW7).
 */
export function useEntryOptions(entry: FormEntry, fieldId: string, search: string, enabled: boolean, answers: Readonly<Record<string, string>> = {},
  group?: FormEntryGroup) {
  const { owner } = useFormEntryScope();
  const recordId = useContext(EntryRecordContext);
  return useInfiniteQuery({
    queryKey: ["form-entry-options", owner, entry.definitionId, entry.versionId, fieldId, search, answers, recordId ?? null, group ? ["group", group.id] : null],
    queryFn: ({ pageParam, signal }) => fetchFormEntryOptions(entry.definitionId, entry.versionId, fieldId, pageParam, search, signal, answers, recordId, group),
    initialPageParam: 1,
    getNextPageParam: last => last.hasNext ? last.page + 1 : undefined,
    enabled, gcTime: 0, retry: false, meta: { errorOwner: "local" },
  });
}

/** LD1-A: the values of the field a question chooses first by, for the person who loads and the answers its list depends on. */
export function useEntryGroups(entry: FormEntry, fieldId: string, enabled: boolean, answers: Readonly<Record<string, string>> = {}) {
  const { owner } = useFormEntryScope();
  const recordId = useContext(EntryRecordContext);
  return useQuery({
    queryKey: ["form-entry-groups", owner, entry.definitionId, entry.versionId, fieldId, answers, recordId ?? null],
    queryFn: ({ signal }) => fetchFormEntryGroups(entry.definitionId, entry.versionId, fieldId, signal, answers, recordId),
    enabled, gcTime: 0, retry: false, meta: { errorOwner: "local" },
  });
}

/**
 * LD1-A: the values of the field a question chooses first by and the one in use: the chosen one or, when only one is left, that
 * one. The pair of lists and the two cells of an item read the same values.
 */
export function useEntryGroupChoice(entry: FormEntry, question: FormEntryQuestion, chosen: FormEntryGroup | undefined, enabled: boolean,
  answers?: Readonly<Record<string, string>>) {
  const groups = useEntryGroups(entry, question.fieldId, enabled && !!question.catalog?.groupBy, answers);
  return { groups, group: chosen ?? (groups.data?.length === 1 ? groups.data[0] : undefined) };
}

/**
 * Sends the loaded response. The request keeps its id while it carries the same answers, so repeating it after a cut
 * returns the first result without another number (a 400 without questions starts another); any change makes another request, and so does the next response
 * once one arrived, even with the same kept answers (AR2-A). Nothing goes to MutationCache.
 */
export function useFormEntrySubmit(formId: string) {
  const { i18n } = useTranslation();
  const last = useRef<{ signature: string; requestId: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const submit = useCallback(async (entry: FormEntry, draft: EntryDraft): Promise<FormEntrySubmitted> => {
    const signature = entrySignature(entry, draft, i18n.language);
    if (last.current?.signature !== signature) last.current = { signature, requestId: crypto.randomUUID() };
    setProgress(0);
    try {
      const result = await submitFormEntry(formId, toEntrySend(entry, draft, last.current.requestId, i18n.language), fraction => setProgress(fraction));
      last.current = null;
      return result;
    } catch (error) {
      // A 400 that names no question is a rejection the server may not repeat (another copy, another version): the next try is a new request.
      if (error instanceof ApiError && error.status === 400 && !error.errors) last.current = null;
      throw error;
    } finally {
      setProgress(null);
    }
  }, [formId, i18n.language]);
  return { submit, progress, sending: progress !== null };
}

/**
 * What correcting a response opens (CW10-A): the active version with the response as it was, read again on each opening.
 * Whoever loaded it corrects it until it is decided; with «Corregir y anular respuestas», anyone and always: the server says.
 */
export function useEntryCorrection(formId: string, recordId: string) {
  const scope = useFormEntryScope();
  const query = useQuery({
    queryKey: ["form-entry-correction", scope.owner, formId, recordId],
    queryFn: ({ signal }) => fetchFormEntryCorrection(formId, recordId, signal),
    enabled: !!formId && !!recordId, gcTime: 0, staleTime: 0, retry: false, meta: { errorOwner: "local" },
  });
  return { scope, query };
}

/** Sends a correction with its reason and the files that stay; the request keeps its id while it carries the same content. */
export function useFormEntryCorrectionSubmit(formId: string, recordId: string) {
  const { i18n } = useTranslation();
  const last = useRef<{ signature: string; requestId: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const submit = useCallback(async (entry: FormEntry, draft: EntryDraft, reason: string): Promise<FormEntrySubmitted> => {
    const signature = correctionSignature(entry, draft, reason, i18n.language);
    if (last.current?.signature !== signature) last.current = { signature, requestId: crypto.randomUUID() };
    setProgress(0);
    try {
      const result = await submitFormEntryCorrection(formId, recordId, toEntrySend(entry, draft, last.current.requestId, i18n.language), reason.trim(),
        keptFileIds(entry, draft), fraction => setProgress(fraction));
      last.current = null;
      return result;
    } catch (error) {
      // A 400 that names no question is a rejection the server may not repeat (another copy, another version): the next try is a new request.
      if (error instanceof ApiError && error.status === 400 && !error.errors) last.current = null;
      throw error;
    } finally {
      setProgress(null);
    }
  }, [formId, recordId, i18n.language]);
  return { submit, progress, sending: progress !== null };
}
