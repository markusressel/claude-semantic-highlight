---
id: c6-config-guess
scheme: coding
kind: config
expects: [answer,guess]
long: true
---

nginx in front of a Node app. Requests to https://example.com/api/users reach the app as /users, but I want them to arrive as /api/users. Config:

```nginx
server {
    listen 443 ssl;
    server_name example.com;
    location /api/ {
        proxy_pass http://127.0.0.1:3000/;
        proxy_set_header Host $host;
    }
}
```

There is also an include of /etc/nginx/conf.d/*.conf further up that I haven't looked at. Why does this happen and what should I change?
