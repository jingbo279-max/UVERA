export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);

  // 1. Handle CORS Preflight directly to avoid 405 from static Nginx routes
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
        'Access-Control-Max-Age': '86400',
      }
    });
  }

  // Replace the local prefix with the target domain
  const targetPath = url.pathname.replace(/^\/neodomain-api/, '');
  const targetUrl = `https://dev.neodomain.cn${targetPath}${url.search}`;
  
  // Clone request headers to remove Host so fetch auto-infers it correctly, avoiding 405 Method Not Allowed
  const proxyHeaders = new Headers(request.headers);
  proxyHeaders.delete('Host'); 
  proxyHeaders.set('Origin', 'https://dev.neodomain.cn');
  proxyHeaders.set('Referer', 'https://dev.neodomain.cn/');

  // Clone request to re-point to the new URL
  const proxyRequest = new Request(targetUrl, {
    method: request.method,
    headers: proxyHeaders,
    body: request.body,
    redirect: 'manual'
  });
  
  const response = await fetch(proxyRequest);
  
  // Create a new response to append CORS headers so the local browser accepts it
  const newResponse = new Response(response.body, response);
  newResponse.headers.set('Access-Control-Allow-Origin', '*');
  newResponse.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  newResponse.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  
  return newResponse;
}
