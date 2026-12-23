import { useTranslation } from "react-i18next";
import type { ChoiceFilter } from "@/shared/ui/FilterBar";
import { folderParamOf, folderPath, parseFolderParam, treeOrder, withoutFolderParam } from "../folderTree";
import type { ListingFolders } from "./useFormFolders";

/// The «Carpeta» filter of the bar of Diseñar formularios and Catálogos (CM3): «Todas las carpetas», «Sin carpeta» and the folders
/// with their subfolders indented under them. What is chosen goes in the address (`useListingFolders`); a folder shows what is in it
/// and in its subfolders. While the folders cannot be read the listing goes on with «Todas» and the list says so with Reintentar (CP4).
export function useFolderFilter({ tree, selection, select, label }: ListingFolders): ChoiceFilter {
  const { t } = useTranslation("formFolders");
  const folders = tree.data?.folders;
  const value = folderParamOf(selection);
  return {
    key: "carpeta", label: t("filter"), any: t("allFolders"), pinned: true,
    options: folders === undefined ? [] : [{ id: withoutFolderParam, label: t("withoutFolder") },
      // O57: a subfolder is indented on the screen, and the reader hears the folder it goes in («Norte, en Repartos»).
      ...treeOrder(folders).map(({ folder, depth }) => ({ id: folder.id, label: folder.name, depth: depth - 1,
        ownerLabel: depth > 1 && folder.parentId ? t("filterInside", { path: folderPath(folders, folder.parentId).join(" / ") }) : undefined }))],
    value: value === undefined ? [] : [value],
    // The folder of the address keeps its name while the folders arrive.
    selectedOptions: selection.kind === "folder" && label ? [{ id: selection.id, label }] : undefined,
    loading: folders === undefined && tree.isFetching,
    failed: folders === undefined && tree.isError && !tree.isFetching,
    onRetry: () => void tree.refetch(),
    onChange: ([id]) => select(parseFolderParam(id ?? null)),
  };
}
