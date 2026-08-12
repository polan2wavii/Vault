from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from vault.models import VaultEntry, VaultProfile

User = get_user_model()


class VaultProfileTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='dave', password='a-strong-password-123')
        login = self.client.post('/api/auth/token/', {
            'username': 'dave', 'password': 'a-strong-password-123',
        })
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    def test_profile_missing_returns_404(self):
        res = self.client.get('/api/vault/profile/')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_create_and_fetch_profile(self):
        payload = {'salt': 'c2FsdA==', 'verifier_iv': 'aXY=', 'verifier_data': 'ZGF0YQ=='}
        res = self.client.post('/api/vault/profile/', payload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        res = self.client.get('/api/vault/profile/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['salt'], 'c2FsdA==')

    def test_cannot_create_profile_twice(self):
        payload = {'salt': 'c2FsdA==', 'verifier_iv': 'aXY=', 'verifier_data': 'ZGF0YQ=='}
        self.client.post('/api/vault/profile/', payload)
        res = self.client.post('/api/vault/profile/', payload)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class VaultEntryTests(APITestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(username='erin', password='a-strong-password-123')
        self.user_b = User.objects.create_user(username='frank', password='a-strong-password-123')

        login_a = self.client.post('/api/auth/token/', {
            'username': 'erin', 'password': 'a-strong-password-123',
        })
        self.token_a = login_a.data['access']

        login_b = self.client.post('/api/auth/token/', {
            'username': 'frank', 'password': 'a-strong-password-123',
        })
        self.token_b = login_b.data['access']

    def test_create_and_list_entries(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token_a}')
        res = self.client.post('/api/vault/entries/', {'iv': 'aXY=', 'data': 'Y2lwaGVy'})
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        res = self.client.get('/api/vault/entries/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)

    def test_users_cannot_see_each_others_entries(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token_a}')
        create_res = self.client.post('/api/vault/entries/', {'iv': 'aXY=', 'data': 'Y2lwaGVy'})
        entry_id = create_res.data['id']

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token_b}')
        list_res = self.client.get('/api/vault/entries/')
        self.assertEqual(len(list_res.data), 0)

        detail_res = self.client.get(f'/api/vault/entries/{entry_id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_404_NOT_FOUND)

    def test_unauthenticated_request_rejected(self):
        res = self.client.get('/api/vault/entries/')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_update_and_delete_entry(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token_a}')
        create_res = self.client.post('/api/vault/entries/', {'iv': 'aXY=', 'data': 'b2xk'})
        entry_id = create_res.data['id']

        update_res = self.client.put(
            f'/api/vault/entries/{entry_id}/', {'iv': 'bmV3', 'data': 'bmV3ZGF0YQ=='}
        )
        self.assertEqual(update_res.status_code, status.HTTP_200_OK)
        self.assertEqual(VaultEntry.objects.get(id=entry_id).data, 'bmV3ZGF0YQ==')

        delete_res = self.client.delete(f'/api/vault/entries/{entry_id}/')
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(VaultEntry.objects.filter(id=entry_id).exists())
