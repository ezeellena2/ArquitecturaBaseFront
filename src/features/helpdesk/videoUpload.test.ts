import { describe, expect, it, vi } from "vitest";
import { httpCohort } from "@/test/httpCohort";
import { readHelpdeskVideoUpload, type HelpdeskVideoUpload } from "./api/helpdesk";
import { createVideoUploadState, uploadHelpdeskVideo, videoChunkBytes, VideoUploadError } from "./videoUpload";

const cohort = httpCohort("helpdesk");

describe("uploadHelpdeskVideo", () => {
  it("splits a video into 4 MiB blocks, preserves the SAS query string and commits with If-None-Match: *", async () => {
    const grant = readHelpdeskVideoUpload(cohort.json("helpdesk-video-upload.json"));
    const freshGrant: HelpdeskVideoUpload = { ...grant, expiresAtUtc: new Date(Date.now() + 3600_000).toISOString() };
    const size = videoChunkBytes * 2 + 512;
    const file = new File([new Uint8Array(size)], "pantalla.mp4", { type: "video/mp4" });
    const calls: { url: string; method: string; headers: Record<string, string>; bodySize: number; bodyText?: string }[] = [];
    const progress: number[] = [];

    const requestGrant = vi.fn(async () => freshGrant);
    const put = vi.fn(async (input: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      const headerEntries = Object.fromEntries(headers.entries());
      const body = init.body;
      calls.push({
        url: input,
        method: init.method ?? "GET",
        headers: headerEntries,
        bodySize: body instanceof Blob ? body.size : ArrayBuffer.isView(body) ? body.byteLength : typeof body === "string" ? body.length : 0,
        bodyText: typeof body === "string" ? body : undefined,
      });
      return new Response(null, { status: 201 });
    });

    const state = createVideoUploadState();
    const key = await uploadHelpdeskVideo(file, state, {
      requestGrant,
      fetchFn: put as unknown as typeof fetch,
      onProgress: value => progress.push(value),
      retryDelayMs: 0,
    });

    expect(key).toBe(freshGrant.key);
    expect(requestGrant).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(4);
    expect(calls[0].url.startsWith(freshGrant.uploadUrl + "&comp=block&blockid=")).toBe(true);
    expect(calls[0].bodySize).toBe(videoChunkBytes);
    expect(calls[1].bodySize).toBe(videoChunkBytes);
    expect(calls[2].bodySize).toBe(512);
    expect(calls[3].url).toBe(freshGrant.uploadUrl + "&comp=blocklist");
    expect(calls[3].headers["x-ms-blob-content-type"]).toBe("video/mp4");
    expect(calls[3].headers["if-none-match"]).toBe("*");
    expect(calls[3].bodyText).toContain("<BlockList><Latest>");
    expect(progress.at(-1)).toBe(1);
    expect(progress.length).toBeGreaterThanOrEqual(3);
  });

  it("retries a failing block transiently and resumes only missing blocks on a subsequent send", async () => {
    const freshGrant: HelpdeskVideoUpload = {
      key: "helpdesk/videos/user/file",
      uploadUrl: "https://storage.example.test/files-content/helpdesk/videos/user/file?sv=2024-11-04&sig=abc",
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    };
    const file = new File([new Uint8Array(videoChunkBytes * 2 + 128)], "falla.webm", { type: "video/webm" });
    const requestGrant = vi.fn(async () => freshGrant);
    let block1Attempts = 0;
    let failBlock2Always = true;

    const put = vi.fn(async (input: string) => {
      if (input.includes("comp=blocklist")) return new Response(null, { status: 201 });
      const blockId = new URL(input).searchParams.get("blockid")!;
      const index = Number(atob(blockId));
      if (index === 0) return new Response(null, { status: 201 });
      if (index === 1) {
        block1Attempts++;
        if (block1Attempts === 1) return new Response(null, { status: 503 });
        return new Response(null, { status: 201 });
      }
      if (failBlock2Always) throw new TypeError("Failed to fetch");
      return new Response(null, { status: 201 });
    });

    const state = createVideoUploadState();
    await expect(uploadHelpdeskVideo(file, state, {
      requestGrant,
      fetchFn: put as unknown as typeof fetch,
      retryDelayMs: 0,
    })).rejects.toBeInstanceOf(VideoUploadError);

    expect(block1Attempts).toBe(2);
    expect([...state.uploadedBlocks]).toEqual([0, 1]);

    // Second send: reuses the grant and uploads only block 2 + blocklist.
    put.mockClear();
    failBlock2Always = false;
    const key = await uploadHelpdeskVideo(file, state, {
      requestGrant,
      fetchFn: put as unknown as typeof fetch,
      retryDelayMs: 0,
    });

    expect(key).toBe(freshGrant.key);
    expect(requestGrant).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledTimes(2);
    expect((put.mock.calls[0][0] as string)).toContain("comp=block&blockid=");
    expect((put.mock.calls[1][0] as string)).toContain("comp=blocklist");
  });

  it.each([409, 412])(
    "takes a %i to the repeated block list as done: the commit landed and its answer was lost, and the key is only this grant's",
    async status => {
      const freshGrant: HelpdeskVideoUpload = {
        key: "helpdesk/videos/user/lost",
        uploadUrl: "https://storage.example.test/files-content/helpdesk/videos/user/lost?sv=2024-11-04&sig=abc",
        expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
      };
      const file = new File([new Uint8Array(videoChunkBytes + 64)], "pantalla.mp4", { type: "video/mp4" });
      const requestGrant = vi.fn(async () => freshGrant);
      let commits = 0;
      // Storage keeps the first commit but its answer never arrives; If-None-Match: * stops every commit after it.
      const put = vi.fn(async (input: string) => {
        if (!input.includes("comp=blocklist")) return new Response(null, { status: 201 });
        commits++;
        if (commits === 1) throw new TypeError("Failed to fetch");
        return new Response(null, { status });
      });

      const state = createVideoUploadState();
      const key = await uploadHelpdeskVideo(file, state, { requestGrant, fetchFn: put as unknown as typeof fetch, retryDelayMs: 0 });

      expect(key).toBe(freshGrant.key);
      expect(commits).toBe(2);
      expect(state.committedKey).toBe(freshGrant.key);

      // The next send does not touch Storage again: the request's creation is what checks the video.
      put.mockClear();
      expect(await uploadHelpdeskVideo(file, state, { requestGrant, fetchFn: put as unknown as typeof fetch, retryDelayMs: 0 }))
        .toBe(freshGrant.key);
      expect(put).not.toHaveBeenCalled();
      expect(requestGrant).toHaveBeenCalledTimes(1);
    },
  );

  it("resumes with the commit when a failed send had it land: the next send takes the 412 as done", async () => {
    const freshGrant: HelpdeskVideoUpload = {
      key: "helpdesk/videos/user/resume",
      uploadUrl: "https://storage.example.test/resume?sig=1",
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    };
    const file = new File([new Uint8Array(512)], "clip.webm", { type: "video/webm" });
    const requestGrant = vi.fn(async () => freshGrant);
    let committed = false;
    const put = vi.fn(async (input: string) => {
      if (!input.includes("comp=blocklist")) return new Response(null, { status: 201 });
      if (committed) return new Response(null, { status: 412 });
      committed = true;
      throw new TypeError("Failed to fetch");
    });
    const cutNetwork = vi.fn(async () => { throw new TypeError("Failed to fetch"); });

    const state = createVideoUploadState();
    // The first send commits but loses every answer: it fails and says it will go on from where it was.
    await expect(uploadHelpdeskVideo(file, state, {
      requestGrant,
      fetchFn: (async (input: string) => committed ? cutNetwork() : put(input)) as unknown as typeof fetch,
      retryDelayMs: 0,
    })).rejects.toBeInstanceOf(VideoUploadError);

    put.mockClear();
    expect(await uploadHelpdeskVideo(file, state, { requestGrant, fetchFn: put as unknown as typeof fetch, retryDelayMs: 0 }))
      .toBe(freshGrant.key);
    expect(put.mock.calls.map(([url]) => url)).toEqual([`${freshGrant.uploadUrl}&comp=blocklist`]);
    expect(requestGrant).toHaveBeenCalledTimes(1);
  });

  it("still fails on another answer to the block list, such as a 403 from an expired grant", async () => {
    const freshGrant: HelpdeskVideoUpload = {
      key: "helpdesk/videos/user/denied",
      uploadUrl: "https://storage.example.test/denied?sig=1",
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    };
    const put = vi.fn(async (input: string) =>
      new Response(null, { status: input.includes("comp=blocklist") ? 403 : 201 }));
    const state = createVideoUploadState();

    await expect(uploadHelpdeskVideo(new File([new Uint8Array(64)], "clip.mp4", { type: "video/mp4" }), state, {
      requestGrant: async () => freshGrant,
      fetchFn: put as unknown as typeof fetch,
      retryDelayMs: 0,
    })).rejects.toBeInstanceOf(VideoUploadError);
    expect(state.committedKey).toBeNull();
  });

  it("requests a fresh grant if the previous SAS expired", async () => {
    const expiredGrant: HelpdeskVideoUpload = {
      key: "helpdesk/videos/user/old",
      uploadUrl: "https://storage.example.test/old?sig=1",
      expiresAtUtc: new Date(Date.now() - 1_000).toISOString(),
    };
    const nextGrant: HelpdeskVideoUpload = {
      key: "helpdesk/videos/user/new",
      uploadUrl: "https://storage.example.test/new?sig=2",
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    };
    const state = createVideoUploadState();
    state.grant = expiredGrant;
    state.uploadedBlocks.add(0);

    const requestGrant = vi.fn(async () => nextGrant);
    const put = vi.fn(async (_input: string) => new Response(null, { status: 201 }));
    const file = new File([new Uint8Array(1024)], "clip.mp4", { type: "video/mp4" });

    const key = await uploadHelpdeskVideo(file, state, {
      requestGrant,
      fetchFn: put as unknown as typeof fetch,
      retryDelayMs: 0,
    });

    expect(key).toBe(nextGrant.key);
    expect(requestGrant).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0]?.[0]).toContain("https://storage.example.test/new?sig=2&comp=block");
  });
});
