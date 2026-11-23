---
id: c1-stack-trace
scheme: coding
kind: bug
expects: [answer]
long: true
---

My Flask app crashes on some requests. Here is the trace and the handler. What is wrong and how do I fix it?

```
Traceback (most recent call last):
  File "/srv/app/venv/lib/python3.12/site-packages/flask/app.py", line 1473, in wsgi_app
    response = self.full_dispatch_request()
  File "/srv/app/app/orders.py", line 41, in order_summary
    discount = PROMOS[order["promo_code"]]["percent"]
KeyError: 'promo_code'
```

```python
PROMOS = {"SPRING10": {"percent": 10}, "VIP": {"percent": 20}}

@bp.get("/orders/<int:order_id>/summary")
def order_summary(order_id):
    order = db.fetch_order(order_id)  # returns a dict built from the row
    discount = PROMOS[order["promo_code"]]["percent"]
    total = order["subtotal"] * (100 - discount) / 100
    return {"id": order_id, "total": total}
```

Orders created before March have no promo_code column value; the dict builder skips NULL columns.
