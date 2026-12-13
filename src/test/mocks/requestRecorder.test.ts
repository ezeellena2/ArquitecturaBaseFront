import { http, HttpResponse } from "msw";
import { expect, it } from "vitest";
import { recordRequests } from "./requestRecorder";
import { server } from "./server";

// Control: un GET por elemento aparece como varios pedidos a la misma ruta, sea cual sea su id, y nada después de stop().
it("counts the requests of each route with its ids folded until it stops", async () => {
  server.use(http.get("/api/things/:id", () => HttpResponse.json({})));
  const url = (id: string) => new URL(`/api/things/${id}`, window.location.origin);
  const recorder = recordRequests();
  try {
    await fetch(url("01990000-0000-7000-8000-000000000001"));
    await fetch(url("01990000-0000-7000-8000-000000000002"));
  } finally {
    recorder.stop();
  }
  await fetch(url("01990000-0000-7000-8000-000000000003"));

  expect(recorder.byRoute()).toEqual({ "GET /api/things/{id}": 2 });
});
