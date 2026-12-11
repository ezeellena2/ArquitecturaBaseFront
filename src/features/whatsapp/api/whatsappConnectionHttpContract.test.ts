import { http } from "msw";
import { expect, it } from "vitest";
import { httpCohort } from "@/test/httpCohort";
import { server } from "@/test/mocks/server";
import { fetchWhatsAppConnection } from "./whatsappConnection";

const cohort = httpCohort("whatsappConnection");
const path = "/api/whatsapp/settings/connection";
const cases = [
  ["connected.json", 200],
  ["not-configured.json", 200],
  ["token-expired.json", 200],
  ["template-missing.json", 200],
  ["account-mismatch.json", 200],
  ["phone-and-webhook.json", 200],
  ["phone-and-webhook-default.json", 200],
  ["invalid-inclusion.json", 400],
  ["unauthorized.json", 401],
  ["forbidden.json", 403],
  ["not-found.json", 404],
  ["too-many-requests.json", 429],
  ["meta-unavailable.json", 503],
] as const;

it("qualifies the unchanged bodies exported by the WhatsApp connection endpoint", async () => {
  expect(cohort.verify().captures.map(capture => capture.name).sort()).toEqual(cases.map(([file]) => file).sort());
  const signal = new AbortController().signal;
  for (const [file, status] of cases) {
    const isProblem = status !== 200;
    server.use(http.get(path, ({ request }) => {
      expect(new URL(request.url).searchParams.get("includeIssues")).toBe("true");
      return cohort.response(file, status, { "content-type": isProblem ? "application/problem+json" : "application/json" });
    }));
    const received = fetchWhatsAppConnection(signal);
    if (isProblem) await expect(received, file).rejects.toMatchObject({ status, problem: cohort.json(file) });
    else if (file === "phone-and-webhook-default.json") {
      expect(cohort.json(file)).not.toHaveProperty("issues");
      expect(await received).toMatchObject({
        issueCode: "WhatsApp.Connection.PhoneUnavailable",
        issues: {
          businessAccount: null, accessToken: null, metaApp: null,
          number: "WhatsApp.Connection.PhoneUnavailable", webhook: null,
        },
      });
    }
    else expect(await received, file).toStrictEqual(cohort.json(file));
  }
});
