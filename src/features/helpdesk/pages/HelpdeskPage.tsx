import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/button";
import { Page } from "@/shared/ui/Page";

/// «Soporte» (`/soporte`, SO1): la banda con «Nuevo pedido» y, debajo, «Mis pedidos».
export function HelpdeskPage() {
  const { t } = useTranslation("helpdesk");
  return <Page title={t("title")} actions={<Button type="button">{t("newRequest")}</Button>}>{null}</Page>;
}
