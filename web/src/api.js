export async function api(path, method = 'GET', data) {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: data && JSON.stringify(data),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error)
  return body
}
