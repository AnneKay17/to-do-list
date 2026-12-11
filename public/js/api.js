// One helper for talking to the server, shared by every page.
async function api(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'todo-app', // required by the server (CSRF protection)
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }

  // Session expired while using the app: go back to the login page.
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    location.href = '/login';
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Something went wrong.');
  return data;
}
