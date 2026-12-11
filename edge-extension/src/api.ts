import type { components } from "../../frontend/src/api/schema.js";
export type Visit = components["schemas"]["BrowserVisitCreate"];
export type VisitResult = components["schemas"]["BrowserVisitResult"];
export type Job = components["schemas"]["JobDetail"];

export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }

  get permanent() {
    return [400, 409, 413, 415, 422].includes(this.status);
  }
}

export function localOrigin(value: string): string {
  const url = new URL(value);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.username ||
    url.password
  )
    throw new Error("请填写本机 Tally 地址，例如 http://127.0.0.1:18080。");
  return url.origin;
}

// Only the extension worker calls Tally. No page session or saved password is required.
export async function request<T>(
  origin: string,
  path: string,
  body?: object,
  method: "GET" | "POST" | "PATCH" = body ? "POST" : "GET",
): Promise<T> {
  const base = localOrigin(origin);
  if (!/^\/api\/(auth\/me|jobs(?:\/|$))/.test(path)) throw new Error("不支持的 Tally 接口。");
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      credentials: "omit",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(body && path.endsWith("/analysis") ? 300000 : 15000),
    });
  } catch {
    throw new Error(`无法连接 ${base} 或请求超时，请确认 Tally 服务正在运行。`);
  }
  if (response.status === 401)
    throw new RequestError(
      "Tally 已启用密码保护；当前扩展尚未支持认证连接，不会保存或传送密码。",
      401,
    );
  if (response.status === 403)
    throw new RequestError("Tally 拒绝扩展写入，请确认后端已更新并通过 Service Desk 重启。", 403);
  if (response.status === 404)
    throw new RequestError("Tally 接口尚未就绪，请确认地址及后端版本。", 404);
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new RequestError("服务未返回 Tally JSON 数据，请确认连接地址。", response.status);
  }
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? data.detail : undefined;
    throw new RequestError(
      typeof detail === "string" ? detail : `Tally 请求失败（${response.status}）`,
      response.status,
    );
  }
  return data as T;
}
