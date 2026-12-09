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

    def test_profile_requires_authentication(self):
        self.client.credentials()
        res = self.client.get('/api/vault/profile/')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_users_cannot_read_each_others_profile(self):
        payload = {'salt': 'c2FsdA==', 'verifier_iv': 'aXY=', 'verifier_data': 'ZGF0YQ=='}
        created = self.client.post('/api/vault/profile/', payload)
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)

        User.objects.create_user(username='heidi', password='a-strong-password-123')
        login = self.client.post('/api/auth/token/', {
            'username': 'heidi', 'password': 'a-strong-password-123',
        })
        self.assertEqual(login.status_code, status.HTTP_200_OK, login.content)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

        res = self.client.get('/api/vault/profile/')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertNotIn('c2FsdA==', res.content.decode())

    def test_master_password_is_not_stored_on_the_profile(self):
        payload = {
            'salt': 'c2FsdA==',
            'verifier_iv': 'aXY=',
            'verifier_data': 'ZGF0YQ==',
            'master_password': 'not-a-column',
        }
        res = self.client.post('/api/vault/profile/', payload)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertNotIn('master_password', res.data)
        self.assertNotIn('not-a-column', res.content.decode())

        profile = VaultProfile.objects.get(user=self.user)
        column_names = {field.name for field in VaultProfile._meta.fields}
        self.assertEqual(
            column_names,
            {'id', 'user', 'salt', 'verifier_iv', 'verifier_data', 'created_at'},
        )
        self.assertEqual(profile.salt, 'c2FsdA==')
        self.assertEqual(profile.verifier_data, 'ZGF0YQ==')


class VaultEntryTests(APITestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(username='erin', password='a-strong-password-123')
        self.user_b = User.objects.create_user(username='frank', password='a-strong-password-123')

        login_a = self.client.post('/api/auth/token/', {
            'username': 'erin', 'password': 'a-strong-password-123',
        })
        self.assertEqual(login_a.status_code, status.HTTP_200_OK, login_a.content)
        self.token_a = login_a.data['access']

        login_b = self.client.post('/api/auth/token/', {
            'username': 'frank', 'password': 'a-strong-password-123',
        })
        self.assertEqual(login_b.status_code, status.HTTP_200_OK, login_b.content)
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
        created = self.client.post('/api/vault/entries/', {'iv': 'aXY=', 'data': 'Y2lwaGVy'})
        self.assertEqual(created.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(VaultEntry.objects.count(), 0)

    def test_user_cannot_update_or_delete_another_users_entry(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token_a}')
        created = self.client.post('/api/vault/entries/', {'iv': 'aXY=', 'data': 'Y2lwaGVy'})
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.content)
        entry_id = created.data['id']

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token_b}')
        for method in ('put', 'patch'):
            res = getattr(self.client, method)(
                f'/api/vault/entries/{entry_id}/',
                {'iv': 'bmV3', 'data': 'bmV3'},
            )
            self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        deleted = self.client.delete(f'/api/vault/entries/{entry_id}/')
        self.assertEqual(deleted.status_code, status.HTTP_404_NOT_FOUND)

        untouched = VaultEntry.objects.get(id=entry_id)
        self.assertEqual(untouched.owner, self.user_a)
        self.assertEqual(untouched.iv, 'aXY=')
        self.assertEqual(untouched.data, 'Y2lwaGVy')

    def test_plaintext_credential_fields_are_not_persisted(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token_a}')
        res = self.client.post('/api/vault/entries/', {
            'iv': 'aXY=',
            'data': 'Y2lwaGVy',
            'password': 'super-secret-password',
            'username': 'ada@example.com',
            'app': 'Email',
            'notes': 'birthday',
            'master_password': 'master-secret',
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        body = res.content.decode()
        for leaked in ('super-secret-password', 'ada@example.com', 'birthday', 'master-secret'):
            self.assertNotIn(leaked, body)

        entry = VaultEntry.objects.get(id=res.data['id'])
        self.assertEqual(entry.iv, 'aXY=')
        self.assertEqual(entry.data, 'Y2lwaGVy')
        column_names = {field.name for field in VaultEntry._meta.fields}
        self.assertTrue(column_names.isdisjoint({
            'password', 'username', 'app', 'notes', 'master_password', 'plaintext',
        }))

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
