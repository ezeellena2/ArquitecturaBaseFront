
import { ApiError } from "@/shared/api/ApiError";

const prefix = "ExternalDatabases.Connection.";

export const isExternalDatabaseConflict = (error: unknown) =>
  error instanceof ApiError && error.code === prefix + "RevisionConflict";

export const isExternalDatabaseCodeInUse = (error: unknown) =>
  error instanceof ApiError && error.code === prefix + "CodeInUse";

export function testFailureReason(code: string | null) {
  switch (code) {
    case prefix + "Unavailable": return "unavailable";
    case prefix + "AuthenticationFailed": return "authentication";
    case prefix + "WritePrivilegeDetected": return "writePrivilege";
    case prefix + "ReadOnlyNotVerified": return "unverified";
    case prefix + "DestinationNotAllowed": return "destination";
    case prefix + "ServerCertificateMismatch": return "certificate";
    default: return "unknown";
  }
}
