export async function api(path, method = 'GET') {
  const response = await fetch(`/api/${path}`, { method })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error)
  return body
}
