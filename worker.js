import html from "./index.html";
export default {async fetch(req){const p=new URL(req.url).pathname;if(p!=="/"&&p!=="/index.html")return new Response("Not found",{status:404});return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=300"}});}};
