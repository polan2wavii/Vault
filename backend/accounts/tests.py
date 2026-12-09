import os
import subprocess
import sys

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework.throttling import ScopedRateThrottle

User = get_user_model()


class RegistrationTests(APITestCase):
    def test_register_creates_user(self):
        res = self.client.post('/api/auth/register/', {
            'username': 'alice',
            'email': 'alice@example.com',
            'password': 'a-strong-password-123',
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(User.objects.filter(username='alice').exists())

    def test_register_rejects_duplicate_username(self):
        User.objects.create_user(username='alice', password='a-strong-password-123')
        res = self.client.post('/api/auth/register/', {
            'username': 'alice',
            'email': 'alice2@example.com',
            'password': 'another-strong-pass-456',
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_rejects_weak_password(self):
        res = self.client.post('/api/auth/register/', {
            'username': 'bob',
            'email': 'bob@example.com',
            'password': '12345678',
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_register_rejects_username_that_differs_only_by_case(self):
        User.objects.create_user(username='alice', password='a-strong-password-123')
        res = self.client.post('/api/auth/register/', {
            'username': 'Alice',
            'email': 'alice2@example.com',
            'password': 'another-strong-pass-456',
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class AuthFlowTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='carol', password='a-strong-password-123')

    def test_login_returns_tokens(self):
        res = self.client.post('/api/auth/token/', {
            'username': 'carol',
            'password': 'a-strong-password-123',
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)
        self.assertIn('refresh', res.data)

    def test_me_requires_authentication(self):
        res = self.client.get('/api/auth/me/')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_me_returns_current_user(self):
        login = self.client.post('/api/auth/token/', {
            'username': 'carol',
            'password': 'a-strong-password-123',
        })
        access = login.data['access']
        res = self.client.get('/api/auth/me/', HTTP_AUTHORIZATION=f'Bearer {access}')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['username'], 'carol')


class TokenRotationTests(APITestCase):
    def setUp(self):
        User.objects.create_user(username='gina', password='a-strong-password-123')
        login = self.client.post('/api/auth/token/', {
            'username': 'gina',
            'password': 'a-strong-password-123',
        })
        self.assertEqual(login.status_code, status.HTTP_200_OK, login.content)
        self.refresh = login.data['refresh']

    def test_refresh_rotates_and_blacklists_the_previous_token(self):
        rotated = self.client.post('/api/auth/token/refresh/', {'refresh': self.refresh})
        self.assertEqual(rotated.status_code, status.HTTP_200_OK, rotated.content)
        new_refresh = rotated.data['refresh']
        self.assertIn('access', rotated.data)
        self.assertNotEqual(new_refresh, self.refresh)

        reused = self.client.post('/api/auth/token/refresh/', {'refresh': self.refresh})
        self.assertEqual(reused.status_code, status.HTTP_401_UNAUTHORIZED)

        nxt = self.client.post('/api/auth/token/refresh/', {'refresh': new_refresh})
        self.assertEqual(nxt.status_code, status.HTTP_200_OK, nxt.content)
        self.assertIn('refresh', nxt.data)
        self.assertNotEqual(nxt.data['refresh'], new_refresh)

    def test_blacklist_revokes_refresh_token(self):
        blacklisted = self.client.post('/api/auth/token/blacklist/', {'refresh': self.refresh})
        self.assertEqual(blacklisted.status_code, status.HTTP_200_OK, blacklisted.content)

        reused = self.client.post('/api/auth/token/refresh/', {'refresh': self.refresh})
        self.assertEqual(reused.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_blacklist_rejects_a_missing_token(self):
        res = self.client.post('/api/auth/token/blacklist/', {})
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_is_rate_limited(self):
        # DRF copies DEFAULT_THROTTLE_RATES onto the throttle class at import,
        # so override_settings does not reach it. Patch the class the view uses.
        cache.clear()
        original_rates = ScopedRateThrottle.THROTTLE_RATES
        ScopedRateThrottle.THROTTLE_RATES = {'auth': '2/min'}
        try:
            for _ in range(2):
                ok = self.client.post('/api/auth/token/', {
                    'username': 'gina',
                    'password': 'a-strong-password-123',
                })
                self.assertEqual(ok.status_code, status.HTTP_200_OK, ok.content)
            limited = self.client.post('/api/auth/token/', {
                'username': 'gina',
                'password': 'a-strong-password-123',
            })
            self.assertEqual(limited.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        finally:
            ScopedRateThrottle.THROTTLE_RATES = original_rates


class HealthAndSettingsTests(APITestCase):
    def test_health_is_public_and_has_no_user_data(self):
        res = self.client.get('/api/health/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json(), {'status': 'ok'})

    def _boot_settings(self, **env_overrides):
        env = os.environ.copy()
        env['DJANGO_SETTINGS_MODULE'] = 'config.settings'
        env['PYTHONPATH'] = str(settings.BASE_DIR)
        env.pop('DATABASE_URL', None)
        env.update(env_overrides)
        return subprocess.run(
            [sys.executable, '-c', 'import django; django.setup()'],
            cwd=settings.BASE_DIR,
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )

    def test_debug_false_refuses_placeholder_and_short_secrets(self):
        placeholder = self._boot_settings(
            DJANGO_DEBUG='False',
            DJANGO_SECRET_KEY='dev-only-insecure-key-not-for-production-use',
        )
        self.assertNotEqual(placeholder.returncode, 0)
        self.assertIn('DJANGO_SECRET_KEY', placeholder.stderr)

        short = self._boot_settings(DJANGO_DEBUG='False', DJANGO_SECRET_KEY='x' * 16)
        self.assertNotEqual(short.returncode, 0)
        self.assertIn('DJANGO_SECRET_KEY', short.stderr)

        accepted = self._boot_settings(DJANGO_DEBUG='False', DJANGO_SECRET_KEY='x' * 48)
        self.assertEqual(accepted.returncode, 0, accepted.stderr)
