export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  
  // Replace the local prefix with the target domain
  const targetPath = url.pathname.replace(/^\/neodomain-api/, '');
  const targetUrl = `https://dev.neodomain.cn${targetPath}${url.search}`;
  
  // Clone request to re-point to the new URL
  const proxyRequest = new Request(targetUrl, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    redirect: 'manual'
  });
  
  // Often target servers block requests if the Origin header doesn't match
  proxyRequest.headers.set('Origin', 'https://dev.neodomain.cn');
  
  const response = await fetch(proxyRequest);
  
  // Create a new response to append CORS headers so the local browser accepts it
  const newResponse = new Response(response.body, response);
  newResponse.headers.set('Access-Control-Allow-Origin', '*');
  newResponse.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  newResponse.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  return newResponse;
}
