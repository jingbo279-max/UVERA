export async function onRequest(context) {
  const { request, params } = context;
  const path = params.path.join('/');
  
  // Proxy all /api/... requests seamlessly to the secure worker domain
  const targetUrl = new URL(`https://uvera-upload.longvv-dev.workers.dev/${path}`);
  targetUrl.search = new URL(request.url).search;

  const init = {
    method: request.method,
    headers: request.headers,
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
  }

  try {
    const response = await fetch(targetUrl.toString(), init);
    // Add CORS headers loosely just in case it's hit from testing envs, but mostly same-origin in prod
    const newHeaders = new Headers(response.headers);
    newHeaders.set('Access-Control-Allow-Origin', '*');
    newHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Proxy routing failed', details: err.message }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
