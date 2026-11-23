---
id: c2-diff-review
scheme: coding
kind: review
expects: [answer,risk]
long: true
---

Please review this change to our deploy script before I merge it.

```diff
--- a/deploy.sh
+++ b/deploy.sh
@@ -1,14 +1,19 @@
 #!/usr/bin/env bash
 set -e
-BUILD_DIR=/var/www/shop/releases/$(date +%Y%m%d%H%M)
+BUILD_DIR="${RELEASE_ROOT}/$(git rev-parse --short HEAD)"
 mkdir -p "$BUILD_DIR"
 npm ci --omit=dev
 npm run build
+# clean old artifacts before copying
+rm -rf "$RELEASE_ROOT/"*
+mkdir -p "$BUILD_DIR"
 cp -r dist/* "$BUILD_DIR/"
 ln -sfn "$BUILD_DIR" /var/www/shop/current
-systemctl reload nginx
+sudo systemctl reload nginx
+echo "deployed $(git rev-parse --short HEAD)"
```

RELEASE_ROOT is set in the CI environment for the production job. Our staging job uses the same script.
