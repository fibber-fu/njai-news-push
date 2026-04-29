import { Container, getContainer } from "@cloudflare/containers";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

export class DouyinFetchContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "10m";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return withCors(
        json({
          ok: true,
          service: "neuraljunction-video-fetch",
          hasAsrKey: Boolean(String(env.SILICONFLOW_API_KEY || "").trim()),
          hasSharedSecret: Boolean(String(env.VIDEO_FETCH_SHARED_SECRET || "").trim()),
        }),
      );
    }

    if (request.method === "POST" && url.pathname === "/api/extract/douyin") {
      const authError = buildSharedSecretError(request, env);
      if (authError) {
        return withCors(authError);
      }

      const container = getContainer(env.DOUYIN_FETCHER, "default");
      await container.startAndWaitForPorts({
        envVars: {
          SILICONFLOW_API_KEY: String(env.SILICONFLOW_API_KEY || "").trim(),
          SILICONFLOW_API_BASE: String(env.SILICONFLOW_API_BASE || "https://api.siliconflow.cn/v1").trim(),
          SILICONFLOW_ASR_MODEL: String(env.SILICONFLOW_ASR_MODEL || "FunAudioLLM/SenseVoiceSmall").trim(),
          LOG_LEVEL: String(env.LOG_LEVEL || "INFO").trim() || "INFO",
        },
      });

      const response = await container.fetch(request);
      return withCors(response);
    }

    return withCors(json({ error: "Not Found" }, 404));
  },
};

function buildSharedSecretError(request, env) {
  const expected = String(env.VIDEO_FETCH_SHARED_SECRET || "").trim();
  const actual = String(request.headers.get("x-neural-video-secret") || "").trim();
  if (!expected || actual !== expected) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: JSON_HEADERS,
    });
  }
  return null;
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: JSON_HEADERS,
  });
}

function withCors(response) {
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", "*");
  headers.set("access-control-allow-methods", "GET,POST,OPTIONS");
  headers.set("access-control-allow-headers", "Content-Type, X-Neural-Video-Secret");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
