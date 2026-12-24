import { useEffect, useId, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { requestLoginCode, requestWhatsAppLoginCode, verifyLoginCode } from "../api/loginCode";
import { isClosedAccountError, isSpentCodeError } from "../errors";
import { codeDestinationOf, resendAfterSecondsOf, type LoginState, type LoginCodeState } from "../lib/loginCodeState";
import { authorizeReturnUrl, loginPathFor } from "../lib/returnUrl";
import { isDelegatedLogin } from "@/auth/accessRequests";
import { ApiError } from "@/shared/api/ApiError";
import { notifyOperationalError } from "@/shared/ui/notifications";
import {
  attemptsLeftOf,
  codeRequestErrorMessage,
  isWrongCodeError,
  verifyCodeErrorMessage,
} from "@/shared/api/codeErrors";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useWaitText } from "@/shared/hooks/useWaitText";
import { Button } from "@/shared/ui/button";
import { InfoTip } from "@/shared/ui/InfoTip";
import { OtpInput } from "@/shared/ui/OtpInput";

const CODE_LENGTH = 6;

/// Con WhatsApp, volver a `/login` (por otro número o por un código nuevo) abre con WhatsApp elegido.
const whatsappLoginState: LoginState = { channel: "whatsapp" };

/// `/login/codigo` (sección 5.2). Verifica el código de 6 dígitos y, si es válido, vuelve al `returnUrl`
/// original con una navegación real: ahí el servidor ya encuentra la cookie y emite el code de OIDC.
///
/// Es la misma pantalla para el correo y para WhatsApp: cambian el título, a dónde se mandó el código, la (i) junto a
/// «Código» y con qué se verifica y se reenvía. El destino llega en el estado de la ruta (`LoginCodeState`).
export function LoginCodePage() {
  const { t } = useTranslation("auth");
  const waitText = useWaitText();
  const noticeId = useId();
  const location = useLocation();
  const registration = location.pathname.startsWith("/registro");
  const registrationState = location.state as LoginCodeState | null;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnUrl = authorizeReturnUrl(searchParams.get("returnUrl"));
  const loginPath = loginPathFor(returnUrl, registration);
  const destination = codeDestinationOf(location.state);
  const hasDestination = destination !== undefined;

  const [code, setCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [attemptsLeft, setAttemptsLeft] = useState<number | undefined>();
  // Este código ya no sirve (sin intentos, o la cuenta bloqueada un rato): se puede pedir otro.
  const [isCodeSpent, setIsCodeSpent] = useState(false);
  // La cuenta no puede entrar (no tiene acceso, o está deshabilitada): ni otro intento ni otro código lo cambian.
  const [isAccountClosed, setIsAccountClosed] = useState(false);
  // El código que se verificó estaba mal escrito: las casillas quedan marcadas hasta que se escriba otro.
  const [isCodeWrong, setIsCodeWrong] = useState(false);
  const [switchToRegistration, setSwitchToRegistration] = useState<boolean | undefined>();

  const {
    seconds: resendSeconds,
    isRunning: isResendRunning,
    restart: restartResend,
  } = useCountdown(resendAfterSecondsOf(location.state));

  // Solo depende de si hay destino y del `returnUrl`: si no hay a quién mandarle el código, o el `returnUrl` no
  // sirve, vuelve a /login apenas se monta la pantalla, sin importar si después cambian `navigate` o
  // `loginPath` (no deberían, en la misma visita).
  useEffect(() => {
    if (!hasDestination || !returnUrl || (registration && !registrationState?.displayName)) {
      navigate(loginPath, { replace: true });
    }
  }, [hasDestination, returnUrl, navigate, loginPath, registration, registrationState?.displayName]);

  if (!destination || !returnUrl) {
    return null;
  }

  // TypeScript no lleva los chequeos de arriba adentro de las funciones anidadas (`handleVerify`,
  // `handleResend`): estas constantes sí quedan tipadas, porque nunca se reasignan.
  const currentDestination = destination;
  const currentReturnUrl = returnUrl;
  const loginState = registration ? { channel: destination.channel, displayName: registrationState?.displayName }
    : destination.channel === "whatsapp" ? whatsappLoginState : undefined;

  async function handleVerify() {
    setIsVerifying(true);
    setError(undefined);

    try {
      const response = await verifyLoginCode({
        ...(currentDestination.channel === "whatsapp"
          ? { phone: currentDestination.phone, code, returnUrl: currentReturnUrl }
          : { email: currentDestination.email, code, returnUrl: currentReturnUrl }),
        register: registration,
        ...(registration ? { displayName: registrationState?.displayName } : {}),
      });

      // Navegación real, no del router: el servidor ya tiene la cookie y emite el code de OIDC.
      globalThis.location.assign(response.returnUrl);
    } catch (caught) {
      if (notifyOperationalError(caught, "access:code:verify", t, true)) {
        setIsVerifying(false);

        return;
      }
      if (!(caught instanceof ApiError)) {
        throw caught;
      }

      setError(verifyCodeErrorMessage(caught, t));
      setAttemptsLeft(attemptsLeftOf(caught));
      setIsCodeSpent(isSpentCodeError(caught));
      setIsAccountClosed(isClosedAccountError(caught));
      setSwitchToRegistration(caught.code === "Auth.Account.NotRegistered" && !isDelegatedLogin(currentReturnUrl) ? true
        : caught.code === "Auth.Account.AlreadyRegistered" ? false : undefined);
      setIsCodeWrong(isWrongCodeError(caught));
      setIsVerifying(false);
    }
  }

  async function handleResend() {
    setIsResending(true);
    setError(undefined);

    try {
      // Con WhatsApp se reenvía al número que ya interpretó el servidor, en formato internacional: con el "+" no
      // hace falta el país.
      const response =
        currentDestination.channel === "whatsapp"
          ? await requestWhatsAppLoginCode({ number: currentDestination.phone })
          : await requestLoginCode(currentDestination.email);
      setCode("");
      setIsCodeWrong(false);
      setAttemptsLeft(undefined);
      setIsCodeSpent(false);
      restartResend(response.resendAfterSeconds);
    } catch (caught) {
      if (notifyOperationalError(caught, "access:code:resend", t, true)) return;
      if (!(caught instanceof ApiError)) {
        throw caught;
      }

      setError(codeRequestErrorMessage(caught, t));
    } finally {
      setIsResending(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          to={loginPath}
          state={loginState}
          className="access-back"
        >
          {destination.channel === "whatsapp" ? t("common:code.otherPhone") : t("common:code.otherEmail")}
        </Link>
        <h1 className="text-xl font-semibold text-[var(--color-content)]">
          {destination.channel === "whatsapp" ? t("code.whatsapp.title") : t("code.title")}
        </h1>
        <p className="text-sm text-[var(--color-content-muted)]">
          {destination.channel === "whatsapp" ? (
            // El número va resaltado y entero: partido al final de un renglón, "•••• 6789" no se lee como parte
            // del mismo número.
            <Trans
              t={t}
              i18nKey="common:code.sentToPhone"
              values={{ phone: destination.maskedPhone }}
              components={{
                phone: <strong className="font-semibold whitespace-nowrap text-[var(--color-content)]" />,
              }}
            />
          ) : (
            t("common:code.sentToEmail", { email: destination.email })
          )}
        </p>
      </div>

      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleVerify();
        }}
      >
        <div className="flex flex-col gap-1.5">
          {/* El mensaje de WhatsApp lo escribe Meta y no dice para qué es el código: que llega al WhatsApp del celular,
              y no a WhatsApp Web, va en la (i) junto a «Código», y es la descripción del grupo de casillas. La palabra
              ya es el nombre del grupo: a la vista, sólo para llevar la (i). */}
          {destination.channel === "whatsapp" ? (
            <span className="flex items-center justify-center gap-1 text-sm font-medium text-[var(--color-content)]">
              <span aria-hidden="true">{t("common:code.label")}</span>
              <span className="-my-1 inline-flex">
                <InfoTip
                  id={noticeId}
                  label={t("common:actions.moreInfo", { label: t("common:code.label") })}
                  text={t("common:code.whatsappNotice")}
                />
              </span>
            </span>
          ) : null}
          <OtpInput
            length={CODE_LENGTH}
            value={code}
            onChange={(value) => {
              setCode(value);
              setIsCodeWrong(false);
            }}
            label={t("common:code.label")}
            disabled={isVerifying}
            invalid={isCodeWrong}
            aria-describedby={destination.channel === "whatsapp" ? noticeId : undefined}
          />
        </div>

        {error ? (
          <div role="alert" className="flex flex-col gap-1 text-center text-sm text-[var(--color-danger)]">
            <p>{error}</p>
            {attemptsLeft !== undefined ? <p>{t("common:code.attemptsLeft", { count: attemptsLeft })}</p> : null}
          </div>
        ) : null}

        {isCodeSpent ? (
          <Link
            to={loginPath}
            state={loginState}
            className="self-center text-sm font-medium text-[var(--color-brand-600)] hover:underline"
          >
            {t("code.requestNew")}
          </Link>
        ) : null}

        {isAccountClosed ? (
          <Link
            to={loginPathFor(returnUrl, switchToRegistration ?? registration)}
            state={loginState}
            className="self-center text-sm font-medium text-[var(--color-brand-600)] hover:underline"
          >
            {t(switchToRegistration === true ? "access.register" : switchToRegistration === false ? "access.signIn" : "code.backToLogin")}
          </Link>
        ) : null}

        {/* Con la respuesta buena el navegador se va: sigue diciendo que trabaja hasta que cambia la página. */}
        <Button
          type="submit"
          className="w-full"
          pending={isVerifying}
          disabled={code.length !== CODE_LENGTH || code.includes(" ") || isCodeSpent || isAccountClosed}
        >
          {isVerifying ? t("common:code.verifying") : t(registration ? "registration.verify" : "common:code.verify")}
        </Button>
      </form>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        pending={isResending}
        disabled={isResendRunning || isAccountClosed}
        onClick={() => void handleResend()}
      >
        {isResending
          ? t("common:code.resending")
          : isResendRunning ? t("common:code.resendIn", { wait: waitText(resendSeconds) }) : t("common:code.resend")}
      </Button>
    </div>
  );
}
