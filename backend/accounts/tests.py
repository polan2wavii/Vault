from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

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
