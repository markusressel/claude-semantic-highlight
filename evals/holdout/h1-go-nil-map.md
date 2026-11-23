---
id: h1-go-nil-map
scheme: coding
kind: bug
expects: [answer]
long: true
---

My Go service panics at startup. Why, and how do I fix it?

```
panic: assignment to entry in nil map

goroutine 1 [running]:
main.(*Registry).Register(...)
        /app/registry.go:18
main.main()
        /app/main.go:12 +0x3c
```

```go
type Registry struct {
    handlers map[string]Handler
}

func (r *Registry) Register(name string, h Handler) {
    r.handlers[name] = h
}

func main() {
    var reg Registry
    reg.Register("billing", billingHandler)
}
```
