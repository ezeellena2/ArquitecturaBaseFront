import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePermissions } from "@/auth/usePermissions";
import { fetchRoleOptions, roleCatalogStaleTime, roleOptionsQueryKey } from "@/shared/api/roles";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { FormField } from "@/shared/ui/FormField";
import { Picker } from "@/shared/ui/Picker";
import { Skeleton } from "@/shared/ui/skeleton";

/// Los roles de una cuenta, en el alta y en la edición. El resumen liviano sale de `GET /api/roles/options` (EC-2), que pide
/// `roles.read`: sin ese permiso no hay qué ofrecer, y el campo queda apagado con ese motivo (`DisabledReason`), sin un texto
/// en su lugar. Muestra los roles que ya tiene: un control apagado conserva su valor legible.
export function RolesField({ value, onChange, error }: { value: readonly string[]; onChange: (roles: string[]) => void; error?: string }) {
  const { t } = useTranslation("users");
  const { has } = usePermissions();
  const canReadRoles = has("roles.read");

  const rolesQuery = useQuery({ queryKey: roleOptionsQueryKey, queryFn: fetchRoleOptions, staleTime: roleCatalogStaleTime, enabled: canReadRoles });
  const availableRoles = rolesQuery.data ?? [];

  if (!canReadRoles) {
    return (
      <FormField label={t("form.roles")} error={error}>
        <DisabledReason reason={t("form.rolesNeedPermission")} className="grid w-full">
          <Picker
            label={t("form.roles")}
            multiple
            options={value.map((role) => ({ id: role, label: role }))}
            value={value}
            onChange={onChange}
            placeholder={t("form.rolesPlaceholder")}
            disabled
          />
        </DisabledReason>
      </FormField>
    );
  }

  if (rolesQuery.isPending) {
    return <Skeleton aria-hidden="true" className="h-9" />;
  }

  if (availableRoles.length === 0) {
    return <p className="text-sm text-[var(--color-content-muted)]">{t("form.rolesEmpty")}</p>;
  }

  return (
    <FormField label={t("form.roles")} error={error}>
      <Picker
        label={t("form.roles")}
        multiple
        options={availableRoles.map((role) => ({ id: role.name, label: role.name, description: role.description }))}
        value={value}
        onChange={onChange}
        placeholder={t("form.rolesPlaceholder")}
      />
    </FormField>
  );
}
