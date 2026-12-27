FROM python:3.13-bookworm

ARG KIWIX_VERSION=3.8.2
ARG KIWIX_SHA256_AMD64=6a09e5e054b606f03d1705cfca4ddab90cb2417c9effeb8382acb6066843e1fa
ARG KIWIX_SHA256_ARM64=87292a760c115ada0d185d76a15626247b447809cbc67ded623c9629283b2ae2

RUN set -eu; \
    apt-get update; \
    apt-get install -y --no-install-recommends gosu tini tzdata ca-certificates wget tar gzip libatomic1 tesseract-ocr tesseract-ocr-deu tesseract-ocr-eng poppler-utils; \
    rm -rf /var/lib/apt/lists/*; \
    case "$(uname -m)" in \
      x86_64)  arch=x86_64;  sum="$KIWIX_SHA256_AMD64" ;; \
      aarch64) arch=aarch64; sum="$KIWIX_SHA256_ARM64" ;; \
      *) echo "Architektur nicht unterstützt: $(uname -m)" >&2; exit 1 ;; \
    esac; \
    wget -qO /tmp/kiwix.tar.gz "https://download.kiwix.org/release/kiwix-tools/kiwix-tools_linux-${arch}-musl-${KIWIX_VERSION}.tar.gz"; \
    echo "$sum  /tmp/kiwix.tar.gz" | sha256sum -c -; \
    mkdir /tmp/kiwix; \
    tar -xzf /tmp/kiwix.tar.gz -C /tmp/kiwix --strip-components=1; \
    install -m 755 /tmp/kiwix/kiwix-serve /tmp/kiwix/kiwix-manage /usr/local/bin/; \
    rm -rf /tmp/kiwix /tmp/kiwix.tar.gz

COPY requirements.txt /tmp/requirements.txt
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN pip install --no-cache-dir -r /tmp/requirements.txt && \
    python -m playwright install --with-deps chromium && \
    chmod -R a+rX /ms-playwright && \
    rm -rf /var/lib/apt/lists/*

COPY entrypoint.sh /entrypoint.sh
COPY app /app
RUN chmod 755 /entrypoint.sh && chmod -R a+rX /app

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-3100}/api/health" || exit 1
ENTRYPOINT ["/usr/bin/tini", "--", "/entrypoint.sh"]
