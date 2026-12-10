#!/bin/sh
# Boot the API in Docker: refuse a committed placeholder secret, migrate, serve.
set -eu

placeholder_secret() {
  case "${DJANGO_SECRET_KEY:-}" in
    ""|insecure-dev-key-change-me|change-me-in-production|change-me-to-a-long-random-string|ci-test-key|ci-only-secret-key-not-for-production-use|dev-only-insecure-key-not-for-production-use)
      return 0
      ;;
  esac
  return 1
}

if placeholder_secret; then
  mkdir -p /data
  if [ ! -s /data/secret_key ]; then
    umask 077
    python -c 'import secrets; open("/data/secret_key","w").write(secrets.token_urlsafe(48))'
  fi
  DJANGO_SECRET_KEY=$(cat /data/secret_key)
  export DJANGO_SECRET_KEY
fi

python manage.py migrate --noinput
exec gunicorn config.wsgi:application --bind 0.0.0.0:8000
