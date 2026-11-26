// api.js - one helper function used by every page to talk to the backend.
// It adds the login token automatically and throws an Error with the backend's message if something fails.
export async function api(path, { method = "GET", body } = {}) {
  const token = localStorage.getItem("token");

  let res;
  try {
    res = await fetch("/api" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    // fetch itself failed -> server is off or no internet
    throw new Error("Cannot reach the server. Please try again.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}
