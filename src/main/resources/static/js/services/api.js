const API_BASE_URL = "/api/v1";

export class ApiRequestError extends Error {
  constructor(message, status = null) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

export async function apiRequest(path, { method = "GET", body, signal } = {}) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const headers = new Headers({ Accept: "application/json" });
  const requestOptions = { method, headers, signal };

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
    requestOptions.body = JSON.stringify(body);
  }

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, requestOptions);
  } catch (error) {
    const message = error?.name === "AbortError"
      ? "The CampusFlow request was cancelled."
      : "CampusFlow could not reach the service.";
    throw new ApiRequestError(message);
  }

  let payload;

  try {
    payload = await response.json();
  } catch {
    throw new ApiRequestError("CampusFlow received an invalid response.", response.status);
  }

  if (!response.ok || payload?.success !== true) {
    throw new ApiRequestError("CampusFlow could not complete the request.", response.status);
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.message !== "string" ||
    !Array.isArray(payload.errors) ||
    typeof payload.timestamp !== "string" ||
    Number.isNaN(Date.parse(payload.timestamp))
  ) {
    throw new ApiRequestError("CampusFlow received an unexpected response.", response.status);
  }

  return payload;
}

export async function fetchHealthStatus({ signal } = {}) {
  const response = await apiRequest("/health", { signal });
  const health = response.data;

  if (
    !health ||
    typeof health !== "object" ||
    health.status !== "UP" ||
    typeof health.applicationName !== "string" ||
    health.applicationName.length === 0 ||
    typeof health.apiVersion !== "string" ||
    health.apiVersion.length === 0
  ) {
    throw new ApiRequestError("CampusFlow received an unexpected health response.");
  }

  return health;
}
